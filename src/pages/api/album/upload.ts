import type { APIRoute } from "astro";
import { getRuntime } from "@astrojs/cloudflare/runtime";
import { detectImageType, stripImageMetadata, IMAGE_META } from "../../../utils/image";
import { moderateImage } from "../../../utils/moderation";
import {
  recordBlockedImage,
  countAlbumPhotos,
  insertAlbumPhoto,
} from "../../../db";
import { parseText, LIMITS } from "../../../utils/validation";
import { rateLimit } from "../../../utils/rate-limit";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

export const post: APIRoute = async ({ request, locals }) => {
  const username = locals.username;
  if (!username) return new Response("Unauthorized", { status: 401 });

  const runtime = getRuntime(request);
  const env = runtime.env as Env;
  const { SITE_DB, AVATAR_BUCKET } = env;

  const userRecord = await SITE_DB.prepare(
    "SELECT id FROM users WHERE username = ?1"
  )
    .bind(username)
    .first<{ id: number }>();
  if (!userRecord) return json({ error: "用户不存在" }, 404);

  const formData = await request.formData();

  // 多选：取全部 photo 条目，过滤掉非文件与空文件
  const files = (formData.getAll("photo") as Blob[]).filter(
    (f) => f && typeof f.arrayBuffer === "function" && f.size > 0
  );

  if (files.length === 0) return json({ error: "未选择图片" }, 400);

  // 张数硬上限：现有 + 本次不得超过 albumMaxCount
  const existing = await countAlbumPhotos(request, userRecord.id);
  const remaining = LIMITS.albumMaxCount - existing;
  if (files.length > remaining) {
    return json(
      { error: `相册最多保存 ${LIMITS.albumMaxCount} 张，当前还能传 ${Math.max(0, remaining)} 张` },
      400
    );
  }

  // 频控：按本次张数扣额度，每分钟最多 albumUploadPerMinute 张
  const limit = await rateLimit(
    request,
    "album_upload",
    username,
    LIMITS.albumUploadPerMinute,
    60,
    files.length
  );
  if (!limit.allowed) return json({ error: "上传太频繁，请稍后再试" }, 429);

  // 本批统一说明（选填，对本批所有图生效）
  const captionParsed = parseText(formData.get("caption"), LIMITS.albumCaptionMax);
  if (!captionParsed.ok) return json({ error: "说明文字不能超过 30 字" }, 400);

  let added = 0;
  let blocked = 0;
  let errors = 0;
  const stamp = Date.now();

  // 串行处理：逐张读字节、校验、审核、入库，避免多张大图同时占内存
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const original = new Uint8Array(await file.arrayBuffer());

    if (original.byteLength === 0 || original.byteLength > LIMITS.albumMaxBytes) {
      errors++;
      continue;
    }

    // 文件头校验：不信上传方声明的 MIME 与文件名
    const type = detectImageType(original);
    if (!type) {
      errors++;
      continue;
    }
    const meta = IMAGE_META[type];

    // 剥离 EXIF / 注释 / XMP 等元数据（含 GPS 定位），不改像素
    const cleaned = stripImageMetadata(original, type);

    // 内容审核：resnet-50 标签层 + 专用 NSFW（已配置时串联），fail-closed
    const result = await moderateImage(env, cleaned, meta.contentType);

    if (result.blocked) {
      // 留档：原始字节存 blocked/，D1 记录便于人工复核
      const storagePath = `blocked/album-${userRecord.id}-${stamp}-${i}.${meta.ext}`;
      await AVATAR_BUCKET.put(storagePath, original, {
        httpMetadata: { contentType: meta.contentType },
      });
      await recordBlockedImage(request, {
        userId: userRecord.id,
        username,
        source: "album",
        provider: null,
        reason:
          result.reason === "model_error"
            ? "model_error"
            : result.source === "nsfw_api"
              ? "nsfw_block"
              : "resnet50_block",
        aiLabel: result.label,
        aiScore: result.score,
        storagePath,
        fileSize: original.byteLength,
        contentType: meta.contentType,
      });

      if (result.reason === "model_error") {
        errors++; // 审核服务异常，非违规
      } else {
        blocked++; // 命中违规
      }
      continue;
    }

    // 落地 R2 与数据库
    const storagePath = `albums/${userRecord.id}-${stamp}-${i}.${meta.ext}`;
    await AVATAR_BUCKET.put(storagePath, cleaned, {
      httpMetadata: { contentType: meta.contentType },
    });
    await insertAlbumPhoto(request, {
      userId: userRecord.id,
      storagePath,
      caption: captionParsed.value,
      fileSize: original.byteLength,
      contentType: meta.contentType,
    });
    added++;
  }

  // 汇总回跳：added 入库张数 / blocked 命中违规 / errors 格式或服务异常
  const params = new URLSearchParams();
  if (added > 0) params.set("album", "success");
  else if (blocked > 0) params.set("album", "blocked");
  else params.set("album", "error");
  params.set("added", String(added));
  params.set("blocked", String(blocked));
  params.set("errors", String(errors));

  return new Response(null, {
    status: 302,
    headers: { Location: `/profile?${params.toString()}` },
  });
};

export const get: APIRoute = () =>
  new Response(null, { status: 302, headers: { Location: "/profile" } });

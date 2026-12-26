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

  // 限流：按用户名，每分钟最多 albumUploadPerMinute 张
  const limit = await rateLimit(
    request,
    "album_upload",
    username,
    LIMITS.albumUploadPerMinute,
    60
  );
  if (!limit.allowed) return json({ error: "上传太频繁，请稍后再试" }, 429);

  // 张数上限兜底
  const count = await countAlbumPhotos(request, userRecord.id);
  if (count >= LIMITS.albumMaxCount) {
    return json(
      { error: `相册最多保存 ${LIMITS.albumMaxCount} 张，请先删除部分照片` },
      400
    );
  }

  const formData = await request.formData();
  const file = formData.get("photo") as File | null;
  if (!file) return json({ error: "未选择图片" }, 400);

  const original = new Uint8Array(await file.arrayBuffer());
  if (original.byteLength === 0) return json({ error: "图片内容为空" }, 400);
  if (original.byteLength > LIMITS.albumMaxBytes) {
    return json({ error: "图片大小不能超过 5MB" }, 413);
  }

  // 文件头校验：不信上传方声明的 MIME 与文件名
  const type = detectImageType(original);
  if (!type) return json({ error: "只支持 JPG/PNG/WebP 格式" }, 400);
  const meta = IMAGE_META[type];

  const captionParsed = parseText(formData.get("caption"), LIMITS.albumCaptionMax);
  if (!captionParsed.ok) return json({ error: "说明文字不能超过 30 字" }, 400);

  // 剥离 EXIF / 注释 / XMP 等元数据（含 GPS 定位），不改像素
  const cleaned = stripImageMetadata(original, type);

  // 内容审核：resnet-50 标签层 + 专用 NSFW（已配置时串联），fail-closed
  const result = await moderateImage(env, cleaned, meta.contentType);

  if (result.blocked) {
    // 留档：原始字节存 blocked/，D1 记录便于人工复核
    const storagePath = `blocked/album-${userRecord.id}-${Date.now()}.${meta.ext}`;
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
      return json({ error: "图片审核服务异常，请稍后再试" }, 500);
    }
    return json({ error: "图片包含不适当内容，请更换后重试" }, 400);
  }

  // 落地 R2 与数据库
  const storagePath = `albums/${userRecord.id}-${Date.now()}.${meta.ext}`;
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

  return new Response(null, {
    status: 302,
    headers: { Location: "/profile?album=success" },
  });
};

export const get: APIRoute = () =>
  new Response(null, { status: 302, headers: { Location: "/profile" } });

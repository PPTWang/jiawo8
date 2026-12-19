import type { APIRoute } from "astro";
import { getRuntime } from "@astrojs/cloudflare/runtime";
import { detectImageType, stripImageMetadata, IMAGE_META } from "../../utils/image";
import { recordBlockedImage } from "../../db";

export const post: APIRoute = async ({ request, locals }) => {
  const username = locals.username;
  if (!username) return new Response("Unauthorized", { status: 401 });

  const runtime = getRuntime(request);
  const env = runtime.env as Env;
  const { SITE_DB, AVATAR_BUCKET, AI } = env;

  // 1. 频率限制：测试阶段 5 分钟内只能换一次
  const userRecord = await SITE_DB.prepare(
    "SELECT id, last_avatar_update FROM users WHERE username = ?1"
  ).bind(username).first<{ id: number; last_avatar_update: string | null }>();

  if (!userRecord) return new Response("User not found", { status: 404 });

  if (userRecord.last_avatar_update) {
    // 注意：D1 存的时间类似 "2023-10-27 10:00:00"，加 'Z' 确保被按 UTC 时间正确解析
    const lastUpdate = new Date(userRecord.last_avatar_update + "Z").getTime();
    const minutesSinceLast = (Date.now() - lastUpdate) / (1000 * 60);

    if (minutesSinceLast < 5) {
      const remainingMinutes = Math.ceil(5 - minutesSinceLast);
      return new Response(JSON.stringify({
        error: `测试阶段限制：你更换头像太频繁了，请在 ${remainingMinutes} 分钟后再试。`
      }), { status: 429 });
    }
  }

  // 2. 解析文件并按真实字节校验大小
  const formData = await request.formData();
  const file = formData.get("avatar") as File;

  if (!file) return new Response("No file uploaded", { status: 400 });

  const original = new Uint8Array(await file.arrayBuffer());
  if (original.byteLength === 0) {
    return new Response(JSON.stringify({ error: "图片内容为空" }), { status: 400 });
  }
  if (original.byteLength > 2 * 1024 * 1024) {
    return new Response(JSON.stringify({ error: "图片大小不能超过 2MB" }), { status: 413 });
  }

  // 3. 文件头（magic bytes）校验，不信任上传方声明的 MIME 类型
  const type = detectImageType(original);
  if (!type) {
    return new Response(JSON.stringify({ error: "只支持 JPG/PNG/WebP 格式" }), { status: 400 });
  }
  const meta = IMAGE_META[type];

  // 4. 剥离 EXIF / 文本注释等元数据（不改像素）
  const cleaned = stripImageMetadata(original, type);

  // 5. AI 审核：使用 resnet-50 进行图像分类
  try {
    const aiResponse = (await AI.run("@cf/microsoft/resnet-50", {
      image: Array.from(cleaned),
    })) as { label: string; score: number }[];

    // 根据实际需求调整屏蔽的关键词（这些是 resnet-50 中常见的敏感标签）
    const blockedLabels = ["bikini", "brassiere", "cleavage", "negligee", "maillot", "swimming trunks"];
    const hit = aiResponse?.find(
      (p) => blockedLabels.includes(p.label.toLowerCase()) && p.score > 0.7
    );

    if (hit) {
      // 留档：原始字节存入 R2 blocked/，D1 记录便于申诉复核
      const storagePath = `blocked/${userRecord.id}-${Date.now()}.${meta.ext}`;
      await AVATAR_BUCKET.put(storagePath, original, {
        httpMetadata: { contentType: meta.contentType },
      });
      await recordBlockedImage(request, {
        userId: userRecord.id,
        username,
        source: "upload",
        provider: null,
        reason: "ai_blocked",
        aiLabel: hit.label,
        aiScore: hit.score,
        storagePath,
        fileSize: original.byteLength,
        contentType: meta.contentType,
      });
      console.warn("AI 拦截到疑似违规图片:", hit.label, hit.score);
      return new Response(JSON.stringify({
        error: "图片包含不适当内容，请更换后重试"
      }), { status: 400 });
    }
  } catch (aiError: any) {
    console.error("AI审核失败 - 错误信息:", aiError?.message);
    return new Response(JSON.stringify({
      error: "图片审核服务异常，请稍后再试"
    }), { status: 500 });
  }

  // 6. 写入 R2 并更新数据库
  const fileName = `avatars/${userRecord.id}-${Date.now()}.${meta.ext}`;
  await AVATAR_BUCKET.put(fileName, cleaned, {
    httpMetadata: { contentType: meta.contentType },
  });

  // 假设你的站点域名为 jiawo8.com，这里拼接公开访问的图片 URL
  // 注意：R2 默认不支持公网直接访问，你需要给 R2 绑定自定义域名或通过 Worker 代理读取
  const avatarUrl = `https://avatar.jiawo8.com/${fileName}`;

  await SITE_DB.prepare(
    "UPDATE users SET avatar_url = ?1, last_avatar_update = CURRENT_TIMESTAMP WHERE id = ?2"
  ).bind(avatarUrl, userRecord.id).run();

  return new Response(null, { status: 302, headers: { Location: "/profile?upload=success" } });
};

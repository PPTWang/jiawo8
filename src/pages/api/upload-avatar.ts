import type { APIRoute } from "astro";
import { getRuntime } from "@astrojs/cloudflare/runtime";

export const post: APIRoute = async ({ request, locals }) => {
  const username = locals.username;
  if (!username) return new Response("Unauthorized", { status: 401 });

  const runtime = getRuntime(request);
  const env = runtime.env as Env;
  const { SITE_DB, AVATAR_BUCKET, AI } = env;

  // 1. 频率限制检查 (24小时内只能换一次)
  const userRecord = await SITE_DB.prepare(
    "SELECT id, last_avatar_update FROM users WHERE username = ?1"
  ).bind(username).first<{ id: number, last_avatar_update: string | null }>();

  if (!userRecord) return new Response("User not found", { status: 404 });

  if (userRecord.last_avatar_update) {
    const lastUpdate = new Date(userRecord.last_avatar_update).getTime();
    const now = Date.now();
    const hoursSinceLast = (now - lastUpdate) / (1000 * 60 * 60);
    if (hoursSinceLast < 24) {
      return new Response(JSON.stringify({ 
        error: `你更换头像太频繁了，请在 ${Math.ceil(24 - hoursSinceLast)} 小时后再试。` 
      }), { status: 429 });
    }
  }

  // 2. 解析文件并校验大小与类型
  const formData = await request.formData();
  const file = formData.get("avatar") as File;
  
  if (!file) return new Response("No file uploaded", { status: 400 });

  // 文件大小限制：2MB
  if (file.size > 2 * 1024 * 1024) {
    return new Response(JSON.stringify({ error: "图片大小不能超过 2MB" }), { status: 413 });
  }

  // 文件类型白名单
  const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
  if (!allowedTypes.includes(file.type)) {
    return new Response(JSON.stringify({ error: "只支持 JPG/PNG/WebP 格式" }), { status: 400 });
  }

  // 3. AI 审核：使用 resnet-50 进行图像分类
  try {
    const arrayBuffer = await file.arrayBuffer();
    const aiResponse = await AI.run("@cf/microsoft/resnet-50", {
      image: [...new Uint8Array(arrayBuffer)]
    });

    // resnet-50 返回预测标签，如果你发现有不当标签，可以直接拒绝
    // 这里假设如果模型输出的最高置信度标签是违禁词，则拒绝
    const blockedLabels = ["bikini", "brassiere", "cleavage"]; 
    if (aiResponse && aiResponse.length > 0) {
      const topPrediction = aiResponse[0]; 
      if (blockedLabels.includes(topPrediction.label.toLowerCase())) {
        return new Response(JSON.stringify({ error: "图片包含不适当内容，请更换后重试" }), { status: 400 });
      }
    }
  } catch (aiError) {
    console.error("AI审核失败:", aiError);
    // 如果 AI 审核超时或失败，出于安全考虑，建议先拒绝并提示用户重试
    return new Response(JSON.stringify({ error: "图片审核服务异常，请稍后再试" }), { status: 500 });
  }

  // 4. 写入 R2 并更新数据库
  const fileName = `avatars/${userRecord.id}-${Date.now()}.${file.type.split("/")[1]}`;
  await AVATAR_BUCKET.put(fileName, file.stream(), {
    httpMetadata: { contentType: file.type },
  });

  // 假设你的站点域名为 jiawo8.com，这里拼接公开访问的图片 URL
  // 注意：R2 默认不支持公网直接访问，你需要给 R2 绑定自定义域名或通过 Worker 代理读取
  const avatarUrl = `https://your-r2-public-domain.com/${fileName}`; 

  await SITE_DB.prepare(
    "UPDATE users SET avatar_url = ?1, last_avatar_update = CURRENT_TIMESTAMP WHERE id = ?2"
  ).bind(avatarUrl, userRecord.id).run();

  return new Response(null, { status: 302, headers: { Location: "/profile?upload=success" } });
};
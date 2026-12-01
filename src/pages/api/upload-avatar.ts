import type { APIRoute } from "astro";
import { getRuntime } from "@astrojs/cloudflare/runtime";

export const post: APIRoute = async ({ request, locals }) => {
  const username = locals.username;
  if (!username) return new Response("Unauthorized", { status: 401 });

  const runtime = getRuntime(request);
  const env = runtime.env as Env;
  const { SITE_DB, AVATAR_BUCKET, AI } = env;

  // 1. 频率限制检查 (测试阶段：5分钟内只能换一次)
  const userRecord = await SITE_DB.prepare(
    "SELECT id, last_avatar_update FROM users WHERE username = ?1"
  ).bind(username).first<{ id: number, last_avatar_update: string | null }>();

  if (!userRecord) return new Response("User not found", { status: 404 });

  if (userRecord.last_avatar_update) {
    // 注意：D1 存的时间类似 "2023-10-27 10:00:00"，加 'Z' 确保被按 UTC 时间正确解析
    const lastUpdate = new Date(userRecord.last_avatar_update + 'Z').getTime();
    const now = Date.now();
    
    // 计算相差的分钟数
    const minutesSinceLast = (now - lastUpdate) / (1000 * 60);
    
    if (minutesSinceLast < 5) {
      const remainingMinutes = Math.ceil(5 - minutesSinceLast);
      return new Response(JSON.stringify({ 
        error: `测试阶段限制：你更换头像太频繁了，请在 ${remainingMinutes} 分钟后再试。` 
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
    const imageArray = Array.from(new Uint8Array(arrayBuffer));

    console.log("调用 AI 审核，图片字节数:", imageArray.length);

    const aiResponse = await AI.run("@cf/microsoft/resnet-50", {
      image: imageArray
    }) as { label: string; score: number }[];

    // 根据实际需求调整屏蔽的关键词（这些是 resnet-50 中常见的敏感标签）
    const blockedLabels = ["bikini", "brassiere", "cleavage", "negligee", "maillot", "swimming trunks"];
    
    if (aiResponse && aiResponse.length > 0) {
      for (const pred of aiResponse) {
        // 如果命中屏蔽词，且置信度超过 70%，则直接拦截
        if (blockedLabels.includes(pred.label.toLowerCase()) && pred.score > 0.7) {
          console.warn("AI 拦截到疑似违规图片:", pred.label, pred.score);
          return new Response(JSON.stringify({ 
            error: "图片包含不适当内容，请更换后重试" 
          }), { status: 400 });
        }
      }
    }
  } catch (aiError: any) {
    // 这里输出了详细的错误信息，方便你在 Cloudflare 后台或本地终端排查
    console.error("AI审核失败 - 错误信息:", aiError.message);
    console.error("AI审核失败 - 错误堆栈:", aiError.stack);
    if (aiError.cause) {
      console.error("AI审核失败 - 根本原因:", aiError.cause);
    }
    return new Response(JSON.stringify({ 
      error: "图片审核服务异常，请稍后再试" 
    }), { status: 500 });
  }

  // 4. 写入 R2 并更新数据库
  const fileName = `avatars/${userRecord.id}-${Date.now()}.${file.type.split("/")[1]}`;
  await AVATAR_BUCKET.put(fileName, file.stream(), {
    httpMetadata: { contentType: file.type },
  });

  // 假设你的站点域名为 jiawo8.com，这里拼接公开访问的图片 URL
  // 注意：R2 默认不支持公网直接访问，你需要给 R2 绑定自定义域名或通过 Worker 代理读取
  const avatarUrl = `https://avatar.jiawo8.com/${fileName}`; 

  await SITE_DB.prepare(
    "UPDATE users SET avatar_url = ?1, last_avatar_update = CURRENT_TIMESTAMP WHERE id = ?2"
  ).bind(avatarUrl, userRecord.id).run();

  return new Response(null, { status: 302, headers: { Location: "/profile?upload=success" } });
};
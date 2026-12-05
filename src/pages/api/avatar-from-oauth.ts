import type { APIRoute } from "astro";
import { getRuntime } from "@astrojs/cloudflare/runtime";

const ALLOWED_PROVIDERS = ["weibo", "qq"];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

// 把绑定时存下的微博 / QQ 头像地址当成头像
export const post: APIRoute = async ({ request, locals }) => {
  const username = locals.username;
  if (!username) return new Response("Unauthorized", { status: 401 });

  const form = await request.formData();
  const provider = form.get("provider")?.toString() || "";
  if (!ALLOWED_PROVIDERS.includes(provider)) {
    return json({ error: "不支持的平台" }, 400);
  }

  const runtime = getRuntime(request);
  const env = runtime.env as Env;
  const { SITE_DB, AVATAR_BUCKET, AI } = env;

  const userRecord = await SITE_DB.prepare(
    "SELECT id, last_avatar_update, oauth_profile FROM users WHERE username = ?1"
  ).bind(username).first<{ id: number; last_avatar_update: string | null; oauth_profile: string | null }>();

  if (!userRecord) return json({ error: "用户不存在" }, 404);

  // 1. 频率限制，和上传头像保持一致
  if (userRecord.last_avatar_update) {
    const lastUpdate = new Date(userRecord.last_avatar_update + "Z").getTime();
    const minutesSinceLast = (Date.now() - lastUpdate) / (1000 * 60);
    if (minutesSinceLast < 5) {
      const remainingMinutes = Math.ceil(5 - minutesSinceLast);
      return json({ error: `你更换头像太频繁了，请在 ${remainingMinutes} 分钟后再试。` }, 429);
    }
  }

  // 2. 取出绑定时保存的头像地址
  let profileData: Record<string, any> = {};
  try {
    profileData = userRecord.oauth_profile ? JSON.parse(userRecord.oauth_profile) : {};
  } catch {
    profileData = {};
  }

  const remoteUrl: string = profileData?.[provider]?.avatar || "";
  if (!remoteUrl) {
    return json({ error: "没有取到该平台头像，请重新绑定一次后再试" }, 400);
  }

  // 3. 服务端下载头像
  let imageRes: Response;
  try {
    imageRes = await fetch(remoteUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; jiawo8-avatar/1.0)",
        "Referer": provider === "weibo" ? "https://weibo.com/" : "https://qzone.qq.com/",
      },
    });
  } catch (err: any) {
    console.error("头像下载失败", err?.message);
    return json({ error: "头像下载失败，请稍后重试" }, 502);
  }

  if (!imageRes.ok) {
    return json({ error: `头像下载失败 (HTTP ${imageRes.status})` }, 502);
  }

  const contentType = (imageRes.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
  if (!allowedTypes.includes(contentType)) {
    return json({ error: "该头像格式不支持（可能需要 GIF），请手动上传图片" }, 400);
  }

  const arrayBuffer = await imageRes.arrayBuffer();
  if (arrayBuffer.byteLength === 0) return json({ error: "头像内容为空" }, 502);
  if (arrayBuffer.byteLength > 2 * 1024 * 1024) {
    return json({ error: "头像图片超过 2MB，请手动上传" }, 413);
  }

  // 4. AI 审核，和上传头像用同一套规则
  try {
    const imageArray = Array.from(new Uint8Array(arrayBuffer));
    const aiResponse = (await AI.run("@cf/microsoft/resnet-50", {
      image: imageArray,
    })) as { label: string; score: number }[];

    const blockedLabels = ["bikini", "brassiere", "cleavage", "negligee", "maillot", "swimming trunks"];
    if (aiResponse && aiResponse.length > 0) {
      for (const pred of aiResponse) {
        if (blockedLabels.includes(pred.label.toLowerCase()) && pred.score > 0.7) {
          console.warn("AI 拦截到疑似违规的第三方头像:", pred.label, pred.score);
          return json({ error: "该头像包含不适当内容，请手动上传一张合适的图片" }, 400);
        }
      }
    }
  } catch (aiError: any) {
    console.error("AI审核失败 - 错误信息:", aiError?.message);
    return json({ error: "图片审核服务异常，请稍后再试" }, 500);
  }

  // 5. 写入 R2 并更新数据库
  const ext = contentType === "image/png" ? "png" : contentType === "image/webp" ? "webp" : "jpg";
  const fileName = `avatars/${userRecord.id}-${Date.now()}.${ext}`;

  await AVATAR_BUCKET.put(fileName, arrayBuffer, {
    httpMetadata: { contentType },
  });

  const avatarUrl = `https://avatar.jiawo8.com/${fileName}`;

  await SITE_DB.prepare(
    "UPDATE users SET avatar_url = ?1, last_avatar_update = CURRENT_TIMESTAMP WHERE id = ?2"
  ).bind(avatarUrl, userRecord.id).run();

  return new Response(null, { status: 302, headers: { Location: "/profile?upload=success" } });
};

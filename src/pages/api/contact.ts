import type { APIRoute } from "astro";
import { getRuntime } from "@astrojs/cloudflare/runtime";
import { isValidEmail } from "../../utils/email";
import { parseText, LIMITS } from "../../utils/validation";
import { rateLimit, getClientIp } from "../../utils/rate-limit";

export const post: APIRoute = async ({ request }) => {
  const runtime = getRuntime(request);
  const { SITE_DB } = runtime.env as { SITE_DB: D1Database };

  // 限流：按 IP，10 分钟内最多 5 条留言
  const ip = getClientIp(request);
  const limit = await rateLimit(request, "contact", ip, 5, 600);
  if (!limit.allowed) {
    return new Response(null, { status: 302, headers: { Location: "/?contact=error" } });
  }

  const form = await request.formData();
  const raw = (key: string): string | null => {
    const v = form.get(key);
    if (typeof v !== "string") return null;
    const t = v.trim();
    return t === "" ? null : t;
  };

  const message = parseText(raw("message"), LIMITS.textMax);
  const nickname = parseText(raw("nickname"), LIMITS.nicknameMax);
  const emailRaw = raw("email");

  // 服务端校验：留言必填且不超长；邮箱选填，填写则必须是合法格式
  if (!message.value || !message.ok || !nickname.ok) {
    return new Response(null, { status: 302, headers: { Location: "/?contact=error" } });
  }

  let email: string | null = null;
  if (emailRaw) {
    if (!isValidEmail(emailRaw) || emailRaw.length > LIMITS.emailMax) {
      return new Response(null, { status: 302, headers: { Location: "/?contact=error" } });
    }
    email = emailRaw;
  }

  // 如果未填昵称，生成一个随机唯一昵称
  let nicknameValue = nickname.value;
  if (!nicknameValue) {
    nicknameValue = `匿名用户_${Date.now().toString().slice(-4)}`;
  }

  try {
    await SITE_DB.prepare(
      "INSERT INTO messages (nickname, email, message) VALUES (?1, ?2, ?3)"
    ).bind(nicknameValue, email, message.value).run();

    return new Response(null, { status: 302, headers: { Location: "/?contact=success" } });
  } catch (error) {
    console.error("留言保存失败:", error);
    return new Response(null, { status: 302, headers: { Location: "/?contact=error" } });
  }
};

export const get: APIRoute = () => {
  return new Response(null, { status: 302, headers: { Location: "/" } });
};

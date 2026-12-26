import type { APIRoute } from "astro";
import { getUserByEmail, setVerificationToken } from "../../db";
import { normalizeEmail, isValidEmail } from "../../utils/email";
import { sendMail } from "../../utils/mailer";
import { getRuntime } from "@astrojs/cloudflare/runtime";
import { LIMITS } from "../../utils/validation";
import { rateLimit, getClientIp } from "../../utils/rate-limit";

export const post: APIRoute = async ({ request }) => {
  const runtime = getRuntime(request);
  const env = runtime?.env as Record<string, string> | undefined;
  const domain = env?.PUBLIC_DOMAIN || "jiawo8.com";

  // 限流：按 IP，10 分钟内最多重发 5 次验证邮件
  const ip = getClientIp(request);
  const limit = await rateLimit(request, "resend_verify", ip, 5, 600);
  if (!limit.allowed) {
    return new Response(null, { status: 302, headers: { Location: "/resend-verification?success=1" } });
  }

  const form = await request.formData();
  const email = normalizeEmail(form.get("email"));

  // 邮箱格式不合法时直接静默返回，不查库（防枚举）
  if (!email || !isValidEmail(email) || email.length > LIMITS.emailMax) {
    return new Response(null, { status: 302, headers: { Location: "/resend-verification?success=1" } });
  }

  const user = await getUserByEmail(request, email);

  // 用户存在且未激活时发送
  if (user && user.email_verified !== 1) {
    const token = crypto.randomUUID();
    await setVerificationToken(request, user.id, token);

    const verifyUrl = `https://${domain}/verify?token=${token}`;
    
    // 使用全局 sendMail
    const mailResult = await sendMail(request, {
      to: email,
      subject: "请重新验证您的邮箱 - 加我吧",
      action: "resend_verify",
      html: `<p>您好 ${user.username}，</p><p>请点击下方链接完成注册：</p><p><a href="${verifyUrl}">${verifyUrl}</a></p><p>链接 24 小时内有效。</p>`,
    });

    if (!mailResult.success && !mailResult.throttled) {
       console.error("重发验证邮件失败:", mailResult.error);
    }
  }

  // 统一静默拦截，防枚举
  return new Response(null, { status: 302, headers: { Location: "/resend-verification?success=1" } });
};

export const get: APIRoute = () => {
  return new Response(null, { status: 302, headers: { Location: "/resend-verification" } });
};
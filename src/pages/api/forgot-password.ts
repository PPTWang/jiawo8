import type { APIRoute } from "astro";
import { getUserByEmail, setResetToken } from "../../db";
import { normalizeEmail, isValidEmail } from "../../utils/email";
import { sendMail } from "../../utils/mailer";
import { getRuntime } from "@astrojs/cloudflare/runtime";
import { LIMITS } from "../../utils/validation";
import { rateLimit, getClientIp } from "../../utils/rate-limit";

export const post: APIRoute = async ({ request }) => {
  const runtime = getRuntime(request);
  const env = runtime?.env as Record<string, string> | undefined;
  const domain = env?.PUBLIC_DOMAIN || "jiawo8.com";

  // 限流：按 IP，10 分钟内最多发起 5 次找回密码（防邮件中继被刷）
  const ip = getClientIp(request);
  const limit = await rateLimit(request, "forgot_password", ip, 5, 600);
  if (!limit.allowed) {
    return new Response(null, { status: 302, headers: { Location: "/forgot-password?success=1" } });
  }

  const form = await request.formData();
  const email = normalizeEmail(form.get("email"));

  // 邮箱格式不合法时直接静默返回，不查库（防枚举）
  if (!email || !isValidEmail(email) || email.length > LIMITS.emailMax) {
    return new Response(null, { status: 302, headers: { Location: "/forgot-password?success=1" } });
  }

  const user = getUserByEmail ? await getUserByEmail(request, email) : null;

  if (user) {
    const token = crypto.randomUUID();
    await setResetToken(request, email, token);

    const resetUrl = `https://${domain}/reset-password?token=${token}`;

    // 使用全局 sendMail
    const mailResult = await sendMail(request, {
      to: email,
      subject: "重置您的密码 - 加我吧",
      action: "reset_password",
      html: `<p>您好 ${user.username}，</p><p>请点击下方链接重置密码（1小时内有效）：</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
    });

    if (!mailResult.success && !mailResult.throttled) {
      console.error("发送重置邮件失败:", mailResult.error);
    }
  }

  // 防枚举，统一返回成功
  return new Response(null, { status: 302, headers: { Location: "/forgot-password?success=1" } });
};

export const get: APIRoute = () => {
  return new Response(null, { status: 302, headers: { Location: "/forgot-password" } });
};

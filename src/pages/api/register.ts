import type { APIRoute } from "astro";
import { hashPassword } from "../../utils/auth";
import { createUser, getUserByUsername, getUserByEmail, setVerificationToken } from "../../db";
import { normalizeEmail, isValidEmail } from "../../utils/email";
import { sendMail } from "../../utils/mailer";
import { getRuntime } from "@astrojs/cloudflare/runtime";
import { isValidUsername, LIMITS } from "../../utils/validation";
import { rateLimit, getClientIp } from "../../utils/rate-limit";

export const post: APIRoute = async ({ request }) => {
  const runtime = getRuntime(request);
  const env = runtime?.env as Record<string, string> | undefined;
  const domain = env?.PUBLIC_DOMAIN || "jiawo8.com";

  // 限流：按 IP，10 分钟内最多注册 5 个账号
  const ip = getClientIp(request);
  const limit = await rateLimit(request, "register", ip, 5, 600);
  if (!limit.allowed) {
    return new Response(null, { status: 302, headers: { Location: "/register?error=rate_limited" } });
  }

  const form = await request.formData();
  const username = form.get("username")?.toString().trim() || "";
  const password = form.get("password")?.toString() || "";
  const email = normalizeEmail(form.get("email"));
  const gender = form.get("gender")?.toString().trim();

  // 服务端白名单校验：用户名格式、密码长度、邮箱格式、性别枚举
  if (!isValidUsername(username)) {
    return new Response(null, { status: 302, headers: { Location: "/register?error=invalid_username" } });
  }
  if (password.length < LIMITS.passwordMin || password.length > LIMITS.passwordMax) {
    return new Response(null, { status: 302, headers: { Location: "/register?error=invalid_password" } });
  }
  if (!email || !isValidEmail(email) || email.length > LIMITS.emailMax) {
    return new Response(null, { status: 302, headers: { Location: "/register?error=invalid_email" } });
  }
  if (gender !== "male" && gender !== "female") {
    return new Response(null, { status: 302, headers: { Location: "/register?error=gender" } });
  }

  const existingUser = await getUserByUsername(request, username);
  if (existingUser) {
    return new Response(null, { status: 302, headers: { Location: "/register?error=taken" } });
  }

  const existingEmail = await getUserByEmail(request, email);
  if (existingEmail) {
    if (existingEmail.email_verified === 1) {
      return new Response(null, { status: 302, headers: { Location: `/register?error=email_taken` } });
    } else {
      return new Response(null, { status: 302, headers: { Location: `/register?error=email_unverified&email=${encodeURIComponent(email)}` } });
    }
  }

  const hash = await hashPassword(password);

  let userId: number;
  try {
    userId = await createUser(request, username, hash, email, gender);
  } catch (e: any) {
    // 并发下同一邮箱/用户名同时注册：上面的查重可能都被绕过，
    // 这里靠 users.email / users.username 的唯一约束兜底，转成友好提示
    const msg = String(e?.message ?? e);
    if (msg.includes("UNIQUE")) {
      const isUsername = msg.includes("users.username") || msg.toLowerCase().includes("username");
      return new Response(null, {
        status: 302,
        headers: { Location: isUsername ? "/register?error=taken" : "/register?error=email_taken" },
      });
    }
    throw e;
  }

  const token = crypto.randomUUID();
  await setVerificationToken(request, userId, token);

  const verifyUrl = `https://${domain}/verify?token=${token}`;

  // 使用全局 sendMail（限流已在内部自动处理）
  const mailResult = await sendMail(request, {
    to: email,
    subject: "请验证您的邮箱 - 加我吧",
    action: "register",
    html: `<p>您好 ${username}，</p><p>请点击下方链接完成注册：</p><p><a href="${verifyUrl}">${verifyUrl}</a></p><p>链接 24 小时内有效。</p>`,
  });

  // 只有真正的系统报错才记录日志，如果是限流则静默（用户可稍后用重发功能）
  if (!mailResult.success && !mailResult.throttled) {
    console.error("注册邮件发送失败:", mailResult.error);
  }

  return new Response(null, { status: 302, headers: { Location: "/login?registered=1&needVerify=1" } });
};

export const get: APIRoute = () => {
  return new Response(null, { status: 302, headers: { Location: "/register" } });
};

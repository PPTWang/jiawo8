import type { APIRoute } from "astro";
import { hashPassword } from "../../utils/auth";
import { createUser, getUserByUsername, getUserByEmail, setVerificationToken } from "../../db"; // 引入 getUserByEmail
import { sendMail } from "../../utils/mailer";
import { getRuntime } from "@astrojs/cloudflare/runtime";

export const post: APIRoute = async ({ request }) => {
  const runtime = getRuntime(request);
  const env = runtime?.env as Record<string, string> | undefined;
  const resendApiKey = env?.RESEND_API_KEY;
  const domain = env?.PUBLIC_DOMAIN || "jiawo8.com";

  const form = await request.formData();
  const username = form.get("username")?.toString().trim();
  const password = form.get("password")?.toString();
  const email = form.get("email")?.toString().trim();

  if (!username || !password || password.length < 6 || !email) {
    return new Response(null, { status: 302, headers: { Location: "/register?error=invalid" } });
  }

  // 1. 检查用户名是否已存在
  const existingUser = await getUserByUsername(request, username);
  if (existingUser) {
    return new Response(null, { status: 302, headers: { Location: "/register?error=taken" } });
  }

  // 2. 检查邮箱是否已存在
  const existingEmail = await getUserByEmail(request, email);
  if (existingEmail) {
    if (existingEmail.email_verified === 1) {
      // 邮箱已注册且已激活
      return new Response(null, { status: 302, headers: { Location: `/register?error=email_taken` } });
    } else {
      // 邮箱已注册但未激活，把邮箱带到 URL 里，方便前端提供重发链接
      return new Response(null, { status: 302, headers: { Location: `/register?error=email_unverified&email=${encodeURIComponent(email)}` } });
    }
  }

  // 3. 创建用户
  const hash = await hashPassword(password);
  const userId = await createUser(request, username, hash, email); 

  // 4. 生成并保存验证令牌
  const token = crypto.randomUUID();
  await setVerificationToken(request, userId, token);

  // 5. 发送验证邮件
  const verifyUrl = `https://${domain}/verify?token=${token}`;
  try {
    await sendMail(resendApiKey!, {
      to: email,
      from: "noreply@mail.jiawo8.com", 
      subject: "请验证您的邮箱 - 加我吧",
      html: `<p>您好 ${username}，</p><p>请点击下方链接完成注册：</p><p><a href="${verifyUrl}">${verifyUrl}</a></p><p>链接 24 小时内有效。</p>`,
    });
  } catch (err: any) {
    console.error("发送验证邮件失败:", err);
    const errorMsg = err.message || "unknown_error";
    return new Response(null, { 
      status: 302, 
      headers: { Location: `/register?error=${encodeURIComponent(errorMsg)}` } 
    });
  }

  return new Response(null, { status: 302, headers: { Location: "/login?registered=1&needVerify=1" } });
};

export const get: APIRoute = () => {
  return new Response(null, { status: 302, headers: { Location: "/register" } });
};
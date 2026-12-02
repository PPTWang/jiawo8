import type { APIRoute } from "astro";
import { hashPassword } from "../../utils/auth";
import { createUser, getUserByUsername, setVerificationToken } from "../../db";
import { sendMail } from "../../utils/mailer";
import { getRuntime } from "@astrojs/cloudflare/runtime";

export const post: APIRoute = async ({ request, redirect }) => {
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

  const existing = await getUserByUsername(request, username);
  if (existing) {
    return new Response(null, { status: 302, headers: { Location: "/register?error=taken" } });
  }

  const hash = await hashPassword(password);
  // createUser 需要同步修改，插入 email 和 email_verified=0
  const userId = await createUser(request, username, hash, email); 

  // 生成并保存验证令牌
  const token = crypto.randomUUID();
  await setVerificationToken(request, userId, token);

  // 发送验证邮件
  const verifyUrl = `https://${domain}/verify?token=${token}`;
  try {
    await sendMail(resendApiKey!, {
      to: email,
      subject: "请验证您的邮箱 - 加我吧",
      html: `<p>您好 ${username}，</p><p>请点击下方链接完成注册：</p><p><a href="${verifyUrl}">${verifyUrl}</a></p><p>链接 24 小时内有效。</p>`,
    });
  } catch (err) {
    console.error("发送验证邮件失败:", err);
    // 邮件发送失败不影响注册，用户可后续重新发送
  }

  return new Response(null, { status: 302, headers: { Location: "/login?registered=1&needVerify=1" } });
};

export const get: APIRoute = () => {
  return new Response(null, { status: 302, headers: { Location: "/register" } });
};
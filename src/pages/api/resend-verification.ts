import type { APIRoute } from "astro";
import { getUserByEmail, setVerificationToken, updateVerificationSentTime } from "../../db";
import { sendMail } from "../../utils/mailer";
import { getRuntime } from "@astrojs/cloudflare/runtime";

export const post: APIRoute = async ({ request }) => {
  const runtime = getRuntime(request);
  const env = runtime?.env as Record<string, string> | undefined;
  const resendApiKey = env?.RESEND_API_KEY;
  const domain = env?.PUBLIC_DOMAIN || "jiawo8.com";

  const form = await request.formData();
  const email = form.get("email")?.toString().trim();

  if (!email) {
    return new Response(null, { status: 302, headers: { Location: "/resend-verification?success=1" } });
  }

  const user = await getUserByEmail(request, email);

  // 核心逻辑：用户存在、未激活，并且满足 5 分钟冷却时间
  if (user && user.email_verified !== 1) {
    let canSend = true;

    if (user.last_verification_sent_at) {
      const lastSent = new Date(user.last_verification_sent_at + 'Z').getTime();
      const now = Date.now();
      const minutesSinceLast = (now - lastSent) / (1000 * 60);
      
      if (minutesSinceLast < 5) {
        canSend = false;
      }
    }

    if (canSend) {
      const token = crypto.randomUUID();
      
      await setVerificationToken(request, user.id, token);
      await updateVerificationSentTime(request, user.id);

      const verifyUrl = `https://${domain}/verify?token=${token}`;
      try {
        await sendMail(resendApiKey!, {
          to: email,
          from: "noreply@mail.jiawo8.com", // 确保使用了正确的子域名
          subject: "请重新验证您的邮箱 - 加我吧",
          html: `<p>您好 ${user.username}，</p><p>请点击下方链接完成注册：</p><p><a href="${verifyUrl}">${verifyUrl}</a></p><p>链接 24 小时内有效。</p>`,
        });
      } catch (err) {
        // 静默处理错误，只记录日志，防止泄露系统信息
        console.error("重发验证邮件失败:", err);
      }
    } else {
      console.log(`邮箱 ${email} 触发频控，静默拦截。`);
    }
  }

  // 统一返回成功页，防枚举探测
  return new Response(null, { status: 302, headers: { Location: "/resend-verification?success=1" } });
};

export const get: APIRoute = () => {
  return new Response(null, { status: 302, headers: { Location: "/resend-verification" } });
};
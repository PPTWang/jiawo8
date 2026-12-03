import type { APIRoute } from "astro";
import { setResetToken, getUserForPasswordReset, updateResetSentTime } from "../../db";
import { sendMail } from "../../utils/mailer";
import { getRuntime } from "@astrojs/cloudflare/runtime";

export const post: APIRoute = async ({ request }) => {
  const runtime = getRuntime(request);
  const env = runtime?.env as Record<string, string> | undefined;
  const form = await request.formData();
  const email = form.get("email")?.toString().trim();

  if (!email) {
    return new Response(null, { status: 302, headers: { Location: "/forgot-password?success=1" } });
  }

  const user = await getUserForPasswordReset(request, email);
  
  if (user) {
    let canSend = true;

    // 检查 60 秒冷却时间
    if (user.last_reset_sent_at) {
      const lastSent = new Date(user.last_reset_sent_at + 'Z').getTime();
      const now = Date.now();
      const secondsSinceLast = (now - lastSent) / 1000;
      if (secondsSinceLast < 60) {
        canSend = false;
      }
    }

    if (canSend) {
      const token = crypto.randomUUID();
      
      // 写入 Token 和 发送时间
      await setResetToken(request, email, token);
      await updateResetSentTime(request, user.id);

      const resetUrl = `https://${env?.PUBLIC_DOMAIN || "jiawo8.com"}/reset-password?token=${token}`;
      
      try {
        await sendMail(env?.RESEND_API_KEY!, {
          to: email,
          from: "noreply@mail.jiawo8.com",
          subject: "重置您的密码 - 加我吧",
          html: `<p>您好 ${user.username}，</p><p>请点击下方链接重置密码（1小时内有效）：</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
        });
      } catch (err) {
        console.error("发送重置邮件失败:", err);
      }
    } else {
      // 触发频控，静默拦截
      console.log(`邮箱 ${email} 重置密码触发频控，拦截发送。`);
    }
  }

  // 无论邮箱是否存在、是否触发频控，统一返回成功页
  return new Response(null, { status: 302, headers: { Location: "/forgot-password?success=1" } });
};
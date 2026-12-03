import type { APIRoute } from "astro";
import { getUserByEmail, setResetToken } from "../../db";
import { sendMail } from "../../utils/mailer";
import { getRuntime } from "@astrojs/cloudflare/runtime";

export const post: APIRoute = async ({ request }) => {
  const runtime = getRuntime(request);
  const env = runtime?.env as Record<string, string> | undefined;
  const form = await request.formData();
  const email = form.get("email")?.toString().trim();

  if (!email) return new Response(null, { status: 302, headers: { Location: "/forgot-password?success=1" } });

  const user = await getUserByEmail(request, email);
  if (user) {
    const token = crypto.randomUUID();
    await setResetToken(request, email, token);
    const resetUrl = `https://${env?.PUBLIC_DOMAIN || "jiawo8.com"}/reset-password?token=${token}`;
    
    try {
      await sendMail(env?.RESEND_API_KEY!, {
        to: email,
        from: "noreply@mail.jiawo8.com",
        subject: "重置您的密码 - 加我吧",
        html: `<p>您好 ${user.username}，</p><p>请点击下方链接重置密码（1小时内有效）：</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
      });
    } catch (err) { console.error(err); }
  }
  // 统一返回成功页防枚举
  return new Response(null, { status: 302, headers: { Location: "/forgot-password?success=1" } });
};
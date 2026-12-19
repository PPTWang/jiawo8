import { Resend } from 'resend';
import { getRuntime } from "@astrojs/cloudflare/runtime";

export interface MailOptions {
  to: string;
  subject: string;
  html: string;
  action: string; // 增加 action 字段，用于区分是注册、重置还是其他，方便后台统计
}

/** 日志里只保留邮箱首字符 + 域名，避免完整邮箱进入日志 */
function maskEmail(email: string): string {
  const at = email.indexOf("@");
  if (at <= 0) return "***";
  return `${email[0]}***@${email.slice(at + 1)}`;
}

export async function sendMail(request: Request, options: MailOptions): Promise<{ success: boolean; throttled?: boolean; error?: any }> {
  const runtime = getRuntime(request);
  const env = runtime?.env as Record<string, any> | undefined;
  const { SITE_DB } = env as { SITE_DB: D1Database };
  const resendApiKey = env?.RESEND_API_KEY;

  if (!resendApiKey) {
    console.error("缺少 RESEND_API_KEY");
    return { success: false, error: "Missing API Key" };
  }

  const email = options.to.toLowerCase().trim();
  const fromAddress = 'noreply@mail.jiawo8.com'; // 全局统一发件人

  // ==========================================
  // 核心限流逻辑：全局 60 秒频控
  // ==========================================
  const lastLog = await SITE_DB.prepare(
    "SELECT sent_at FROM email_logs WHERE email = ?1 AND sent_at > DATETIME('now', '-60 seconds') LIMIT 1"
  ).bind(email).first<{ sent_at: string }>();

  if (lastLog) {
    console.log(`[邮件限流拦截] 邮箱 ${maskEmail(email)} 触发 60 秒频控，动作: ${options.action}`);
    return { success: false, throttled: true };
  }

  // 记录发送日志（先记录再发送，防止并发击穿）
  await SITE_DB.prepare(
    "INSERT INTO email_logs (email, action) VALUES (?1, ?2)"
  ).bind(email, options.action).run();

  // 开始发送
  try {
    const resend = new Resend(resendApiKey);
    const { data, error } = await resend.emails.send({
      from: fromAddress,
      to: email,
      subject: options.subject,
      html: options.html,
    });

    if (error) throw error;
    return { success: true };
  } catch (err: any) {
    console.error(`[邮件发送失败] 动作: ${options.action}, 错误:`, err);
    return { success: false, error: err.message };
  }
}

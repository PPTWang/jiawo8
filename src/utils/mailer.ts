import { Resend } from 'resend';

export interface MailOptions {
  to: string | string[];
  subject: string;
  html: string;
  from?: string;
}

export async function sendMail(apiKey: string, options: MailOptions) {
  const resend = new Resend(apiKey);
  const fromAddress = options.from || 'noreply@jiawo8.com'; // 替换为你在 Resend 验证过的域名

  const { data, error } = await resend.emails.send({
    from: fromAddress,
    to: Array.isArray(options.to) ? options.to : [options.to],
    subject: options.subject,
    html: options.html,
  });

  if (error) {
    console.error('Resend 发送失败:', error);
    throw new Error(`邮件发送失败: ${error.message}`);
  }
  return data;
}
import nodemailer from 'nodemailer';

export interface MailResult { delivered: boolean; devCode?: string }

const exposeDevCodes = process.env.EXPOSE_DEV_CODES === '1' || process.env.NODE_ENV !== 'production';

export async function sendAuthEmail(email: string, subject: string, text: string, code?: string): Promise<MailResult> {
  const host = process.env.SMTP_HOST;
  if (!host) {
    if (exposeDevCodes) return { delivered: false, devCode: code };
    throw new Error('Email delivery is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and MAIL_FROM.');
  }
  const transporter = nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === '1',
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || '' } : undefined,
  });
  await transporter.sendMail({
    from: process.env.MAIL_FROM || 'Virtual Indore <no-reply@virtualindore.local>',
    to: email,
    subject,
    text,
  });
  return { delivered: true };
}

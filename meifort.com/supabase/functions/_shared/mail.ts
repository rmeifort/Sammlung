// Gemeinsamer E-Mail-Versand für alle Edge Functions.
//
// Versandweg wird über Umgebungsvariablen gewählt (supabase/functions/.env):
//   1. RESEND_API_KEY gesetzt          -> Resend-API (wie auf www.meifort.com)
//   2. SMTP_HOST gesetzt               -> eigener SMTP-Server (z. B. Hosting-Provider)
//   3. sonst (lokale Entwicklung)      -> Mailpit (http://127.0.0.1:54324)

export interface MailOptions {
  to: string;
  subject: string;
  html: string;
  replyTo?: string;
  /** Absender als "Name <adresse>" oder nur Adresse */
  from?: string;
}

export interface MailResult {
  success: boolean;
  id?: string;
  transport: 'resend' | 'smtp' | 'mailpit';
  error?: string;
}

function parseAddress(value: string): { name: string; email: string } {
  const match = value.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  if (match) return { name: match[1].replace(/^"|"$/g, ''), email: match[2] };
  return { name: '', email: value.trim() };
}

async function sendViaResend(apiKey: string, from: string, opts: MailOptions): Promise<MailResult> {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from,
      to: [opts.to],
      ...(opts.replyTo ? { reply_to: opts.replyTo } : {}),
      subject: opts.subject,
      html: opts.html,
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    return { success: false, transport: 'resend', error: data.message || `Resend HTTP ${response.status}` };
  }
  return { success: true, transport: 'resend', id: data.id };
}

async function sendViaSmtp(from: string, opts: MailOptions): Promise<MailResult> {
  const { default: nodemailer } = await import('npm:nodemailer@6.9.16');
  const port = parseInt(Deno.env.get('SMTP_PORT') || '587', 10);
  const user = Deno.env.get('SMTP_USER');
  const pass = Deno.env.get('SMTP_PASS');
  const transporter = nodemailer.createTransport({
    host: Deno.env.get('SMTP_HOST'),
    port,
    secure: port === 465, // 465 = implizites TLS, 587 = STARTTLS
    requireTLS: port !== 465, // bei 587 STARTTLS erzwingen, nie unverschlüsselt anmelden
    ...(user ? { auth: { user, pass } } : {}),
  });
  const info = await transporter.sendMail({
    from,
    to: opts.to,
    replyTo: opts.replyTo,
    subject: opts.subject,
    html: opts.html,
  });
  return { success: true, transport: 'smtp', id: info.messageId };
}

async function sendViaMailpit(from: string, opts: MailOptions): Promise<MailResult> {
  const base = Deno.env.get('MAILPIT_URL') || 'http://inbucket:8025';
  const sender = parseAddress(from);
  const response = await fetch(`${base}/api/v1/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      From: { Email: sender.email, Name: sender.name },
      To: [{ Email: opts.to }],
      ...(opts.replyTo ? { ReplyTo: [{ Email: opts.replyTo }] } : {}),
      Subject: opts.subject,
      HTML: opts.html,
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    return { success: false, transport: 'mailpit', error: `Mailpit HTTP ${response.status}` };
  }
  return { success: true, transport: 'mailpit', id: data.ID };
}

export async function sendMail(opts: MailOptions): Promise<MailResult> {
  const from = opts.from || Deno.env.get('MAIL_FROM') || 'meifort.com <noreply@meifort.com>';
  try {
    const resendApiKey = Deno.env.get('RESEND_API_KEY');
    if (resendApiKey) return await sendViaResend(resendApiKey, from, opts);
    if (Deno.env.get('SMTP_HOST')) return await sendViaSmtp(from, opts);
    return await sendViaMailpit(from, opts);
  } catch (error) {
    return {
      success: false,
      transport: Deno.env.get('RESEND_API_KEY') ? 'resend' : Deno.env.get('SMTP_HOST') ? 'smtp' : 'mailpit',
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

export function escapeHtml(text: string): string {
  const map: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
  return text.replace(/[&<>"']/g, (char) => map[char]);
}

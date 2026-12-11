// Kontaktformular: Captcha prüfen und Nachricht per E-Mail weiterleiten.
// Versand über _shared/mail.ts (Resend, SMTP oder lokal Mailpit).
import { sendMail, escapeHtml } from '../_shared/mail.ts';

interface ContactEmailPayload {
  name: string;
  email: string;
  subject: string;
  message: string;
  captchaToken: string;
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

async function verifyCaptcha(token: string): Promise<boolean> {
  const secret = Deno.env.get('TURNSTILE_SECRET_KEY');
  
  // If no secret configured, reject the request (security requirement)
  if (!secret) {
    console.error('TURNSTILE_SECRET_KEY not configured - rejecting request for security');
    return false;
  }

  // Token is required when secret is configured
  if (!token) {
    console.error('No captcha token provided');
    return false;
  }

  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        secret,
        response: token,
      }),
    });

    const result = await response.json();
    return result.success === true;
  } catch (error) {
    console.error('Captcha verification error:', error);
    return false;
  }
}

Deno.serve(async (req: Request) => {
  // Handle CORS
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  try {
    const { name, email, subject, message, captchaToken }: ContactEmailPayload = await req.json();

    // Validate required fields
    if (!name || !email || !subject || !message) {
      return new Response(
        JSON.stringify({ error: 'Alle Felder sind erforderlich' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Verify captcha token (EDGE-05 security fix)
    const captchaValid = await verifyCaptcha(captchaToken || '');
    if (!captchaValid) {
      return new Response(
        JSON.stringify({ error: 'Captcha-Verifizierung fehlgeschlagen. Bitte versuchen Sie es erneut.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const fromEmail = Deno.env.get('RESEND_FROM_EMAIL') || Deno.env.get('MAIL_FROM') || 'Kontaktformular <noreply@meifort.com>';
    const toEmail = Deno.env.get('CONTACT_TO_EMAIL') || 'ralf@meifort.com';

    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #333; border-bottom: 2px solid #007bff; padding-bottom: 10px;">Neue Kontaktanfrage</h2>
        
        <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
          <tr>
            <td style="padding: 10px; background: #f5f5f5; font-weight: bold; width: 120px;">Name:</td>
            <td style="padding: 10px; background: #fafafa;">${escapeHtml(name)}</td>
          </tr>
          <tr>
            <td style="padding: 10px; background: #f5f5f5; font-weight: bold;">E-Mail:</td>
            <td style="padding: 10px; background: #fafafa;"><a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a></td>
          </tr>
          <tr>
            <td style="padding: 10px; background: #f5f5f5; font-weight: bold;">Betreff:</td>
            <td style="padding: 10px; background: #fafafa;">${escapeHtml(subject)}</td>
          </tr>
        </table>
        
        <h3 style="color: #333; margin-top: 30px;">Nachricht:</h3>
        <div style="background: #f9f9f9; padding: 20px; border-radius: 8px; border-left: 4px solid #007bff;">
          <p style="margin: 0; white-space: pre-wrap; line-height: 1.6;">${escapeHtml(message)}</p>
        </div>
        
        <p style="color: #666; font-size: 12px; margin-top: 30px; padding-top: 20px; border-top: 1px solid #eee;">
          Diese Nachricht wurde über das Kontaktformular auf Ihrer Website gesendet.
        </p>
      </div>
    `;

    const result = await sendMail({
      from: fromEmail,
      to: toEmail,
      replyTo: email,
      subject: `Kontaktanfrage: ${subject}`,
      html: htmlContent,
    });

    if (!result.success) {
      throw new Error(result.error);
    }

    console.log(`Email sent via ${result.transport}:`, result.id);

    return new Response(
      JSON.stringify({ success: true, messageId: result.id }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('Error sending email:', err);
    return new Response(
      JSON.stringify({ error: 'E-Mail konnte nicht gesendet werden', details: err instanceof Error ? err.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});


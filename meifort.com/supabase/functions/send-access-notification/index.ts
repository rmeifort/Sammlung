// Benachrichtigung bei Freigabe des Fotoalbums.
// Versand über _shared/mail.ts (Resend, SMTP oder lokal Mailpit).
import { sendMail, escapeHtml } from '../_shared/mail.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface RequestPayload {
  email: string;
  name: string;
}

Deno.serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { email, name }: RequestPayload = await req.json();

    if (!email) {
      return new Response(
        JSON.stringify({ error: 'Email is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const fromEmail = Deno.env.get('RESEND_FROM_EMAIL') || Deno.env.get('MAIL_FROM') || 'Fotoalbum <noreply@meifort.com>';
    const siteUrl = Deno.env.get('SITE_URL') || 'http://localhost:8080';

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            line-height: 1.6;
            color: #333;
            max-width: 600px;
            margin: 0 auto;
            padding: 20px;
          }
          .header {
            background: linear-gradient(135deg, #0a0a0f 0%, #1a1a24 100%);
            color: #c9a962;
            padding: 30px;
            text-align: center;
            border-radius: 12px 12px 0 0;
          }
          .content {
            background: #f8f8f8;
            padding: 30px;
            border-radius: 0 0 12px 12px;
          }
          .button {
            display: inline-block;
            background: #c9a962;
            color: #0a0a0f;
            padding: 12px 24px;
            text-decoration: none;
            border-radius: 8px;
            font-weight: 600;
            margin-top: 20px;
          }
          .footer {
            text-align: center;
            color: #888;
            font-size: 12px;
            margin-top: 20px;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1 style="margin: 0; font-size: 24px;">Fotoalbum</h1>
          <p style="margin: 10px 0 0; opacity: 0.9;">Ralf Meifort</p>
        </div>
        <div class="content">
          <h2 style="color: #0a0a0f; margin-top: 0;">Hallo ${escapeHtml(name || 'Besucher')},</h2>
          <p>Gute Nachrichten! Ihre Anfrage für den Zugang zum Fotoalbum wurde genehmigt.</p>
          <p>Sie können ab sofort alle Fotos ansehen und durchstöbern.</p>
          <p style="text-align: center;">
            <a href="${siteUrl}/fotoalbum" class="button">
              Zum Fotoalbum
            </a>
          </p>
          <p>Viel Spaß beim Anschauen der Fotos!</p>
          <p>Mit freundlichen Grüßen,<br>Ralf Meifort</p>
        </div>
        <div class="footer">
          <p>Diese E-Mail wurde automatisch versendet.</p>
        </div>
      </body>
      </html>
    `;

    const result = await sendMail({
      from: fromEmail,
      to: email,
      subject: 'Zugang zum Fotoalbum freigeschaltet',
      html: htmlContent,
    });

    if (!result.success) {
      throw new Error(result.error);
    }

    return new Response(
      JSON.stringify({ success: true, id: result.id }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('Error sending email:', err);
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Failed to send email' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});


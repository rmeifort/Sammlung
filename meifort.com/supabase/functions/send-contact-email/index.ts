// Keine npm-Abhängigkeiten - nur native Deno fetch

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

async function sendEmailViaResend(
  apiKey: string,
  from: string,
  to: string,
  replyTo: string,
  subject: string,
  html: string
): Promise<{ success: boolean; id?: string; error?: string }> {
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        reply_to: replyTo,
        subject,
        html,
      }),
    });

    const data = await response.json();
    
    if (!response.ok) {
      return { success: false, error: data.message || 'Failed to send email' };
    }

    return { success: true, id: data.id };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

Deno.serve(async (req: Request) => {
  // Handle CORS
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  try {
    const resendApiKey = Deno.env.get('RESEND_API_KEY');
    if (!resendApiKey) {
      throw new Error('RESEND_API_KEY not configured');
    }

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

    const fromEmail = Deno.env.get('RESEND_FROM_EMAIL') || 'Kontaktformular <onboarding@resend.dev>';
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

    const result = await sendEmailViaResend(
      resendApiKey,
      fromEmail,
      toEmail,
      email,
      `Kontaktanfrage: ${subject}`,
      htmlContent
    );

    if (!result.success) {
      throw new Error(result.error);
    }

    console.log('Email sent successfully:', result.id);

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

function escapeHtml(text: string): string {
  const map: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  };
  return text.replace(/[&<>"']/g, (char) => map[char]);
}

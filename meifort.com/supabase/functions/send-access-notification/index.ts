// E-Mail-Versand über SMTP (web-smtp-oxcs.hostingplatform.com)
// Keine npm-Abhängigkeiten - native Deno SMTP

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface RequestPayload {
  toEmail: string;
  toName: string;
  subject: string;
  html: string;
}

async function sendEmailViaSMTP(
  smtpHost: string,
  smtpPort: number,
  username: string,
  password: string,
  fromEmail: string,
  toEmail: string,
  toName: string,
  subject: string,
  html: string
): Promise<{ success: boolean; error?: string }> {
  try {
    // SMTP-Verbindung aufbauen
    const conn = await Deno.connect({ hostname: smtpHost, port: smtpPort });
    const reader = new TextDecoderReader(conn.readable);
    const writer = new TextEncoderWriter(conn.writable);

    // Helper für SMTP-Kommunikation
    async function readLine(): Promise<string | null> {
      const line = await reader.read();
      if (line === null) return null;
      return line.replace(/\r?\n$/, '');
    }

    async function sendLine(line: string): Promise<void> {
      await writer.write(`${line}\r\n`);
    }

    // Server-Grüßwort erwarten
    const greeting = await readLine();
    console.log('SMTP Greeting:', greeting);

    // EHLO senden
    await sendLine(`EHLO ${Deno.hostname()}`);
    await readLine();

    // STARTTLS
    await sendLine('STARTTLS');
    const tlsResponse = await readLine();
    console.log('STARTTLS response:', tlsResponse);

    if (tlsResponse?.startsWith('2')) {
      // TLS-Verbindung aufbauen
      const tlsConn = await Deno.startTls(conn, { hostname: smtpHost });
      const tlsReader = new TextDecoderReader(tlsConn.readable);
      const tlsWriter = new TextEncoderWriter(tlsConn.writable);

      // EHLO nach STARTTLS
      await tlsWriter.write(`EHLO ${Deno.hostname()}\r\n`);
      await tlsReader.read();

      // AUTH LOGIN
      await tlsWriter.write('AUTH LOGIN\r\n');
      await tlsReader.read();

      // Username base64
      const userB64 = btoa(username);
      await tlsWriter.write(`${userB64}\r\n`);
      await tlsReader.read();

      // Password base64
      const passB64 = btoa(password);
      await tlsWriter.write(`${passB64}\r\n`);
      const authResp = await tlsReader.read();
      console.log('AUTH response:', authResp);

      if (!authResp?.startsWith('2')) {
        tlsConn.close();
        return { success: false, error: 'AUTH failed' };
      }

      // MAIL FROM
      await tlsWriter.write(`MAIL FROM:<${fromEmail}>\r\n`);
      await tlsReader.read();

      // RCPT TO
      await tlsWriter.write(`RCPT TO:<${toEmail}>\r\n`);
      await tlsReader.read();

      // DATA
      await tlsWriter.write('DATA\r\n');
      await tlsReader.read();

      // E-Mail Header und Body
      const headers = [
        `From: <${fromEmail}>`,
        `To: ${toName} <${toEmail}>`,
        `Subject: ${subject}`,
        'MIME-Version: 1.0',
        'Content-Type: text/html; charset=UTF-8',
        '',
        html,
        '',
        '.',
      ];

      for (const line of headers) {
        await tlsWriter.write(`${line}\r\n`);
      }

      const dataResp = await tlsReader.read();
      console.log('DATA response:', dataResp);

      tlsConn.close();

      if (dataResp?.startsWith('2')) {
        return { success: true };
      } else {
        return { success: false, error: 'DATA failed' };
      }
    }

    conn.close();
    return { success: false, error: 'STARTTLS not supported' };
  } catch (error) {
    console.error('SMTP error:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // SMTP-Konfiguration aus Umgebungsvariablen
    const smtpHost = Deno.env.get('SMTP_HOST') || 'web-smtp-oxcs.hostingplatform.com';
    const smtpPort = parseInt(Deno.env.get('SMTP_PORT') || '587');
    const smtpUser = Deno.env.get('SMTP_USER');
    const smtpPass = Deno.env.get('SMTP_PASS');
    const fromEmail = Deno.env.get('SMTP_FROM_EMAIL') || 'noreply@meifort.com';
    const siteUrl = Deno.env.get('SITE_URL') || 'http://localhost:5173';

    if (!smtpUser || !smtpPass) {
      throw new Error('SMTP credentials not configured');
    }

    const { toEmail, toName, subject, html }: RequestPayload = await req.json();

    if (!toEmail) {
      return new Response(
        JSON.stringify({ error: 'toEmail is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const result = await sendEmailViaSMTP(
      smtpHost,
      smtpPort,
      smtpUser,
      smtpPass,
      fromEmail,
      toEmail,
      toName || toEmail,
      subject,
      html
    );

    if (!result.success) {
      throw new Error(result.error);
    }

    return new Response(
      JSON.stringify({ success: true }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('Error:', err);
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Failed to send email' }),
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

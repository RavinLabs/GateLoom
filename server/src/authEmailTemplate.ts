function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface OtpEmailContent {
  subject: string;
  html: string;
  text: string;
}

/**
 * Builds a minimal, email-client-safe dark OTP + one-click magic sign-in email.
 * Uses table layout & inline CSS only so Gmail, Apple Mail, and Outlook render it crisply
 * with zero external image dependencies.
 */
export function buildOtpEmailContent(opts: {
  toEmail: string;
  code: string;
  magicLinkUrl?: string;
  expiresMinutes?: number;
}): OtpEmailContent {
  const { toEmail, code, magicLinkUrl } = opts;
  const expiresMinutes = opts.expiresMinutes ?? 10;
  const safeEmail = escapeHtml(toEmail);
  const safeCode = escapeHtml(code);
  const safeLink = magicLinkUrl ? escapeHtml(magicLinkUrl) : '';
  const digits = safeCode.split('');

  const digitCells = digits
    .map(
      (d) => `<td align="center" valign="middle" style="padding:0 4px;">
        <div style="width:44px;height:52px;line-height:52px;border-radius:10px;background:#0d1526;border:1px solid #26354d;color:#f8fafc;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:24px;font-weight:700;text-align:center;">${d}</div>
      </td>`,
    )
    .join('');

  const magicSection = safeLink
    ? `<tr>
        <td align="center" style="padding:26px 0 8px;">
          <a href="${safeLink}" target="_blank" rel="noopener noreferrer"
             style="display:inline-block;padding:13px 28px;border-radius:10px;background:linear-gradient(135deg,#0ea5e9 0%,#38bdf8 100%);background-color:#38bdf8;color:#04101d;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:14px;font-weight:700;text-decoration:none;letter-spacing:-0.01em;">
            Sign in to GateLoom &rarr;
          </a>
        </td>
      </tr>
      <tr>
        <td align="center" style="padding:4px 0 22px;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:12px;color:#64748b;">
          One click signs you in instantly — or enter the 6-digit code below.
        </td>
      </tr>
      <tr>
        <td style="padding:0 0 22px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
            <tr>
              <td style="border-top:1px solid #1e293b;font-size:0;line-height:0;">&nbsp;</td>
              <td align="center" style="padding:0 12px;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:10px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:#475569;white-space:nowrap;">Verification Code</td>
              <td style="border-top:1px solid #1e293b;font-size:0;line-height:0;">&nbsp;</td>
            </tr>
          </table>
        </td>
      </tr>`
    : '';

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="color-scheme" content="dark" />
  <title>${safeCode} is your GateLoom sign-in code</title>
</head>
<body style="margin:0;padding:0;background-color:#05080f;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#05080f;padding:36px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:480px;background-color:#0a101d;border:1px solid #1c273b;border-radius:16px;overflow:hidden;">
          <!-- Top accent bar -->
          <tr>
            <td style="height:3px;background:linear-gradient(90deg,#10b981 0%,#38bdf8 55%,#6366f1 100%);font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- Main body -->
          <tr>
            <td style="padding:32px 32px 28px;">
              <!-- Brand row -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td align="left" valign="middle">
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        <td valign="middle" style="width:32px;height:32px;border-radius:9px;background:#0e1e36;border:1px solid #1e3a5f;text-align:center;font-family:ui-monospace,monospace;font-size:13px;font-weight:700;color:#38bdf8;">GL</td>
                        <td valign="middle" style="padding-left:10px;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:16px;font-weight:700;color:#f8fafc;letter-spacing:-0.02em;">GateLoom</td>
                      </tr>
                    </table>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display:inline-block;padding:4px 9px;border-radius:999px;background:#0f172a;border:1px solid #243248;font-family:ui-monospace,monospace;font-size:10px;color:#7dd3fc;">Expires ${expiresMinutes}m</span>
                  </td>
                </tr>
              </table>

              <!-- Headline -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="padding:26px 0 8px;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:22px;font-weight:700;line-height:1.2;letter-spacing:-0.02em;color:#f8fafc;">
                    Your sign-in link is ready
                  </td>
                </tr>
                <tr>
                  <td style="font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:13.5px;line-height:1.55;color:#94a3b8;">
                    Access requested for <span style="color:#e2e8f0;font-weight:500;">${safeEmail}</span>.
                    ${safeLink ? 'Tap the button below to jump straight into your workspace.' : 'Enter this 6-digit code in GateLoom to continue.'}
                  </td>
                </tr>

                ${magicSection}

                <!-- 6-digit OTP tiles -->
                <tr>
                  <td align="center" style="padding:${safeLink ? '0 0 8px' : '24px 0 8px'};">
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                      <tr>${digitCells}</tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td align="center" style="padding:6px 0 0;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:11.5px;color:#64748b;">
                    Single-use code &middot; Valid for ${expiresMinutes} minutes
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:16px 32px;background-color:#070b14;border-top:1px solid #162033;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:11px;line-height:1.5;color:#64748b;">
                    If you didn&rsquo;t request this email, you can safely ignore it. Your account remains completely secure.
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>

        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:480px;">
          <tr>
            <td align="center" style="padding:16px 0 0;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:11px;color:#475569;">
              GateLoom &middot; Cross-file CI/CD &amp; container security verification
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();

  const text = magicLinkUrl
    ? `Sign in to GateLoom\n\nOne-click sign in:\n${magicLinkUrl}\n\nOr enter your 6-digit code: ${code}\n\nExpires in ${expiresMinutes} minutes. If you didn't request this email, ignore it.`
    : `Your GateLoom sign-in code is: ${code}\n\nExpires in ${expiresMinutes} minutes. If you didn't request this email, ignore it.`;

  return {
    subject: `${code} is your GateLoom sign-in code`,
    html,
    text,
  };
}

/** Minimal dark HTML error page shown if a one-click email link is expired or already used. */
export function buildMagicLinkErrorHtml(message: string): string {
  const safe = escapeHtml(message);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>GateLoom Sign-in Link</title>
</head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#05080f;color:#f8fafc;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:24px;">
  <div style="max-width:400px;width:100%;padding:28px;border-radius:16px;background:#0a101d;border:1px solid #1c273b;text-align:center;">
    <h1 style="margin:0 0 8px;font-size:19px;">Link unavailable</h1>
    <p style="margin:0 0 20px;font-size:13.5px;color:#94a3b8;line-height:1.5;">${safe}</p>
    <a href="/?auth=login" style="display:inline-block;padding:10px 20px;border-radius:10px;background:#38bdf8;color:#04101d;font-size:13px;font-weight:700;text-decoration:none;">Request a new code</a>
  </div>
</body>
</html>`;
}

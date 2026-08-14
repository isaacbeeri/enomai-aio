import nodemailer from 'nodemailer';

export async function sendInvitationEmail(toEmail) {
  const inviteUrl = 'https://enomai.com/';
  const fromEmail = process.env.EMAIL_FROM || process.env.SMTP_USER || 'isaac.beeri@gmail.com';
  const smtpUser = process.env.SMTP_USER || 'isaac.beeri@gmail.com';
  const smtpPass = process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS;

  const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 40px 20px; color: #0f172a; }
    .container { max-width: 560px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; padding: 36px; box-shadow: 0 4px 12px rgba(0,0,0,0.03); }
    .logo { width: 42px; height: 42px; margin-bottom: 20px; }
    h1 { font-size: 22px; font-weight: 800; margin: 0 0 16px 0; color: #0f172a; }
    p { font-size: 15px; line-height: 1.6; color: #475569; margin: 0 0 20px 0; }
    .btn { display: inline-block; background-color: #7c3aed; color: #ffffff !important; font-weight: 700; font-size: 14px; text-decoration: none; padding: 12px 28px; border-radius: 12px; margin: 8px 0 24px 0; }
    .footer { border-top: 1px solid #f1f5f9; margin-top: 28px; padding-top: 20px; font-size: 12px; color: #94a3b8; }
  </style>
</head>
<body>
  <div class="container">
    <img src="https://enomai.com/logo.png" alt="Enomai Logo" class="logo" />
    <h1>You're invited to join Enomai AIO! 👋</h1>
    <p>Hi there,</p>
    <p>You have been invited to access the <strong>Enomai AIO</strong> Generative Engine Optimization platform. Your account is pre-provisioned and ready with complimentary tokens to audit and boost your brand visibility across ChatGPT, Gemini, and Perplexity.</p>
    <p>Click below to claim your account and get started:</p>
    <a href="${inviteUrl}" class="btn" target="_blank">Accept Invitation & Get Started &rarr;</a>
    <p>If you have any questions, feel free to reply directly to this email or reach out to Isaac at <a href="mailto:isaac.beeri@gmail.com">isaac.beeri@gmail.com</a>.</p>
    <div class="footer">
      &copy; 2026 Enomai AIO. All rights reserved.
    </div>
  </div>
</body>
</html>
  `;

  const textContent = `You're invited to join Enomai AIO!\n\nHi there,\nYou have been invited to access the Enomai AIO platform. Click the link below to claim your account and get started:\n${inviteUrl}\n\nEnomai AIO Team`;

  // 1. Gmail / Custom SMTP Dispatch
  if (smtpPass) {
    try {
      console.log(`[EMAIL] Dispatching SMTP invitation from ${fromEmail} to ${toEmail}...`);
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port: parseInt(process.env.SMTP_PORT || '465'),
        secure: true,
        auth: {
          user: smtpUser,
          pass: smtpPass
        }
      });

      const info = await transporter.sendMail({
        from: `Isaac Beeri (Enomai AIO) <${fromEmail}>`,
        to: toEmail,
        subject: "You're invited to join Enomai AIO 👋",
        text: textContent,
        html: htmlContent
      });

      console.log('[EMAIL SUCCESS] Gmail SMTP sent messageId:', info.messageId);
      return { success: true, provider: 'smtp', messageId: info.messageId };
    } catch (err) {
      console.error('[EMAIL ERROR] SMTP dispatch failed:', err.message);
    }
  }

  // 2. Resend API Dispatch (if RESEND_API_KEY present)
  if (process.env.RESEND_API_KEY) {
    try {
      console.log(`[EMAIL] Dispatching Resend email to ${toEmail}...`);
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM || 'Isaac Beeri <isaac.beeri@gmail.com>',
          to: [toEmail],
          subject: "You're invited to join Enomai AIO 👋",
          html: htmlContent,
          text: textContent
        })
      });
      const data = await response.json();
      console.log('[EMAIL] Resend response:', data);
      return { success: true, provider: 'resend', data };
    } catch (err) {
      console.error('[EMAIL ERROR] Resend dispatch failed:', err.message);
    }
  }

  // 3. Brevo API Dispatch (if BREVO_API_KEY present)
  if (process.env.BREVO_API_KEY) {
    try {
      console.log(`[EMAIL] Dispatching Brevo email to ${toEmail}...`);
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': process.env.BREVO_API_KEY,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          sender: { name: 'Isaac Beeri (Enomai AIO)', email: fromEmail },
          to: [{ email: toEmail }],
          subject: "You're invited to join Enomai AIO 👋",
          htmlContent: htmlContent
        })
      });
      const data = await response.json();
      console.log('[EMAIL] Brevo response:', data);
      return { success: true, provider: 'brevo', data };
    } catch (err) {
      console.error('[EMAIL ERROR] Brevo dispatch failed:', err.message);
    }
  }

  // 4. Fallback: Log email details cleanly in server output
  console.log(`\n==================================================`);
  console.log(`[CASUAL INVITATION EMAIL GENERATED]`);
  console.log(`From: Isaac Beeri <${fromEmail}>`);
  console.log(`To: ${toEmail}`);
  console.log(`Subject: You're invited to join Enomai AIO 👋`);
  console.log(`Link: ${inviteUrl}`);
  console.log(`==================================================\n`);

  return { success: true, provider: 'logged', message: 'Email note generated and logged.' };
}
export async function sendPasswordResetEmail(toEmail, resetCode, resetLink) {
  const fromEmail = process.env.EMAIL_FROM || process.env.SMTP_USER || 'isaac.beeri@gmail.com';
  const smtpUser = process.env.SMTP_USER || 'isaac.beeri@gmail.com';
  const smtpPass = process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS;

  const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #090d16; margin: 0; padding: 40px 20px; color: #f8fafc; }
    .container { max-width: 560px; margin: 0 auto; background: #0f172a; border-radius: 16px; border: 1px solid rgba(255,255,255,0.15); padding: 36px; box-shadow: 0 4px 12px rgba(0,0,0,0.3); }
    .logo { width: 42px; height: 42px; margin-bottom: 20px; }
    h1 { font-size: 22px; font-weight: 800; margin: 0 0 16px 0; color: #ffffff; }
    p { font-size: 15px; line-height: 1.6; color: #cbd5e1; margin: 0 0 20px 0; }
    .code-box { background: #1e293b; padding: 14px 20px; border-radius: 12px; font-size: 24px; font-weight: 900; letter-spacing: 4px; color: #a5b4fc; text-align: center; margin: 16px 0; border: 1px solid #6366f1; }
    .btn { display: inline-block; background-color: #6366f1; color: #ffffff !important; font-weight: 700; font-size: 14px; text-decoration: none; padding: 12px 28px; border-radius: 12px; margin: 12px 0 24px 0; }
    .footer { border-top: 1px solid #1e293b; margin-top: 28px; padding-top: 20px; font-size: 12px; color: #64748b; }
  </style>
</head>
<body>
  <div class="container">
    <img src="https://enomai.com/logo.png" alt="Enomai Logo" class="logo" />
    <h1>Enomai AIO Password Reset ðŸ”‘</h1>
    <p>Hi there,</p>
    <p>You requested a password reset for your <strong>Enomai AIO</strong> account (<strong>${toEmail}</strong>).</p>
    <p>Your security reset code is:</p>
    <div class="code-box">${resetCode}</div>
    <p>Click the button below to set a new password immediately:</p>
    <a href="${resetLink}" class="btn" target="_blank">Reset Password &rarr;</a>
    <p style="font-size: 13px; color: #94a3b8;">If you did not request a password reset, you can safely ignore this email.</p>
    <div class="footer">
      &copy; 2026 Enomai AIO. All rights reserved.
    </div>
  </div>
</body>
</html>
  `;

  const textContent = `Enomai AIO Password Reset\n\nYour reset code is: ${resetCode}\n\nReset link: ${resetLink}\n\nEnomai AIO Team`;

  if (smtpPass) {
    try {
      console.log(`[EMAIL] Dispatching password reset email from ${fromEmail} to ${toEmail}...`);
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port: parseInt(process.env.SMTP_PORT || '465'),
        secure: true,
        auth: { user: smtpUser, pass: smtpPass }
      });

      const info = await transporter.sendMail({
        from: `Isaac Beeri (Enomai AIO) <${fromEmail}>`,
        to: toEmail,
        subject: "Enomai AIO - Password Reset Instructions ðŸ”‘",
        text: textContent,
        html: htmlContent
      });

      console.log('[EMAIL SUCCESS] Password reset email sent messageId:', info.messageId);
      return { success: true, provider: 'smtp', messageId: info.messageId };
    } catch (err) {
      console.error('[EMAIL ERROR] Password reset SMTP dispatch failed:', err.message);
    }
  }

  console.log(`\n==================================================`);
  console.log(`[PASSWORD RESET EMAIL GENERATED]`);
  console.log(`To: ${toEmail}`);
  console.log(`Code: ${resetCode}`);
  console.log(`Link: ${resetLink}`);
  console.log(`==================================================\n`);

  return { success: true, provider: 'logged', message: 'Password reset code logged.' };
}

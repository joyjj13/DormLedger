// ============================================================
// mailer.js - sends emails (EMAIL integration, via Nodemailer + Gmail)
// A failed email NEVER breaks the main action: we only log the error.
// ============================================================
const nodemailer = require('nodemailer');

let transporter = null;
function getTransporter() {
  if (!process.env.EMAIL_USER || !process.env.EMAIL_APP_PASSWORD) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_APP_PASSWORD },
    });
  }
  return transporter;
}

// escape text so user input cannot inject HTML into the email
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// one simple design for all emails
function emailTemplate(title, lines) {
  const body = lines.map((l) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.5;color:#3b2f26">${l}</p>`).join('');
  return `<div style="font-family:Georgia,serif;background:#f6efe6;padding:24px">
    <div style="max-width:520px;margin:auto;background:#fff;border-radius:10px;border:1px solid #e0cfbd;overflow:hidden">
      <div style="background:#7a604a;color:#fff;padding:14px 20px;font-size:18px;font-weight:bold">DormLedger</div>
      <div style="padding:20px"><h2 style="margin:0 0 14px;color:#7a604a;font-size:20px">${esc(title)}</h2>${body}</div>
      <div style="padding:12px 20px;font-size:12px;color:#8a7767;background:#faf5ee">This is an automated message from DormLedger.</div>
    </div></div>`;
}

// sendEmail(to, subject, title, lines) -> true if sent, false if not (never throws)
async function sendEmail(to, subject, title, lines) {
  const t = getTransporter();
  if (!t) { console.log('[email] skipped (EMAIL_USER / EMAIL_APP_PASSWORD not set in .env)'); return false; }
  if (!to) return false;
  try {
    await t.sendMail({ from: `"DormLedger" <${process.env.EMAIL_USER}>`, to, subject, html: emailTemplate(title, lines) });
    console.log('[email] sent to', to, '-', subject);
    return true;
  } catch (err) {
    console.error('[email] FAILED to', to, '-', err.message);
    return false;
  }
}

module.exports = { sendEmail, esc };
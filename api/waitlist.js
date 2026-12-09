/* LUUM waitlist endpoint (Vercel serverless function).
   POST { email, website(honeypot) } -> notifies the team via Resend, optionally confirms to the subscriber.
   Env: RESEND_API_KEY (required) | RESEND_FROM | NOTIFY_TO | SEND_CONFIRMATION | ALLOWED_ORIGINS */
const crypto = require('crypto');

const DEFAULT_ORIGINS = ['https://luumstudio.co.uk', 'https://www.luumstudio.co.uk', 'https://wearluum.com', 'https://www.wearluum.com'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function allowedOrigins() {
  const extra = (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  return DEFAULT_ORIGINS.concat(extra);
}

function cors(req, res) {
  const origin = req.headers.origin;
  if (origin && allowedOrigins().includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
}

async function resend(path, body, idemKey) {
  const headers = { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' };
  if (idemKey) headers['Idempotency-Key'] = idemKey;
  const r = await fetch('https://api.resend.com' + path, { method: 'POST', headers, body: JSON.stringify(body) });
  if (!r.ok) {
    const text = await r.text().catch(() => '');
    const err = new Error('Resend ' + path + ' ' + r.status + ' ' + text.slice(0, 300));
    err.status = r.status;
    throw err;
  }
  return r.json().catch(() => ({}));
}

module.exports = async function handler(req, res) {
  cors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'method_not_allowed' });

  /* Body arrives parsed (urlencoded or JSON) on Vercel; tolerate a raw string too. */
  let body = req.body || {};
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch (e) { body = Object.fromEntries(new URLSearchParams(body)); }
  }

  /* Honeypot: bots fill the hidden field. Pretend success, send nothing. */
  if (body.website) return res.status(200).json({ ok: true });

  const email = String(body.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) return res.status(400).json({ ok: false, error: 'invalid_email' });

  if (!process.env.RESEND_API_KEY) {
    console.error('RESEND_API_KEY missing');
    return res.status(500).json({ ok: false, error: 'not_configured' });
  }

  const FROM = process.env.RESEND_FROM || 'LUUM <waitlist@luumstudio.co.uk>';
  const NOTIFY_TO = process.env.NOTIFY_TO || 'hello@wearluum.com';
  const confirm = process.env.SEND_CONFIRMATION !== 'false';
  const day = new Date().toISOString().slice(0, 10);
  const key = crypto.createHash('sha256').update(email).digest('hex').slice(0, 24);
  const when = new Date().toUTCString();

  try {
    /* 1. Notification to the team (this is the one that must succeed). */
    await resend('/emails', {
      from: FROM,
      to: [NOTIFY_TO],
      reply_to: email,
      subject: 'New LUUM waitlist signup',
      text: 'New waitlist signup\n\nEmail: ' + email + '\nTime: ' + when + '\nSource: luumstudio.co.uk\n',
      html: '<p style="font:14px/1.6 Helvetica,Arial,sans-serif;color:#333"><b>New waitlist signup</b><br>Email: ' + esc(email) + '<br>Time: ' + esc(when) + '<br>Source: luumstudio.co.uk</p>'
    }, 'luum-notify-' + key + '-' + day);
  } catch (e) {
    console.error(e.message);
    return res.status(502).json({ ok: false, error: 'send_failed' });
  }

  /* 2. Best-effort extras: never fail the signup because of these. */
  const extras = [];
  extras.push(resend('/contacts', { email, unsubscribed: false }).catch((e) => console.error('contact:', e.message)));
  if (confirm) {
    extras.push(resend('/emails', {
      from: FROM,
      to: [email],
      reply_to: NOTIFY_TO,
      subject: 'You’re on the LUUM list',
      text: 'You’re on the list.\n\nThank you for joining the LUUM waitlist. We’ll be in touch before the doors open.\n\nLUUM\n',
      html: '<div style="background:#F0E5DC;padding:48px 24px;font-family:Montserrat,Helvetica,Arial,sans-serif;color:#6b5e52;text-align:center">' +
        '<div style="font-weight:300;font-size:28px;letter-spacing:.4em;color:#A49485;margin-bottom:28px">LUUM</div>' +
        '<p style="font-size:16px;margin:0 0 8px;color:#4a4038">You’re on the list.</p>' +
        '<p style="font-size:14px;margin:0">We’ll be in touch before the doors open.</p></div>'
    }, 'luum-confirm-' + key + '-' + day).catch((e) => console.error('confirm:', e.message)));
  }
  await Promise.all(extras);

  return res.status(200).json({ ok: true });
};

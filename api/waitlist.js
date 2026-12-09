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

const sha = (s, n) => crypto.createHash('sha256').update(s).digest('hex').slice(0, n);

/* Idempotency key = prefix + email hash + day + hash of the exact request body, so the same key is
   never reused with a different body (Resend answers 409 invalid_idempotent_request in that case). */
function idemKey(prefix, emailKey, day, body) {
  return prefix + '-' + emailKey + '-' + day + '-' + sha(JSON.stringify(body), 16);
}

/* Returns { id, duplicate }. Throws on real failures. */
async function resend(path, body, key) {
  const headers = { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' };
  if (key) headers['Idempotency-Key'] = key;
  const r = await fetch('https://api.resend.com' + path, { method: 'POST', headers, body: JSON.stringify(body) });
  const text = await r.text().catch(() => '');
  if (!r.ok) {
    const err = new Error('Resend ' + path + ' ' + r.status + ' ' + text.slice(0, 300));
    err.status = r.status;
    err.body = text;
    throw err;
  }
  let data = {};
  try { data = JSON.parse(text); } catch (e) {}
  return data;
}

/* Resend 409 on /emails: same idempotency key already used (identical body = already sent, or body changed). */
function isDuplicate(e) {
  return e && e.status === 409;
}

/* Subscriber confirmation email: email-safe HTML (tables + inline styles, 600px) and plain text. */
const CONFIRM_SUBJECT = 'You’re on the list ✨';
const CONFIRM_TEXT = [
  'L U U M',
  '',
  'You’re on the list ✨',
  '',
  'We’ve been obsessing over every stitch, every seam, every colour, so you can walk into class feeling like the main character. And you’ll be the first to see it.',
  '',
  'Here’s what being on the list gets you:',
  '',
  '✨ First access before anyone else',
  '✨ Sneak peeks of the drop (the Studio Legging… you’re not ready)',
  '✨ 10% off your first order, just for being early',
  '',
  'Your code: LUUMLIST10',
  '',
  'Your code is ready for launch day 🤍',
  '',
  'See you on the mat,',
  'LUUM',
  '',
  '---',
  'LUUM',
  'Meydan Grandstand, Dubai',
  'United Arab Emirates',
  '',
  'You received this email because you signed up on our website.',
  'Unsubscribe: mailto:hello@wearluum.com?subject=Unsubscribe',
  ''
].join('\n');

const F = "Montserrat,'Montserrat',Helvetica,Arial,sans-serif";
const P = 'margin:0 0 22px;font-family:' + F + ';font-size:16px;line-height:1.6;color:#c9bfb2;text-align:center;';

const CONFIRM_HTML = '<!doctype html>' +
'<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
'<meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark">' +
'<title>You’re on the list ✨</title>' +
'<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@200;300;400;700&display=swap" rel="stylesheet">' +
'</head>' +
'<body style="margin:0;padding:0;background-color:#3a3026;">' +
'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#3a3026" style="background-color:#3a3026;">' +
'<tr><td align="center" style="padding:36px 12px;">' +
'<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->' +
'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">' +

/* card body */
'<tr><td bgcolor="#202124" style="background-color:#202124;border-radius:16px 16px 0 0;padding:64px 24px 48px;">' +
'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' +
'<tr><td align="center" style="padding:0 0 52px 0.5em;font-family:' + F + ';font-weight:200;font-size:30px;letter-spacing:0.5em;color:#d9c7a8;text-align:center;">LUUM</td></tr>' +
'<tr><td align="center" style="padding:0 0 26px;font-family:' + F + ';font-weight:300;font-size:24px;line-height:1.4;color:#d9c7a8;text-align:center;">You’re on the list ✨</td></tr>' +
'<tr><td align="center">' +
'<p style="' + P + '">We’ve been obsessing over every stitch, every seam, every colour, so you can walk into class feeling like the main character. And you’ll be the first to see it.</p>' +
'<p style="' + P + '">Here’s what being on the list gets you:</p>' +
'<p style="' + P + '">✨ First access before anyone else<br>✨ Sneak peeks of the drop (the Studio Legging… you’re not ready)<br>✨ 10% off your first order, just for being early</p>' +
'<p style="' + P + '">Your code: LUUMLIST10</p>' +
'<p style="' + P + '">Your code is ready for launch day 🤍</p>' +
'<p style="' + P + 'margin-bottom:0;">See you on the mat,<br>LUUM</p>' +
'</td></tr></table>' +
'</td></tr>' +

/* footer band */
'<tr><td bgcolor="#76685a" style="background-color:#76685a;border-radius:0 0 16px 16px;padding:30px 36px;">' +
'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>' +
'<td width="50%" valign="top" align="left" style="font-family:' + F + ';text-align:left;">' +
'<div style="font-family:' + F + ';font-weight:700;font-size:18px;letter-spacing:0.08em;color:#241d16;padding-bottom:10px;">LUUM</div>' +
'<div style="font-family:' + F + ';font-weight:300;font-size:13px;line-height:1.6;color:#ffffff;">Meydan Grandstand, Dubai<br>United Arab Emirates</div>' +
'</td>' +
'<td width="50%" valign="top" align="right" style="font-family:' + F + ';text-align:right;">' +
'<div style="font-family:' + F + ';font-weight:400;font-size:13px;line-height:1.6;color:#2a221b;">You received this email because you signed up on our website.</div>' +
'<div style="font-family:' + F + ';font-weight:400;font-size:13px;line-height:1.6;padding-top:6px;"><a href="mailto:hello@wearluum.com?subject=Unsubscribe" style="color:#2a221b;text-decoration:underline;">Unsubscribe</a></div>' +
'</td>' +
'</tr></table>' +
'</td></tr>' +

'</table>' +
'<!--[if mso]></td></tr></table><![endif]-->' +
'</td></tr></table>' +
'</body></html>';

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

  /* 1. Notification to the team. A duplicate (409) means it was already sent: not a failure. */
  const notifyBody = {
    from: FROM,
    to: [NOTIFY_TO],
    reply_to: email,
    subject: 'New LUUM waitlist signup',
    text: 'New waitlist signup\n\nEmail: ' + email + '\nTime: ' + when + '\nSource: luumstudio.co.uk\n',
    html: '<p style="font:14px/1.6 Helvetica,Arial,sans-serif;color:#333"><b>New waitlist signup</b><br>Email: ' + esc(email) + '<br>Time: ' + esc(when) + '<br>Source: luumstudio.co.uk</p>'
  };
  try {
    const n = await resend('/emails', notifyBody, idemKey('luum-notify', key, day, notifyBody));
    console.log('notify: sent id=' + (n && n.id));
  } catch (e) {
    if (isDuplicate(e)) {
      console.log('notify: duplicate (409), treated as already sent');
    } else {
      console.error('notify: ' + e.message);
      /* Never show an error to the visitor for a repeat; only a genuine first-send failure reports 502. */
      return res.status(502).json({ ok: false, error: 'send_failed' });
    }
  }

  /* 2. Best-effort extras: never fail the signup because of these. */
  const extras = [];
  extras.push(resend('/contacts', { email, unsubscribed: false })
    .then((c) => console.log('contact: ok' + (c && c.id ? ' id=' + c.id : '')))
    .catch((e) => {
      if (e.status === 401 && /restricted/i.test(e.body || '')) return; /* sending-only key: skip quietly */
      if (e.status === 409 || e.status === 422) return; /* already a contact */
      console.error('contact:', e.message);
    }));
  if (confirm) {
    const confirmBody = {
      from: FROM,
      to: [email],
      reply_to: NOTIFY_TO,
      subject: CONFIRM_SUBJECT,
      text: CONFIRM_TEXT,
      html: CONFIRM_HTML
    };
    extras.push(resend('/emails', confirmBody, idemKey('luum-confirm', key, day, confirmBody))
      .then((c) => console.log('confirm: sent id=' + (c && c.id)))
      .catch((e) => {
        if (isDuplicate(e)) { console.log('confirm: duplicate (409), treated as already sent'); return; }
        console.error('confirm:', e.message);
      }));
  }
  await Promise.all(extras);

  return res.status(200).json({ ok: true });
};

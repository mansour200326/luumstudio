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

/* Subscriber confirmation email (v2, written to read like a personal note so Gmail is less likely to file it under Promotions):
   plain subject, left-aligned text-led body, code in a sentence, no images, one link (unsubscribe mailto). Same dark LUUM look. */
const CONFIRM_SUBJECT = 'You’re on the LUUM list';

const CONFIRM_PARAS = [
  'Hi,',
  'Thanks for joining the LUUM waitlist. We’ve been working on every stitch, every seam and every colour, and you’ll be one of the first to see it.',
  'When we launch, you can use the code LUUMLIST10 on your first order.',
  'If you have any questions before then, just reply to this email.',
  'See you on the mat,\nLUUM'
];

const CONFIRM_TEXT = CONFIRM_PARAS.join('\n\n') + '\n\n' +
  '--\nLUUM\nMeydan Grandstand, Dubai\nUnited Arab Emirates\n' +
  'You received this email because you signed up on our website. To unsubscribe, reply with "Unsubscribe" or email hello@wearluum.com (subject: Unsubscribe).\n';

const F = "Montserrat,'Montserrat',Helvetica,Arial,sans-serif";
const P = 'margin:0 0 20px;font-family:' + F + ';font-weight:300;font-size:16px;line-height:1.7;color:#cfc5b8;text-align:left;';
const escHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const parasHtml = CONFIRM_PARAS.map((p, i) =>
  '<p style="' + P + (i === CONFIRM_PARAS.length - 1 ? 'margin-bottom:0;' : '') + '">' + escHtml(p).replace('\n', '<br>') + '</p>'
).join('');

const CONFIRM_HTML = '<!doctype html>' +
'<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
'<meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark">' +
'<title>You’re on the LUUM list</title></head>' +
'<body style="margin:0;padding:0;background-color:#3a3026;">' +
'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#3a3026" style="background-color:#3a3026;"><tr>' +
'<td align="center" style="padding:36px 12px;">' +
'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">' +

'<tr><td bgcolor="#202124" style="background-color:#202124;border-radius:16px 16px 0 0;padding:52px 44px 44px;">' +
'<div style="padding:0 0 40px 0.45em;font-family:' + F + ';font-weight:200;font-size:28px;letter-spacing:0.45em;color:#d9c7a8;text-align:center;">LUUM</div>' +
parasHtml +
'</td></tr>' +

'<tr><td bgcolor="#76685a" style="background-color:#76685a;border-radius:0 0 16px 16px;padding:26px 44px;">' +
'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>' +
'<td width="50%" valign="top" align="left" style="font-family:' + F + ';text-align:left;">' +
'<div style="font-weight:700;font-size:16px;letter-spacing:0.08em;color:#241d16;padding-bottom:8px;">LUUM</div>' +
'<div style="font-weight:300;font-size:13px;line-height:1.6;color:#ffffff;">Meydan Grandstand, Dubai<br>United Arab Emirates</div>' +
'</td>' +
'<td width="50%" valign="top" align="right" style="font-family:' + F + ';font-size:13px;line-height:1.6;color:#2a221b;text-align:right;">' +
'You received this email because you signed up on our website.<br>' +
'<a href="mailto:hello@wearluum.com?subject=Unsubscribe" style="color:#2a221b;text-decoration:underline;">Unsubscribe</a>' +
'</td>' +
'</tr></table>' +
'</td></tr>' +

'</table></td></tr></table>' +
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

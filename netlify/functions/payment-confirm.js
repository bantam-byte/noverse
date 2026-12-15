import crypto from 'node:crypto';

const DEFAULT_SHEET_ID = '1v1NL5teujhx25kKeMEOKDx8nxzalbFrBxSI-U0_YLi0';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SHEETS_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
const SCOPES = 'https://www.googleapis.com/auth/spreadsheets';

const HEADERS = [
  'Timestamp',
  'Reference',
  'Transaction ID',
  'Name',
  'Email',
  'Phone',
  'Event ID',
  'Event',
  'Sessions',
  'Amount (INR)',
  'Screenshot File',
  'Status',
  'WhatsApp'
];

function json(statusCode, body) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': process.env.SITE_ORIGIN || '*',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS'
    },
    body: JSON.stringify(body)
  };
}

function clean(v) {
  return String(v == null ? '' : v).trim();
}

function normalizeUpiRef(v) {
  return clean(v).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function normalisePrivateKey(key) {
  return String(key || '').replace(/\\n/g, '\n');
}

function base64url(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

async function getAccessToken() {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const key = normalisePrivateKey(process.env.GOOGLE_PRIVATE_KEY);
  if (!email || !key) {
    const err = new Error('Missing Google service account credentials.');
    err.statusCode = 500;
    throw err;
  }
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'RS256', typ: 'JWT' };
  const claim = { iss: email, scope: SCOPES, aud: TOKEN_URL, iat: now, exp: now + 3600 };
  const unsigned = base64url(JSON.stringify(header)) + '.' + base64url(JSON.stringify(claim));
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  const signature = base64url(signer.sign(key));
  const jwt = unsigned + '.' + signature;

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    const err = new Error(data.error_description || data.error || 'Could not authenticate with Google Sheets.');
    err.statusCode = 500;
    throw err;
  }
  return data.access_token;
}

async function sheetsFetch(token, url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
  if (!res.ok) {
    const msg = (data && data.error && data.error.message) || `Google Sheets request failed (${res.status}).`;
    const err = new Error(msg);
    err.statusCode = 502;
    err.detail = data;
    throw err;
  }
  return data;
}

function sheetId() {
  return process.env.GOOGLE_SHEET_ID || DEFAULT_SHEET_ID;
}

function paymentsTab() {
  return process.env.GOOGLE_PAYMENTS_SHEET_NAME || 'Payments';
}

async function ensurePaymentsSheet(token) {
  const id = encodeURIComponent(sheetId());
  const meta = await sheetsFetch(token, `${SHEETS_BASE}/${id}?fields=sheets.properties.title`);
  const titles = (meta.sheets || []).map((s) => s.properties && s.properties.title).filter(Boolean);
  const wanted = paymentsTab();
  if (!titles.includes(wanted)) {
    await sheetsFetch(token, `${SHEETS_BASE}/${id}:batchUpdate`, {
      method: 'POST',
      body: JSON.stringify({ requests: [{ addSheet: { properties: { title: wanted } } }] })
    });
  }
  const range = encodeURIComponent(`${wanted}!A1:M1`);
  const head = await sheetsFetch(token, `${SHEETS_BASE}/${id}/values/${range}`);
  const row = (head.values && head.values[0]) || [];
  const missing = HEADERS.some((h, i) => clean(row[i]) !== h);
  if (missing) {
    await sheetsFetch(token, `${SHEETS_BASE}/${id}/values/${range}?valueInputOption=RAW`, {
      method: 'PUT',
      body: JSON.stringify({ values: [HEADERS] })
    });
  }
  return wanted;
}

async function findDuplicateTransaction(token, tabName, txId) {
  const id = encodeURIComponent(sheetId());
  const range = encodeURIComponent(`${tabName}!A2:M`);
  const data = await sheetsFetch(token, `${SHEETS_BASE}/${id}/values/${range}`).catch(() => ({ values: [] }));
  const rows = data.values || [];
  const needle = normalizeUpiRef(txId);
  for (const row of rows) {
    const existing = normalizeUpiRef(row[2] || '');
    const status = clean(row[11]).toLowerCase();
    if (existing && existing === needle && status !== 'rejected') {
      return { reference: clean(row[1]), transactionId: clean(row[2]), status: clean(row[11]) || 'Recorded' };
    }
  }
  return null;
}

async function appendPaymentRow(token, tabName, values) {
  const id = encodeURIComponent(sheetId());
  const range = encodeURIComponent(`${tabName}!A:M`);
  await sheetsFetch(token, `${SHEETS_BASE}/${id}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`, {
    method: 'POST',
    body: JSON.stringify({ values: [values] })
  });
}

function buildMessage(payload) {
  const name = clean(payload.name) || 'there';
  const ref = clean(payload.reference) || '-';
  const event = clean(payload.eventTitle) || 'NOVERSE workshop';
  const sessions = clean(payload.sessions) || '-';
  const amount = clean(payload.amount);
  const tx = clean(payload.transactionId) || '-';
  return `Hi ${name}, your NOVERSE payment confirmation was received.\nRef: ${ref}\nEvent: ${event}\nSession(s): ${sessions}\nAmount: Rs ${amount}\nUTR/Txn ID: ${tx}\nWe will verify and confirm your entry pass shortly. - NOVERSE`;
}

async function sendWhatsApp(phone, message) {
  const provider = clean(process.env.WHATSAPP_PROVIDER).toLowerCase();
  // WHATSAPP_TO=admin sends to WHATSAPP_ADMIN_NUMBER (reliable for CallMeBot). WHATSAPP_TO=user sends to registering number.
  const toMode = clean(process.env.WHATSAPP_TO || 'user').toLowerCase();
  const admin = clean(process.env.WHATSAPP_ADMIN_NUMBER || process.env.WHATSAPP_NUMBER || '918951191450').replace(/\D/g, '');
  const user = clean(phone).replace(/\D/g, '');
  const to = toMode === 'admin' ? admin : user;
  if (!provider) return { sent: false, provider: 'none', reason: 'WHATSAPP_PROVIDER not configured' };

  if (provider === 'callmebot') {
    const apiKey = clean(process.env.CALLMEBOT_APIKEY);
    if (!apiKey) return { sent: false, provider, reason: 'CALLMEBOT_APIKEY not configured' };
    // CallMeBot free API: the target number must have opted in and the apikey belongs to that number.
    // Use WHATSAPP_TO=admin + WHATSAPP_ADMIN_NUMBER=<opted-in number> for reliable delivery.
    const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(to)}&text=${encodeURIComponent(message)}&apikey=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, { method: 'GET' });
    const text = await res.text().catch(() => '');
    if (!res.ok) return { sent: false, provider, reason: text.slice(0, 200) || `HTTP ${res.status}` };
    return { sent: true, provider, to: toMode };
  }

  if (provider === 'webhook') {
    const url = clean(process.env.WHATSAPP_WEBHOOK_URL);
    if (!url) return { sent: false, provider, reason: 'WHATSAPP_WEBHOOK_URL not configured' };
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(process.env.WHATSAPP_WEBHOOK_TOKEN ? { Authorization: `Bearer ${process.env.WHATSAPP_WEBHOOK_TOKEN}` } : {})
      },
      body: JSON.stringify({ to, phone: to, userPhone: user, adminPhone: admin, message, text: message })
    });
    const text = await res.text().catch(() => '');
    if (!res.ok) return { sent: false, provider, reason: text.slice(0, 200) || `HTTP ${res.status}` };
    return { sent: true, provider, to: toMode };
  }

  return { sent: false, provider, reason: 'Unsupported WHATSAPP_PROVIDER' };
}

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return json(200, { ok: true });
  if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Method not allowed.' });

  let payload;
  try {
    payload = JSON.parse(event.body || '{}');
  } catch {
    return json(400, { ok: false, error: 'Invalid JSON body.' });
  }

  const reference = clean(payload.reference);
  const transactionId = clean(payload.transactionId);
  const name = clean(payload.name);
  const email = clean(payload.email);
  const phone = clean(payload.phone).replace(/\D/g, '');
  const eventId = clean(payload.eventId);
  const eventTitle = clean(payload.eventTitle);
  const sessions = clean(payload.sessions);
  const amount = clean(payload.amount);
  const screenshotName = clean(payload.screenshotName);

  if (!reference) return json(400, { ok: false, error: 'Missing booking reference.' });
  if (!transactionId || normalizeUpiRef(transactionId).length < 6) {
    return json(400, { ok: false, error: 'Enter a valid UPI transaction / UTR ID.' });
  }
  if (!phone || phone.length < 10) return json(400, { ok: false, error: 'Missing phone number.' });
  if (!screenshotName) return json(400, { ok: false, error: 'Payment screenshot is required.' });

  try {
    const token = await getAccessToken();
    const tabName = await ensurePaymentsSheet(token);

    const dup = await findDuplicateTransaction(token, tabName, transactionId);
    if (dup) {
      return json(409, {
        ok: false,
        duplicate: true,
        error: `This transaction ID has already been used (ref ${dup.reference}). If this is a mistake, contact NOVERSE on WhatsApp.`
      });
    }

    const wa = await sendWhatsApp(phone, buildMessage({ name, reference, eventTitle, sessions, amount, transactionId }));

    const row = [
      new Date().toISOString(),
      reference,
      transactionId,
      name,
      email,
      phone,
      eventId,
      eventTitle,
      sessions,
      amount,
      screenshotName,
      'Payment submitted',
      wa.sent ? `Sent (${wa.provider})` : `Not sent: ${wa.reason || 'unknown'}`
    ];
    await appendPaymentRow(token, tabName, row);

    return json(200, {
      ok: true,
      reference,
      transactionId,
      whatsapp: wa
    });
  } catch (err) {
    console.error('payment-confirm error:', err && err.message);
    return json(err.statusCode || 500, {
      ok: false,
      error: err.message || 'Could not confirm payment right now. Please try again or contact NOVERSE on WhatsApp.'
    });
  }
};

/* ─────────────────────────────────────────────────────────────
   NOVERSE payment confirmation endpoint — Netlify Function

   POST /api/payment-confirm → guard duplicate UTRs and record payment
                               confirmation in Netlify Database (or Google
                               Sheets / Netlify Blobs), plus optional WhatsApp.
   ───────────────────────────────────────────────────────────── */

import { getDatabase } from '@netlify/database';
import { getStore } from '@netlify/blobs';
import {
  cleanText,
  corsHeaders,
  getEnv,
  getGoogleAccessToken,
  hasGoogleConfig,
  hasNetlifyDatabase,
  jsonResponse,
  sheetsRequest
} from '../lib/sheets.js';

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

const METHODS = 'POST, OPTIONS';
const BLOB_STORE_NAME = 'noverse-payments';

function normalizeUpiRef(v) {
  return cleanText(v).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function paymentsTab() {
  return getEnv('GOOGLE_PAYMENTS_SHEET_NAME').trim() || 'Payments';
}

async function ensurePaymentsSheet(token) {
  const meta = await sheetsRequest('?fields=sheets.properties.title', token);
  const titles = (meta.sheets || []).map((s) => s.properties && s.properties.title).filter(Boolean);
  const wanted = paymentsTab();
  if (!titles.includes(wanted)) {
    await sheetsRequest(':batchUpdate', token, {
      method: 'POST',
      body: JSON.stringify({ requests: [{ addSheet: { properties: { title: wanted } } }] })
    });
  }
  const range = encodeURIComponent(`${wanted}!A1:M1`);
  const head = await sheetsRequest(`/values/${range}`, token);
  const row = (head.values && head.values[0]) || [];
  const missing = HEADERS.some((h, i) => cleanText(row[i]) !== h);
  if (missing) {
    await sheetsRequest(`/values/${range}?valueInputOption=RAW`, token, {
      method: 'PUT',
      body: JSON.stringify({ values: [HEADERS] })
    });
  }
  return wanted;
}

async function findDuplicateSheetTransaction(token, tabName, txId) {
  const range = encodeURIComponent(`${tabName}!A2:M`);
  const data = await sheetsRequest(`/values/${range}`, token).catch(() => ({ values: [] }));
  const rows = data.values || [];
  const needle = normalizeUpiRef(txId);
  for (const row of rows) {
    const existing = normalizeUpiRef(row[2] || '');
    const status = cleanText(row[11]).toLowerCase();
    if (existing && existing === needle && status !== 'rejected') {
      return { reference: cleanText(row[1]), transactionId: cleanText(row[2]), status: cleanText(row[11]) || 'Recorded' };
    }
  }
  return null;
}

function buildMessage(payload) {
  const name = cleanText(payload.name) || 'there';
  const ref = cleanText(payload.reference) || '-';
  const event = cleanText(payload.eventTitle) || 'NOVERSE workshop';
  const sessions = cleanText(payload.sessions) || '-';
  const amount = cleanText(payload.amount);
  const tx = cleanText(payload.transactionId) || '-';
  return `Hi ${name}, your NOVERSE payment confirmation was received.\nRef: ${ref}\nEvent: ${event}\nSession(s): ${sessions}\nAmount: Rs ${amount}\nUTR/Txn ID: ${tx}\nWe will verify and confirm your entry pass shortly. - NOVERSE`;
}

async function sendWhatsApp(phone, message) {
  const provider = cleanText(getEnv('WHATSAPP_PROVIDER')).toLowerCase();
  const toMode = cleanText(getEnv('WHATSAPP_TO') || 'user').toLowerCase();
  const admin = cleanText(getEnv('WHATSAPP_ADMIN_NUMBER') || getEnv('WHATSAPP_NUMBER') || '918951191450').replace(/\D/g, '');
  const user = cleanText(phone).replace(/\D/g, '');
  const to = toMode === 'admin' ? admin : user;
  if (!provider) return { sent: false, provider: 'none', reason: 'WHATSAPP_PROVIDER not configured' };

  if (provider === 'callmebot') {
    const apiKey = cleanText(getEnv('CALLMEBOT_APIKEY'));
    if (!apiKey) return { sent: false, provider, reason: 'CALLMEBOT_APIKEY not configured' };
    const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(to)}&text=${encodeURIComponent(message)}&apikey=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, { method: 'GET' });
    const text = await res.text().catch(() => '');
    if (!res.ok) return { sent: false, provider, reason: text.slice(0, 200) || `HTTP ${res.status}` };
    return { sent: true, provider, to: toMode };
  }

  if (provider === 'webhook') {
    const url = cleanText(getEnv('WHATSAPP_WEBHOOK_URL'));
    if (!url) return { sent: false, provider, reason: 'WHATSAPP_WEBHOOK_URL not configured' };
    const webhookToken = getEnv('WHATSAPP_WEBHOOK_TOKEN');
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(webhookToken ? { Authorization: `Bearer ${webhookToken}` } : {})
      },
      body: JSON.stringify({ to, phone: to, userPhone: user, adminPhone: admin, message, text: message })
    });
    const text = await res.text().catch(() => '');
    if (!res.ok) return { sent: false, provider, reason: text.slice(0, 200) || `HTTP ${res.status}` };
    return { sent: true, provider, to: toMode };
  }

  return { sent: false, provider, reason: 'Unsupported WHATSAPP_PROVIDER' };
}

function validatePayment(payload) {
  const reference = cleanText(payload.reference);
  const transactionId = cleanText(payload.transactionId);
  const name = cleanText(payload.name);
  const email = cleanText(payload.email);
  const phone = cleanText(payload.phone).replace(/\D/g, '');
  const eventId = cleanText(payload.eventId);
  const eventTitle = cleanText(payload.eventTitle);
  const sessions = cleanText(payload.sessions);
  const amount = cleanText(payload.amount);

  if (!reference) return { error: 'Missing booking reference.' };
  if (!transactionId || normalizeUpiRef(transactionId).length < 6) {
    return { error: 'Enter a valid UPI transaction / UTR ID.' };
  }
  if (!phone || phone.length < 10) return { error: 'Missing phone number.' };

  return {
    reference,
    transactionId,
    name,
    email,
    phone,
    eventId,
    eventTitle,
    sessions,
    amount
  };
}

function duplicateError(reference) {
  return {
    ok: false,
    duplicate: true,
    error: `This transaction ID has already been used (ref ${reference}). If this is a mistake, contact NOVERSE on WhatsApp.`
  };
}

async function confirmWithDatabase(data) {
  const db = getDatabase();
  const txNorm = normalizeUpiRef(data.transactionId);

  const existing = await db.sql`
    SELECT reference
    FROM payments
    WHERE transaction_id_norm = ${txNorm} AND LOWER(status) <> 'rejected'
    LIMIT 1
  `;
  if (existing.length > 0) {
    return jsonResponse(409, duplicateError(existing[0].reference), METHODS);
  }

  const wa = await sendWhatsApp(data.phone, buildMessage(data));
  const waStatus = wa.sent ? `Sent (${wa.provider})` : `Not sent: ${wa.reason || 'unknown'}`;

  try {
    await db.sql`
      INSERT INTO payments (
        reference, transaction_id, transaction_id_norm,
        name, email, phone, event_id, event_title, sessions, amount, status, whatsapp_status
      ) VALUES (
        ${data.reference}, ${data.transactionId}, ${txNorm},
        ${data.name}, ${data.email}, ${data.phone}, ${data.eventId}, ${data.eventTitle},
        ${data.sessions}, ${Number(data.amount) || 0}, ${'Payment submitted'}, ${waStatus}
      )
    `;
  } catch (err) {
    if (err && err.code === '23505') {
      const winner = await db.sql`
        SELECT reference
        FROM payments
        WHERE transaction_id_norm = ${txNorm} AND LOWER(status) <> 'rejected'
        LIMIT 1
      `;
      return jsonResponse(409, duplicateError(winner[0]?.reference || 'recorded'), METHODS);
    }
    throw err;
  }

  await db.sql`
    UPDATE registrations
    SET payment_status = 'Payment submitted'
    WHERE reference = ${data.reference} AND LOWER(payment_status) = 'pending'
  `;

  return jsonResponse(200, {
    ok: true,
    reference: data.reference,
    transactionId: data.transactionId,
    whatsapp: wa,
    storage: 'netlify-db'
  }, METHODS);
}

async function confirmWithSheets(data) {
  const token = await getGoogleAccessToken();
  const tabName = await ensurePaymentsSheet(token);

  const dup = await findDuplicateSheetTransaction(token, tabName, data.transactionId);
  if (dup) return jsonResponse(409, duplicateError(dup.reference), METHODS);

  const wa = await sendWhatsApp(data.phone, buildMessage(data));
  const row = [
    new Date().toISOString(),
    data.reference,
    data.transactionId,
    data.name,
    data.email,
    data.phone,
    data.eventId,
    data.eventTitle,
    data.sessions,
    data.amount,
    '',
    'Payment submitted',
    wa.sent ? `Sent (${wa.provider})` : `Not sent: ${wa.reason || 'unknown'}`
  ];

  const range = encodeURIComponent(`${tabName}!A:M`);
  await sheetsRequest(`/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`, token, {
    method: 'POST',
    body: JSON.stringify({ values: [row] })
  });

  return jsonResponse(200, {
    ok: true,
    reference: data.reference,
    transactionId: data.transactionId,
    whatsapp: wa,
    storage: 'google-sheets'
  }, METHODS);
}

async function confirmWithBlobs(data) {
  const store = getStore({ name: BLOB_STORE_NAME, consistency: 'strong' });
  const txKey = `tx/${normalizeUpiRef(data.transactionId)}`;

  const existing = await store.get(txKey, { type: 'json' });
  if (existing && cleanText(existing.status).toLowerCase() !== 'rejected') {
    return jsonResponse(409, duplicateError(existing.reference || 'recorded'), METHODS);
  }

  const wa = await sendWhatsApp(data.phone, buildMessage(data));
  const record = {
    timestamp: new Date().toISOString(),
    ...data,
    status: 'Payment submitted',
    whatsapp: wa
  };

  const writeOpts = existing ? undefined : { onlyIfNew: true };
  const { modified } = await store.setJSON(txKey, record, writeOpts);
  if (!modified && !existing) {
    const winner = await store.get(txKey, { type: 'json' });
    return jsonResponse(409, duplicateError(winner?.reference || 'recorded'), METHODS);
  }

  return jsonResponse(200, {
    ok: true,
    reference: data.reference,
    transactionId: data.transactionId,
    whatsapp: wa,
    storage: 'netlify-blobs'
  }, METHODS);
}

export default async (req) => {
  const method = req.method.toUpperCase();
  if (method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(METHODS) });
  if (method !== 'POST') return jsonResponse(405, { ok: false, error: 'Method not allowed.' }, METHODS);

  const payload = await req.json().catch(() => null);
  if (!payload || typeof payload !== 'object') {
    return jsonResponse(400, { ok: false, error: 'Invalid JSON body.' }, METHODS);
  }

  const data = validatePayment(payload);
  if (data.error) return jsonResponse(400, { ok: false, error: data.error }, METHODS);

  try {
    if (hasNetlifyDatabase()) {
      return await confirmWithDatabase(data);
    }
    if (hasGoogleConfig()) {
      return await confirmWithSheets(data);
    }
    return await confirmWithBlobs(data);
  } catch (err) {
    console.error('payment-confirm error:', err && err.message);
    return jsonResponse(err.statusCode || 500, {
      ok: false,
      error: err.message || 'Could not confirm payment right now. Please try again or contact NOVERSE on WhatsApp.'
    }, METHODS);
  }
};

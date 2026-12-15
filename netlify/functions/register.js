/* ─────────────────────────────────────────────────────────────
   NOVERSE registration endpoint — Netlify Function

   GET  /api/register?eventId=130   → live slot count + current tier
   POST /api/register               → validate, append to Google Sheets

   Required environment variables (Netlify → Site settings → Environment):
     GOOGLE_SERVICE_ACCOUNT_EMAIL
     GOOGLE_PRIVATE_KEY
     GOOGLE_SHEET_ID
   Optional:
     GOOGLE_SHEET_NAME   (defaults to the first tab in the spreadsheet)
     SITE_ORIGIN         (defaults to *)
   ───────────────────────────────────────────────────────────── */

import crypto from 'node:crypto';

const DEFAULT_SHEET_ID = '1v1NL5teujhx25kKeMEOKDx8nxzalbFrBxSI-U0_YLi0';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SHEETS_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
const SCOPES = 'https://www.googleapis.com/auth/spreadsheets';

const HEADERS = [
  'Timestamp',
  'Reference',
  'Name',
  'Email',
  'Phone',
  'Instagram',
  'Event ID',
  'Event',
  'Sessions',
  'Tier',
  'Amount (INR)',
  'Payment Status'
];

/* Server-side mirror of the public event catalogue. Prices are never taken
   from the browser. Keep this in sync with src/data/events.js when events change. */
const EVENTS = {
  130: {
    title: 'Rajaram — NOVERSE Jam',
    earlyBirdSlots: 20,
    totalSlots: 90,
    pricing: {
      single: { early: 799, regular: 999 },
      double: { early: 1499, regular: 1799 }
    },
    sessions: {
      s1: 'Song 01 — Use Your Body',
      s2: 'Song 02 — Twist'
    }
  },
  131: {
    title: 'Redline — Popping & Locking Intensive',
    earlyBirdSlots: 20,
    totalSlots: 90,
    pricing: { single: { early: 999, regular: 1099 } },
    sessions: { s1: 'Full Intensive' }
  },
  132: {
    title: 'Midnight Chrome — Heels Choreography',
    earlyBirdSlots: 20,
    totalSlots: 90,
    pricing: { single: { early: 899, regular: 999 } },
    sessions: { s1: 'Technique + Choreo' }
  },
  133: {
    title: 'Chain Reaction — 2v2 Battle Night',
    earlyBirdSlots: 20,
    totalSlots: 90,
    pricing: { single: { early: 399, regular: 499 } },
    sessions: { s1: '2v2 Open Bracket' }
  },
  134: {
    title: 'Liquid Metal — Krump Foundation',
    earlyBirdSlots: 20,
    totalSlots: 90,
    pricing: { single: { early: 699, regular: 799 } },
    sessions: { s1: 'Foundation + Cypher' }
  },
  135: {
    title: 'Neon Ritual — Bollywood Fusion',
    earlyBirdSlots: 20,
    totalSlots: 90,
    pricing: { single: { early: 799, regular: 899 } },
    sessions: { s1: 'Full Routine' }
  }
};

/* ── tiny in-memory caches (warm lambda only) ───────────────── */
let tokenCache = { value: '', expiresAt: 0 };
let sheetNameCache = '';
let headerReady = false;

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': process.env.SITE_ORIGIN || '*',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  };
}

function reply(statusCode, body) {
  return {
    statusCode,
    headers: corsHeaders(),
    body: JSON.stringify(body)
  };
}

function clean(value, max) {
  return String(value == null ? '' : value).trim().replace(/\s+/g, ' ').slice(0, max || 200);
}

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

function normalizePrivateKey(raw) {
  let key = String(raw || '').trim();
  if ((key.charAt(0) === '"' && key.charAt(key.length - 1) === '"') ||
      (key.charAt(0) === "'" && key.charAt(key.length - 1) === "'")) {
    key = key.slice(1, -1);
  }
  return key.replace(/\\n/g, '\n');
}

async function googleToken() {
  if (tokenCache.value && Date.now() < tokenCache.expiresAt) return tokenCache.value;

  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const key = normalizePrivateKey(process.env.GOOGLE_PRIVATE_KEY);
  if (!email || !key) {
    throw new Error('Google service account is not configured. Set GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_PRIVATE_KEY.');
  }

  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(JSON.stringify({
    iss: email,
    scope: SCOPES,
    aud: TOKEN_URL,
    iat: now,
    exp: now + 3600
  }));

  let signature;
  try {
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(header + '.' + claim);
    signature = signer.sign(key).toString('base64url');
  } catch (err) {
    throw new Error('GOOGLE_PRIVATE_KEY could not be read. Paste the full private_key value from the service-account JSON.');
  }

  const assertion = header + '.' + claim + '.' + signature;
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: assertion
    }).toString()
  });

  const data = await res.json().catch(function () { return null; });
  if (!res.ok || !data || !data.access_token) {
    const detail = data && (data.error_description || data.error) ? ' ' + (data.error_description || data.error) : '';
    throw new Error('Google authentication failed.' + detail);
  }

  tokenCache = {
    value: data.access_token,
    expiresAt: Date.now() + Math.max(60, Number(data.expires_in || 3600) - 90) * 1000
  };
  return tokenCache.value;
}

function sheetId() {
  return process.env.GOOGLE_SHEET_ID || DEFAULT_SHEET_ID;
}

function a1(sheetName, range) {
  return "'" + String(sheetName).replace(/'/g, "''") + "'!" + range;
}

async function sheetsRequest(path, token, options) {
  const res = await fetch(SHEETS_BASE + '/' + encodeURIComponent(sheetId()) + path, Object.assign({
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json'
    }
  }, options || {}));

  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (err) { data = null; }

  if (!res.ok) {
    const message = data && data.error && data.error.message
      ? data.error.message
      : 'Google Sheets request failed with status ' + res.status + '.';
    throw new Error(message);
  }
  return data || {};
}

async function resolveSheetName(token) {
  if (process.env.GOOGLE_SHEET_NAME) return process.env.GOOGLE_SHEET_NAME;
  if (sheetNameCache) return sheetNameCache;

  const meta = await sheetsRequest('?fields=sheets.properties.title', token);
  const first = meta && meta.sheets && meta.sheets[0] && meta.sheets[0].properties;
  sheetNameCache = (first && first.title) || 'Sheet1';
  return sheetNameCache;
}

async function readRows(token, sheetName) {
  const range = a1(sheetName, 'A2:L');
  const data = await sheetsRequest('/values/' + encodeURIComponent(range) + '?majorDimension=ROWS', token);
  return Array.isArray(data.values) ? data.values : [];
}

async function ensureHeader(token, sheetName) {
  if (headerReady) return;

  const range = a1(sheetName, 'A1:L1');
  const data = await sheetsRequest('/values/' + encodeURIComponent(range), token);
  const first = Array.isArray(data.values) && data.values[0] ? data.values[0] : [];

  if (!first.some(function (cell) { return String(cell || '').trim() !== ''; })) {
    await sheetsRequest('/values/' + encodeURIComponent(range) + '?valueInputOption=RAW', token, {
      method: 'PUT',
      body: JSON.stringify({ values: [HEADERS] })
    });
    headerReady = true;
    return;
  }

  const matches = HEADERS.every(function (header, index) {
    return String(first[index] || '').trim().toLowerCase() === header.toLowerCase();
  });
  if (!matches) {
    throw new Error('The Google Sheet tab needs to be empty, or its first row must match the NOVERSE header columns. Use a new tab and set GOOGLE_SHEET_NAME to its name.');
  }
  headerReady = true;
}

async function appendRow(token, sheetName, row) {
  const range = a1(sheetName, 'A1');
  await sheetsRequest('/values/' + encodeURIComponent(range) + ':append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS', token, {
    method: 'POST',
    body: JSON.stringify({ values: [row] })
  });
}

function activeRows(rows, eventId) {
  return rows.filter(function (row) {
    const rowEvent = String(row[6] || '').trim();
    const status = String(row[11] || '').trim().toLowerCase();
    return rowEvent === String(eventId) && status !== 'cancelled';
  });
}

function currentTier(event, enrolled) {
  return enrolled < event.earlyBirdSlots
    ? { key: 'early', label: 'Early Bird', note: 'First ' + event.earlyBirdSlots + ' slots' }
    : { key: 'regular', label: 'Registration', note: 'After ' + event.earlyBirdSlots + ' slots' };
}

function makeReference() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[bytes[i] % chars.length];
  return 'NVR-' + out;
}

function validate(body) {
  if (body.website) return { error: 'Invalid submission.' };

  const name = clean(body.name, 80);
  const email = clean(body.email, 120).toLowerCase();
  const internet = clean(body.instagram, 60).replace(/^@+/, '');
  const phoneDigits = String(body.phone || '').replace(/\D/g, '');
  const phone = phoneDigits.length > 10 ? phoneDigits.slice(-10) : phoneDigits;
  const eventId = Number(body.eventId);

  if (!EVENTS[eventId]) return { error: 'That event could not be found.' };
  if (name.length < 2) return { error: 'Please enter your full name.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { error: 'Please enter a valid email address.' };
  if (phone.length !== 10) return { error: 'Please enter a valid 10-digit phone number.' };
  if (internet && !/^[A-Za-z0-9._]{1,30}$/.test(internet)) return { error: 'Please enter a valid Instagram handle.' };
  if (body.termsAccepted !== true) return { error: 'Please accept the Terms & Conditions.' };

  if (!Array.isArray(body.sessions) || body.sessions.length === 0) {
    return { error: 'Select at least one workshop.' };
  }

  const event = EVENTS[eventId];
  const sessions = Array.from(new Set(body.sessions.map(function (s) { return String(s); })));
  const unknown = sessions.filter(function (s) { return !event.sessions[s]; });
  if (unknown.length) return { error: 'One of the selected workshops is not available.' };

  return {
    kind: 'ok',
    eventId: eventId,
    event: event,
    name: name,
    email: email,
    phone: phone,
    instagram: internet ? '@' + internet : '',
    sessions: sessions
  };
}

function availability(eventId, enrolled) {
  const event = EVENTS[eventId];
  const tier = currentTier(event, enrolled);
  const seatsLeft = Math.max(0, event.totalSlots - enrolled);
  return {
    ok: true,
    eventId: eventId,
    enrolled: enrolled,
    earlyBirdSlots: event.earlyBirdSlots,
    totalSlots: event.totalSlots,
    seatsLeft: seatsLeft,
    soldOut: seatsLeft <= 0,
    tier: tier.key,
    label: tier.label,
    note: tier.note
  };
}

export const handler = async function (event) {
  const method = (event.httpMethod || 'GET').toUpperCase();

  if (method === 'OPTIONS') {
    return { statusCode: 204, headers: corsHeaders(), body: '' };
  }

  if (method !== 'GET' && method !== 'POST') {
    return reply(405, { ok: false, error: 'Method not allowed.' });
  }

  if (!process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || !process.env.GOOGLE_PRIVATE_KEY) {
    return reply(500, {
      ok: false,
      error: 'Registration is not connected yet. Add the Google service-account environment variables in Netlify.'
    });
  }

  try {
    const token = await googleToken();
    const sheetName = await resolveSheetName(token);
    await ensureHeader(token, sheetName);
    const rows = await readRows(token, sheetName);

    if (method === 'GET') {
      const params = event.queryStringParameters || {};
      const rawEventId = params.eventId;

      /* No eventId (or eventId=all) → counts for the home grid. */
      if (!rawEventId || rawEventId === 'all') {
        const all = {};
        Object.keys(EVENTS).forEach(function (key) {
          const eventId = Number(key);
          all[key] = availability(eventId, activeRows(rows, eventId).length);
        });
        return reply(200, { ok: true, events: all });
      }

      const eventId = Number(rawEventId);
      if (!EVENTS[eventId]) return reply(400, { ok: false, error: 'Pass a valid eventId.' });

      const enrolled = activeRows(rows, eventId).length;
      return reply(200, availability(eventId, enrolled));
    }

    let body = {};
    try { body = JSON.parse(event.body || '{}'); } catch (err) { body = {}; }
    const checked = validate(body);
    if (checked.error) return reply(400, { ok: false, error: checked.error });

    const active = activeRows(rows, checked.eventId);
    const enrolled = active.length;
    const evt = checked.event;

    if (enrolled >= evt.totalSlots) {
      return reply(409, { ok: false, error: 'All ' + evt.totalSlots + ' slots for this event are full.' });
    }

    const duplicate = active.some(function (row) {
      return String(row[3] || '').trim().toLowerCase() === checked.email;
    });
    if (duplicate) {
      return reply(409, { ok: false, error: 'This email is already registered for this event. WhatsApp us if you need to change your booking.' });
    }

    const tier = currentTier(evt, enrolled);
    const planKey = checked.sessions.length >= 2 && evt.pricing.double ? 'double' : 'single';
    const group = evt.pricing[planKey] || evt.pricing.single;
    const amount = Number(group[tier.key] || 0);
    const reference = makeReference();
    const sessionNames = checked.sessions.map(function (s) { return evt.sessions[s]; });

    const row = [
      new Date().toISOString(),
      reference,
      checked.name,
      checked.email,
      checked.phone,
      checked.instagram,
      String(checked.eventId),
      evt.title,
      sessionNames.join(' + '),
      tier.label,
      amount,
      'Pending'
    ];

    await appendRow(token, sheetName, row);
    const result = availability(checked.eventId, enrolled + 1);
    result.reference = reference;
    result.amount = amount;
    result.plan = planKey === 'double' ? '2 workshops' : '1 workshop';
    result.tier = tier.key;
    result.label = tier.label;
    return reply(200, result);
  } catch (err) {
    /* Console errors stay in Netlify function logs, never in the browser. */
    console.error('NOVERSE registration error:', err && err.message);
    return reply(500, {
      ok: false,
      error: 'We could not save your registration right now. Please try again or contact NOVERSE on WhatsApp.'
    });
  }
};

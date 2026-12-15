/* ─────────────────────────────────────────────────────────────
   NOVERSE registration endpoint — Netlify Function

   GET  /api/register?eventId=130   → live slot count + current tier
   POST /api/register               → validate, store in Google Sheets
                                      (when configured) or Netlify Blobs
   ───────────────────────────────────────────────────────────── */

import crypto from 'node:crypto';
import { getStore } from '@netlify/blobs';
import {
  cleanText,
  corsHeaders,
  getEnv,
  getGoogleAccessToken,
  hasGoogleConfig,
  jsonResponse,
  sheetsRequest
} from '../lib/sheets.js';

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

const METHODS = 'GET, POST, OPTIONS';
const BLOB_STORE_NAME = 'noverse-registrations';

let sheetNameCache = '';
let headerReady = false;

function a1(sheetName, range) {
  return `'${String(sheetName).replace(/'/g, "''")}'!${range}`;
}

async function resolveSheetName(token) {
  const configured = getEnv('GOOGLE_SHEET_NAME').trim();
  if (configured) return configured;
  if (sheetNameCache) return sheetNameCache;

  const meta = await sheetsRequest('?fields=sheets.properties.title', token);
  const first = meta?.sheets?.[0]?.properties;
  sheetNameCache = first?.title || 'Sheet1';
  return sheetNameCache;
}

async function ensureHeader(token, sheetName) {
  if (headerReady) return;

  const range = a1(sheetName, 'A1:L1');
  const data = await sheetsRequest(`/values/${encodeURIComponent(range)}`, token);
  const first = Array.isArray(data.values) && data.values[0] ? data.values[0] : [];

  if (!first.some((cell) => String(cell || '').trim() !== '')) {
    await sheetsRequest(`/values/${encodeURIComponent(range)}?valueInputOption=RAW`, token, {
      method: 'PUT',
      body: JSON.stringify({ values: [HEADERS] })
    });
    headerReady = true;
    return;
  }

  const matches = HEADERS.every(
    (header, index) => String(first[index] || '').trim().toLowerCase() === header.toLowerCase()
  );
  if (!matches) {
    throw new Error('The Google Sheet tab needs to be empty, or its first row must match the NOVERSE header columns. Use a new tab and set GOOGLE_SHEET_NAME to its name.');
  }
  headerReady = true;
}

async function readSheetRows(token, sheetName) {
  const range = a1(sheetName, 'A2:L');
  const data = await sheetsRequest(`/values/${encodeURIComponent(range)}?majorDimension=ROWS`, token);
  return Array.isArray(data.values) ? data.values : [];
}

function activeRows(rows, eventId) {
  return rows.filter((row) => {
    const rowEvent = String(row[6] || '').trim();
    const status = String(row[11] || '').trim().toLowerCase();
    return rowEvent === String(eventId) && status !== 'cancelled';
  });
}

function currentTier(event, enrolled) {
  return enrolled < event.earlyBirdSlots
    ? { key: 'early', label: 'Early Bird', note: `First ${event.earlyBirdSlots} slots` }
    : { key: 'regular', label: 'Registration', note: `After ${event.earlyBirdSlots} slots` };
}

function makeReference() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[bytes[i] % chars.length];
  return `NVR-${out}`;
}

function validate(body) {
  if (body.website) return { error: 'Invalid submission.' };

  const name = cleanText(body.name, 80);
  const email = cleanText(body.email, 120).toLowerCase();
  const handle = cleanText(body.instagram, 60).replace(/^@+/, '');
  const phoneDigits = String(body.phone || '').replace(/\D/g, '');
  const phone = phoneDigits.length > 10 ? phoneDigits.slice(-10) : phoneDigits;
  const eventId = Number(body.eventId);

  if (!EVENTS[eventId]) return { error: 'That event could not be found.' };
  if (name.length < 2) return { error: 'Please enter your full name.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { error: 'Please enter a valid email address.' };
  if (phone.length !== 10) return { error: 'Please enter a valid 10-digit phone number.' };
  if (handle && !/^[A-Za-z0-9._]{1,30}$/.test(handle)) return { error: 'Please enter a valid Instagram handle.' };
  if (body.termsAccepted !== true) return { error: 'Please accept the Terms & Conditions.' };

  if (!Array.isArray(body.sessions) || body.sessions.length === 0) {
    return { error: 'Select at least one workshop.' };
  }

  const event = EVENTS[eventId];
  const sessions = Array.from(new Set(body.sessions.map((s) => String(s))));
  if (sessions.some((s) => !event.sessions[s])) {
    return { error: 'One of the selected workshops is not available.' };
  }

  return {
    kind: 'ok',
    eventId,
    event,
    name,
    email,
    phone,
    instagram: handle ? `@${handle}` : '',
    sessions
  };
}

function availability(eventId, enrolled) {
  const event = EVENTS[eventId];
  const tier = currentTier(event, enrolled);
  const seatsLeft = Math.max(0, event.totalSlots - enrolled);
  return {
    ok: true,
    eventId,
    enrolled,
    earlyBirdSlots: event.earlyBirdSlots,
    totalSlots: event.totalSlots,
    seatsLeft,
    soldOut: seatsLeft <= 0,
    tier: tier.key,
    label: tier.label,
    note: tier.note
  };
}

function buildRegistrationResult(checked, enrolled, reference, storage) {
  const evt = checked.event;
  const tier = currentTier(evt, enrolled);
  const planKey = checked.sessions.length >= 2 && evt.pricing.double ? 'double' : 'single';
  const group = evt.pricing[planKey] || evt.pricing.single;
  const amount = Number(group[tier.key] || 0);
  const sessionNames = checked.sessions.map((s) => evt.sessions[s]);

  const result = availability(checked.eventId, enrolled + 1);
  result.reference = reference;
  result.amount = amount;
  result.plan = planKey === 'double' ? '2 workshops' : '1 workshop';
  result.tier = tier.key;
  result.label = tier.label;
  result.storage = storage;

  return {
    result,
    record: {
      timestamp: new Date().toISOString(),
      reference,
      name: checked.name,
      email: checked.email,
      phone: checked.phone,
      instagram: checked.instagram,
      eventId: String(checked.eventId),
      eventTitle: evt.title,
      sessions: sessionNames.join(' + '),
      tier: tier.label,
      amount,
      paymentStatus: 'Pending'
    }
  };
}

async function handleWithSheets(req, rawEventId) {
  const token = await getGoogleAccessToken();
  const sheetName = await resolveSheetName(token);
  await ensureHeader(token, sheetName);
  const rows = await readSheetRows(token, sheetName);

  if (req.method === 'GET') {
    if (!rawEventId || rawEventId === 'all') {
      const all = {};
      Object.keys(EVENTS).forEach((key) => {
        const eventId = Number(key);
        all[key] = availability(eventId, activeRows(rows, eventId).length);
      });
      return jsonResponse(200, { ok: true, events: all }, METHODS);
    }

    const eventId = Number(rawEventId);
    if (!EVENTS[eventId]) return jsonResponse(400, { ok: false, error: 'Pass a valid eventId.' }, METHODS);
    return jsonResponse(200, availability(eventId, activeRows(rows, eventId).length), METHODS);
  }

  const body = await req.json().catch(() => ({}));
  const checked = validate(body);
  if (checked.error) return jsonResponse(400, { ok: false, error: checked.error }, METHODS);

  const active = activeRows(rows, checked.eventId);
  const enrolled = active.length;
  if (enrolled >= checked.event.totalSlots) {
    return jsonResponse(409, { ok: false, error: `All ${checked.event.totalSlots} slots for this event are full.` }, METHODS);
  }

  const duplicate = active.some((row) => String(row[3] || '').trim().toLowerCase() === checked.email);
  if (duplicate) {
    return jsonResponse(409, {
      ok: false,
      error: 'This email is already registered for this event. WhatsApp us if you need to change your booking.'
    }, METHODS);
  }

  const reference = makeReference();
  const { result, record } = buildRegistrationResult(checked, enrolled, reference, 'google-sheets');
  const row = [
    record.timestamp,
    record.reference,
    record.name,
    record.email,
    record.phone,
    record.instagram,
    record.eventId,
    record.eventTitle,
    record.sessions,
    record.tier,
    record.amount,
    record.paymentStatus
  ];

  const range = a1(sheetName, 'A1');
  await sheetsRequest(`/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`, token, {
    method: 'POST',
    body: JSON.stringify({ values: [row] })
  });

  return jsonResponse(200, result, METHODS);
}

function registrationsStore() {
  return getStore({ name: BLOB_STORE_NAME, consistency: 'strong' });
}

async function handleWithBlobs(req, rawEventId) {
  const store = registrationsStore();

  if (req.method === 'GET') {
    if (!rawEventId || rawEventId === 'all') {
      const { blobs } = await store.list({ prefix: 'event/' });
      const counts = {};
      blobs.forEach((blob) => {
        const match = /^event\/(\d+)\/email\//.exec(blob.key);
        if (match) counts[match[1]] = (counts[match[1]] || 0) + 1;
      });
      const all = {};
      Object.keys(EVENTS).forEach((key) => {
        all[key] = availability(Number(key), counts[key] || 0);
      });
      return jsonResponse(200, { ok: true, events: all }, METHODS);
    }

    const eventId = Number(rawEventId);
    if (!EVENTS[eventId]) return jsonResponse(400, { ok: false, error: 'Pass a valid eventId.' }, METHODS);
    const { blobs } = await store.list({ prefix: `event/${eventId}/email/` });
    return jsonResponse(200, availability(eventId, blobs.length), METHODS);
  }

  const body = await req.json().catch(() => ({}));
  const checked = validate(body);
  if (checked.error) return jsonResponse(400, { ok: false, error: checked.error }, METHODS);

  const prefix = `event/${checked.eventId}/email/`;
  const { blobs } = await store.list({ prefix });
  const enrolled = blobs.length;
  if (enrolled >= checked.event.totalSlots) {
    return jsonResponse(409, { ok: false, error: `All ${checked.event.totalSlots} slots for this event are full.` }, METHODS);
  }

  const reference = makeReference();
  const { result, record } = buildRegistrationResult(checked, enrolled, reference, 'netlify-blobs');
  const emailKey = `${prefix}${encodeURIComponent(checked.email)}`;

  // Atomic per-email key creation prevents duplicate registrations for the same event.
  const { modified } = await store.setJSON(emailKey, record, { onlyIfNew: true });
  if (!modified) {
    return jsonResponse(409, {
      ok: false,
      error: 'This email is already registered for this event. WhatsApp us if you need to change your booking.'
    }, METHODS);
  }

  return jsonResponse(200, result, METHODS);
}

export default async (req) => {
  const method = req.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(METHODS) });
  }

  if (method !== 'GET' && method !== 'POST') {
    return jsonResponse(405, { ok: false, error: 'Method not allowed.' }, METHODS);
  }

  const url = new URL(req.url);
  const rawEventId = url.searchParams.get('eventId');

  try {
    if (hasGoogleConfig()) {
      return await handleWithSheets(req, rawEventId);
    }
    return await handleWithBlobs(req, rawEventId);
  } catch (err) {
    console.error('NOVERSE registration error:', err && err.message);
    return jsonResponse(500, {
      ok: false,
      error: 'We could not save your registration right now. Please try again or contact NOVERSE on WhatsApp.'
    }, METHODS);
  }
};

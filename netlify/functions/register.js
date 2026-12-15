/* ─────────────────────────────────────────────────────────────
   NOVERSE registration endpoint — Netlify Function

   GET  /api/register?eventId=130   → live per-option counts + tier
   POST /api/register               → validate & store in Netlify Database
                                      (or Google Sheets / Netlify Blobs)
   ───────────────────────────────────────────────────────────── */

import crypto from 'node:crypto';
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

function optionKeysFor(event) {
  const keys = Object.keys(event.sessions);
  if (event.pricing && event.pricing.double) keys.push('both');
  return keys;
}

function optionKeyFor(event, sessions) {
  if (sessions.length >= 2 && event.pricing && event.pricing.double) return 'both';
  return String(sessions[0]);
}

function normalizeOptionCounts(event, rawCounts = {}) {
  const counts = {};
  optionKeysFor(event).forEach((key) => {
    counts[key] = Math.max(0, Number(rawCounts[key] || 0));
  });
  return counts;
}

function optionTierInfo(event, count) {
  const early = event.earlyBirdSlots;
  if (count < early) {
    const left = early - count;
    return {
      enrolled: count,
      earlyBirdSlots: early,
      earlyLeft: left,
      tier: 'early',
      label: 'Early Bird',
      note: `${left} of ${early} Early Bird left`
    };
  }
  return {
    enrolled: count,
    earlyBirdSlots: early,
    earlyLeft: 0,
    tier: 'regular',
    label: 'Registration',
    note: `After ${early} Early Bird slots`
  };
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

function availability(eventId, enrolled, rawOptionCounts = {}) {
  const event = EVENTS[eventId];
  const optionCounts = normalizeOptionCounts(event, rawOptionCounts);
  const optionTiers = {};
  optionKeysFor(event).forEach((key) => {
    optionTiers[key] = optionTierInfo(event, optionCounts[key]);
  });

  const anyEarlyOpen = Object.values(optionTiers).some((t) => t.tier === 'early');
  const seatsLeft = Math.max(0, event.totalSlots - enrolled);

  return {
    ok: true,
    eventId,
    enrolled,
    earlyBirdSlots: event.earlyBirdSlots,
    totalSlots: event.totalSlots,
    seatsLeft,
    soldOut: seatsLeft <= 0,
    tier: anyEarlyOpen ? 'early' : 'regular',
    label: anyEarlyOpen ? 'Early Bird' : 'Registration',
    note: anyEarlyOpen ? `First ${event.earlyBirdSlots} slots per option` : `After ${event.earlyBirdSlots} Early Bird slots`,
    optionCounts,
    optionTiers
  };
}

function buildRegistrationResult(checked, totalEnrolled, rawOptionCountsBefore, reference, storage) {
  const evt = checked.event;
  const optionCountsBefore = normalizeOptionCounts(evt, rawOptionCountsBefore);
  const optionKey = optionKeyFor(evt, checked.sessions);
  const bucketEnrolled = optionCountsBefore[optionKey] || 0;
  const bucketTier = optionTierInfo(evt, bucketEnrolled);
  const planKey = optionKey === 'both' ? 'double' : 'single';
  const group = evt.pricing[planKey] || evt.pricing.single;
  const amount = Number(group[bucketTier.tier] || 0);
  const sessionNames = checked.sessions.map((s) => evt.sessions[s]);

  const optionCountsAfter = {
    ...optionCountsBefore,
    [optionKey]: bucketEnrolled + 1
  };
  const result = availability(checked.eventId, totalEnrolled + 1, optionCountsAfter);
  result.reference = reference;
  result.amount = amount;
  result.plan = planKey === 'double' ? '2 workshops' : '1 workshop';
  result.optionKey = optionKey;
  result.tier = bucketTier.tier;
  result.label = bucketTier.label;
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
      optionKey,
      sessions: sessionNames.join(' + '),
      tier: bucketTier.tier,
      tierLabel: bucketTier.label,
      amount,
      paymentStatus: 'Pending'
    }
  };
}

function duplicateEmailResponse() {
  return jsonResponse(409, {
    ok: false,
    error: 'This email is already registered for this event. WhatsApp us if you need to change your booking.'
  }, METHODS);
}

/* ── Primary backend: Netlify Database (Postgres) ──────────── */

function countsFromDbRows(rows, targetEventId) {
  const perEvent = {};
  rows.forEach((row) => {
    const evId = Number(row.event_id);
    if (!perEvent[evId]) perEvent[evId] = { total: 0, optionCounts: {} };
    const cnt = Number(row.cnt || 0);
    perEvent[evId].optionCounts[row.option_key] = cnt;
    perEvent[evId].total += cnt;
  });
  if (targetEventId != null) {
    return perEvent[targetEventId] || { total: 0, optionCounts: {} };
  }
  return perEvent;
}

async function handleWithDatabase(req, rawEventId) {
  const db = getDatabase();

  if (req.method === 'GET') {
    if (!rawEventId || rawEventId === 'all') {
      const rows = await db.sql`
        SELECT event_id, option_key, COUNT(*)::int AS cnt
        FROM registrations
        WHERE LOWER(payment_status) <> 'cancelled'
        GROUP BY event_id, option_key
      `;
      const perEvent = countsFromDbRows(rows);
      const all = {};
      Object.keys(EVENTS).forEach((key) => {
        const eventId = Number(key);
        const summary = perEvent[eventId] || { total: 0, optionCounts: {} };
        all[key] = availability(eventId, summary.total, summary.optionCounts);
      });
      return jsonResponse(200, { ok: true, events: all }, METHODS);
    }

    const eventId = Number(rawEventId);
    if (!EVENTS[eventId]) return jsonResponse(400, { ok: false, error: 'Pass a valid eventId.' }, METHODS);
    const rows = await db.sql`
      SELECT event_id, option_key, COUNT(*)::int AS cnt
      FROM registrations
      WHERE event_id = ${eventId} AND LOWER(payment_status) <> 'cancelled'
      GROUP BY event_id, option_key
    `;
    const summary = countsFromDbRows(rows, eventId);
    return jsonResponse(200, availability(eventId, summary.total, summary.optionCounts), METHODS);
  }

  const body = await req.json().catch(() => ({}));
  const checked = validate(body);
  if (checked.error) return jsonResponse(400, { ok: false, error: checked.error }, METHODS);

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    // Serialize registrations per event so the 20-slot Early Bird cutoff is exact under concurrency.
    await client.query('SELECT pg_advisory_xact_lock($1)', [checked.eventId]);

    const countRes = await client.query(
      `SELECT option_key, COUNT(*)::int AS cnt
       FROM registrations
       WHERE event_id = $1 AND LOWER(payment_status) <> 'cancelled'
       GROUP BY option_key`,
      [checked.eventId]
    );

    const optionCountsBefore = {};
    let totalEnrolled = 0;
    countRes.rows.forEach((row) => {
      const cnt = Number(row.cnt || 0);
      optionCountsBefore[row.option_key] = cnt;
      totalEnrolled += cnt;
    });

    if (totalEnrolled >= checked.event.totalSlots) {
      await client.query('ROLLBACK');
      return jsonResponse(409, { ok: false, error: `All ${checked.event.totalSlots} slots for this event are full.` }, METHODS);
    }

    const dupRes = await client.query(
      `SELECT 1 FROM registrations
       WHERE event_id = $1 AND LOWER(email) = $2 AND LOWER(payment_status) <> 'cancelled'
       LIMIT 1`,
      [checked.eventId, checked.email]
    );
    if (dupRes.rows.length > 0) {
      await client.query('ROLLBACK');
      return duplicateEmailResponse();
    }

    const reference = makeReference();
    const { result, record } = buildRegistrationResult(checked, totalEnrolled, optionCountsBefore, reference, 'netlify-db');

    await client.query(
      `INSERT INTO registrations (
         reference, event_id, event_title, option_key, sessions,
         name, email, phone, instagram, tier, tier_label, amount, payment_status
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
      [
        record.reference,
        checked.eventId,
        record.eventTitle,
        record.optionKey,
        record.sessions,
        record.name,
        record.email,
        record.phone,
        record.instagram,
        record.tier,
        record.tierLabel,
        record.amount,
        record.paymentStatus
      ]
    );

    await client.query('COMMIT');
    return jsonResponse(200, result, METHODS);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (err && err.code === '23505') return duplicateEmailResponse();
    throw err;
  } finally {
    client.release();
  }
}

/* ── Secondary backend: Google Sheets ──────────────────────── */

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

function activeSheetRows(rows, eventId) {
  return rows.filter((row) => {
    const rowEvent = String(row[6] || '').trim();
    const status = String(row[11] || '').trim().toLowerCase();
    return rowEvent === String(eventId) && status !== 'cancelled';
  });
}

function inferSheetOptionKey(event, sessionsCell) {
  const text = String(sessionsCell || '').trim();
  if (text.includes('+') && event.pricing && event.pricing.double) return 'both';
  const entry = Object.entries(event.sessions).find(([, label]) => label === text);
  return entry ? entry[0] : Object.keys(event.sessions)[0];
}

function sheetOptionCounts(event, rows) {
  const counts = {};
  rows.forEach((row) => {
    const key = inferSheetOptionKey(event, row[8]);
    counts[key] = (counts[key] || 0) + 1;
  });
  return counts;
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
        const active = activeSheetRows(rows, eventId);
        all[key] = availability(eventId, active.length, sheetOptionCounts(EVENTS[eventId], active));
      });
      return jsonResponse(200, { ok: true, events: all }, METHODS);
    }

    const eventId = Number(rawEventId);
    if (!EVENTS[eventId]) return jsonResponse(400, { ok: false, error: 'Pass a valid eventId.' }, METHODS);
    const active = activeSheetRows(rows, eventId);
    return jsonResponse(200, availability(eventId, active.length, sheetOptionCounts(EVENTS[eventId], active)), METHODS);
  }

  const body = await req.json().catch(() => ({}));
  const checked = validate(body);
  if (checked.error) return jsonResponse(400, { ok: false, error: checked.error }, METHODS);

  const active = activeSheetRows(rows, checked.eventId);
  const enrolled = active.length;
  if (enrolled >= checked.event.totalSlots) {
    return jsonResponse(409, { ok: false, error: `All ${checked.event.totalSlots} slots for this event are full.` }, METHODS);
  }

  const duplicate = active.some((row) => String(row[3] || '').trim().toLowerCase() === checked.email);
  if (duplicate) return duplicateEmailResponse();

  const optionCountsBefore = sheetOptionCounts(checked.event, active);
  const reference = makeReference();
  const { result, record } = buildRegistrationResult(checked, enrolled, optionCountsBefore, reference, 'google-sheets');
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
    record.tierLabel,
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

/* ── Fallback backend: Netlify Blobs ───────────────────────── */

async function readBlobEventSummary(store, eventId) {
  const event = EVENTS[eventId];
  const { blobs } = await store.list({ prefix: `event/${eventId}/email/` });
  const records = await Promise.all(blobs.map((b) => store.get(b.key, { type: 'json' }).catch(() => null)));
  const optionCounts = {};
  let total = 0;

  records.forEach((rec) => {
    if (!rec || String(rec.paymentStatus || '').toLowerCase() === 'cancelled') return;
    const key = rec.optionKey || Object.keys(event.sessions)[0];
    optionCounts[key] = (optionCounts[key] || 0) + 1;
    total += 1;
  });

  return { total, optionCounts };
}

async function handleWithBlobs(req, rawEventId) {
  const store = getStore({ name: BLOB_STORE_NAME, consistency: 'strong' });

  if (req.method === 'GET') {
    if (!rawEventId || rawEventId === 'all') {
      const summaries = await Promise.all(
        Object.keys(EVENTS).map(async (key) => [key, await readBlobEventSummary(store, Number(key))])
      );
      const all = {};
      summaries.forEach(([key, summary]) => {
        all[key] = availability(Number(key), summary.total, summary.optionCounts);
      });
      return jsonResponse(200, { ok: true, events: all }, METHODS);
    }

    const eventId = Number(rawEventId);
    if (!EVENTS[eventId]) return jsonResponse(400, { ok: false, error: 'Pass a valid eventId.' }, METHODS);
    const summary = await readBlobEventSummary(store, eventId);
    return jsonResponse(200, availability(eventId, summary.total, summary.optionCounts), METHODS);
  }

  const body = await req.json().catch(() => ({}));
  const checked = validate(body);
  if (checked.error) return jsonResponse(400, { ok: false, error: checked.error }, METHODS);

  const summary = await readBlobEventSummary(store, checked.eventId);
  if (summary.total >= checked.event.totalSlots) {
    return jsonResponse(409, { ok: false, error: `All ${checked.event.totalSlots} slots for this event are full.` }, METHODS);
  }

  const reference = makeReference();
  const { result, record } = buildRegistrationResult(checked, summary.total, summary.optionCounts, reference, 'netlify-blobs');
  const emailKey = `event/${checked.eventId}/email/${encodeURIComponent(checked.email)}`;

  const { modified } = await store.setJSON(emailKey, record, { onlyIfNew: true });
  if (!modified) return duplicateEmailResponse();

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
    if (hasNetlifyDatabase()) {
      return await handleWithDatabase(req, rawEventId);
    }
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

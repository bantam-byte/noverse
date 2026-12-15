import crypto from 'node:crypto';

const DEFAULT_SHEET_ID = '1v1NL5teujhx25kKeMEOKDx8nxzalbFrBxSI-U0_YLi0';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const SHEETS_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
const SCOPES = 'https://www.googleapis.com/auth/spreadsheets';

let tokenCache = { value: '', expiresAt: 0 };

/**
 * Read a runtime environment variable via Netlify.env when available, falling back to process.env.
 * @param {string} name
 * @returns {string}
 */
export function getEnv(name) {
  if (typeof Netlify !== 'undefined' && Netlify.env && typeof Netlify.env.get === 'function') {
    const val = Netlify.env.get(name);
    if (val !== undefined) return String(val);
  }
  return process.env[name] != null ? String(process.env[name]) : '';
}

export function cleanText(value, max) {
  const text = String(value == null ? '' : value).trim();
  if (!max) return text;
  return text.replace(/\s+/g, ' ').slice(0, max);
}

export function normalizePrivateKey(raw) {
  let key = String(raw || '').trim();
  if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) {
    key = key.slice(1, -1);
  }
  return key.replace(/\\n/g, '\n');
}

export function hasNetlifyDatabase() {
  return Boolean(getEnv('NETLIFY_DB_URL').trim());
}

export function hasGoogleConfig() {
  return Boolean(getEnv('GOOGLE_SERVICE_ACCOUNT_EMAIL').trim() && normalizePrivateKey(getEnv('GOOGLE_PRIVATE_KEY')));
}

export function sheetId() {
  return getEnv('GOOGLE_SHEET_ID').trim() || DEFAULT_SHEET_ID;
}

export function corsHeaders(methods) {
  return {
    'Access-Control-Allow-Origin': getEnv('SITE_ORIGIN').trim() || '*',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
    'Access-Control-Allow-Methods': methods
  };
}

export function jsonResponse(status, body, methods) {
  return Response.json(body, {
    status,
    headers: {
      ...corsHeaders(methods),
      'Cache-Control': 'no-store'
    }
  });
}

function base64url(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  return buf.toString('base64url');
}

/**
 * Exchange service-account JWT credentials for a cached Google Sheets OAuth2 access token.
 * @returns {Promise<string>}
 */
export async function getGoogleAccessToken() {
  if (tokenCache.value && Date.now() < tokenCache.expiresAt) return tokenCache.value;

  const email = getEnv('GOOGLE_SERVICE_ACCOUNT_EMAIL').trim();
  const key = normalizePrivateKey(getEnv('GOOGLE_PRIVATE_KEY'));
  if (!email || !key) {
    const err = new Error('Google service account is not configured.');
    err.statusCode = 500;
    throw err;
  }

  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64url(JSON.stringify({
    iss: email,
    scope: SCOPES,
    aud: TOKEN_URL,
    iat: now,
    exp: now + 3600
  }));

  let signature;
  try {
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(`${header}.${claim}`);
    signature = signer.sign(key).toString('base64url');
  } catch {
    const err = new Error('GOOGLE_PRIVATE_KEY could not be read. Paste the full private_key value from the service-account JSON.');
    err.statusCode = 500;
    throw err;
  }

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${header}.${claim}.${signature}`
    }).toString()
  });

  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !data.access_token) {
    const detail = data && (data.error_description || data.error) ? ` ${data.error_description || data.error}` : '';
    const err = new Error(`Google authentication failed.${detail}`);
    err.statusCode = 500;
    throw err;
  }

  tokenCache = {
    value: data.access_token,
    expiresAt: Date.now() + Math.max(60, Number(data.expires_in || 3600) - 90) * 1000
  };
  return tokenCache.value;
}

export async function sheetsRequest(path, token, options = {}) {
  const baseUrl = `${SHEETS_BASE}/${encodeURIComponent(sheetId())}${path}`;
  const res = await fetch(baseUrl, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });

  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }

  if (!res.ok) {
    const message = data && data.error && data.error.message
      ? data.error.message
      : `Google Sheets request failed with status ${res.status}.`;
    const err = new Error(message);
    err.statusCode = 502;
    throw err;
  }
  return data || {};
}

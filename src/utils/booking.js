export const FIELD_RULES = {
  name: (v) => v.trim().length >= 2,
  email: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()),
  phone: (v) => v.replace(/\D/g, '').length === 10,
  instagram: (v) => {
    const t = v.trim();
    return t === '' || /^@?[A-Za-z0-9._]{1,30}$/.test(t);
  }
};

export const FIELD_MESSAGES = {
  name: 'Enter your full name.',
  email: 'Enter a valid email address.',
  phone: 'Enter a valid 10-digit phone number.',
  instagram: 'Enter a valid Instagram handle (or leave it blank).'
};

export function validateFields(fields) {
  const errors = {};
  Object.keys(FIELD_RULES).forEach((key) => {
    if (!FIELD_RULES[key](fields[key] || '')) errors[key] = FIELD_MESSAGES[key];
  });
  return errors;
}

export function isValidField(key, value) {
  const rule = FIELD_RULES[key];
  return rule ? rule(value || '') : true;
}

export function makeReference() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  const buf = new Uint8Array(6);
  if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(buf);
  for (let i = 0; i < 6; i++) {
    out += chars[(buf[i] || Math.floor(Math.random() * 256)) % chars.length];
  }
  return 'NVR-' + out;
}

/* Deterministic 25×25 pass matrix derived from a seed. */
export function passMatrix(seed) {
  const N = 25;
  const grid = Array.from({ length: N }, () => new Array(N).fill(0));
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  function rnd() {
    h ^= h << 13; h >>>= 0;
    h ^= h >>> 17;
    h ^= h << 5; h >>>= 0;
    return h / 4294967296;
  }
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) grid[r][c] = rnd() > 0.52 ? 1 : 0;
  }
  function finder(r0, c0) {
    for (let i = -1; i <= 7; i++) {
      for (let j = -1; j <= 7; j++) {
        const rr = r0 + i;
        const cc = c0 + j;
        if (rr < 0 || cc < 0 || rr >= N || cc >= N) continue;
        if (i < 0 || j < 0 || i > 6 || j > 6) { grid[rr][cc] = 0; continue; }
        const edge = i === 0 || i === 6 || j === 0 || j === 6;
        const core = i >= 2 && i <= 4 && j >= 2 && j <= 4;
        grid[rr][cc] = edge || core ? 1 : 0;
      }
    }
  }
  finder(0, 0);
  finder(0, N - 7);
  finder(N - 7, 0);
  for (let i = 8; i < N - 8; i++) {
    grid[6][i] = i % 2 === 0 ? 1 : 0;
    grid[i][6] = i % 2 === 0 ? 1 : 0;
  }
  grid[N - 8][8] = 1;
  return { N, grid };
}

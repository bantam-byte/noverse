/* ─────────────────────────────────────────────────────────────
   NOVERSE — event catalogue + shared formatting helpers
   The same price/slot model must stay in sync with the server-side
   catalogue in netlify/functions/register.js (the server is the
   source of truth for the amount charged).
   ───────────────────────────────────────────────────────────── */

export const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
export const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

export const EARLY_BIRD_SLOTS = 20;
export const TOTAL_SLOTS = 90;

export const CONTACT = {
  phone: '+918951191450',
  display: '+91 895 1191 450',
  instagram: '@noversejam'
};

export function parseDate(iso) {
  const p = iso.split('-').map(Number);
  return new Date(p[0], p[1] - 1, p[2]);
}

export function fmtTime(hhmm) {
  if (!hhmm || typeof hhmm !== 'string' || !hhmm.includes(':')) return '';
  const p = hhmm.split(':').map(Number);
  let h = p[0];
  const m = p[1];
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return h + ':' + String(m).padStart(2, '0') + ' ' + ap;
}

export function fmtDateLong(iso) {
  const d = parseDate(iso);
  return DAYS[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS_LONG[d.getMonth()] + ' ' + d.getFullYear();
}

export function fmtDateShort(iso) {
  const d = parseDate(iso);
  return d.getDate() + ' ' + MONTHS[d.getMonth()].charAt(0) + MONTHS[d.getMonth()].slice(1).toLowerCase() + ' ' + d.getFullYear();
}

export function money(n) {
  return '₹' + Number(n).toLocaleString('en-IN');
}

/* First session start → last session end */
export function timeRange(ev) {
  const first = ev.sessions[0];
  const last = ev.sessions[ev.sessions.length - 1];
  if (!first || !last || !first.start || !last.end) return '';
  return fmtTime(first.start) + ' – ' + fmtTime(last.end);
}

export function sessionDays(ev) {
  const days = (ev.sessions || []).map((s) => s.day).filter(Boolean);
  if (!days.length) return [ev.date];
  return days;
}

export function firstDay(ev) {
  return sessionDays(ev)[0];
}

export function lastDay(ev) {
  const days = sessionDays(ev);
  return days[days.length - 1];
}

export function dateRangeShort(ev) {
  const first = firstDay(ev);
  const last = lastDay(ev);
  if (first === last) return fmtDateShort(first);
  const a = parseDate(first);
  const b = parseDate(last);
  if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) {
    return a.getDate() + '–' + b.getDate() + ' ' + MONTHS[a.getMonth()].charAt(0) + MONTHS[a.getMonth()].slice(1).toLowerCase() + ' ' + a.getFullYear();
  }
  return fmtDateShort(first) + ' – ' + fmtDateShort(last);
}

export function dateRangeLong(ev) {
  const first = firstDay(ev);
  const last = lastDay(ev);
  if (first === last) return fmtDateLong(first);
  return fmtDateLong(first) + ' – ' + fmtDateLong(last);
}

/* ── Slot + price model ────────────────────────────────────────
   Every event has 90 total slots.
   Each booking option (Song 1, Song 2, Both) has its own 20 Early Bird slots.
   ───────────────────────────────────────────────────────────── */

export function earlyBirdSlots(ev) {
  return ev.earlyBirdSlots || EARLY_BIRD_SLOTS;
}

export function totalSlots(ev) {
  return ev.totalSlots || TOTAL_SLOTS;
}

export function hasDouble(ev) {
  return !!(ev.pricing && ev.pricing.double);
}

export function optionKeysFor(ev) {
  const keys = (ev.sessions || []).map((s) => s.id);
  if (hasDouble(ev)) keys.push('both');
  return keys;
}

export function optionKeyFor(ev, sessions) {
  if (!Array.isArray(sessions) || sessions.length === 0) return null;
  if (sessions.length >= 2 && hasDouble(ev)) return 'both';
  return String(sessions[0]);
}

export function optionEnrolled(ev, optionKey) {
  if (ev && ev.optionCounts && Object.prototype.hasOwnProperty.call(ev.optionCounts, optionKey)) {
    return Math.max(0, Number(ev.optionCounts[optionKey] || 0));
  }
  return Math.max(0, Number(ev && ev.enrolled ? ev.enrolled : 0));
}

export function tierForOption(ev, optionKey) {
  const enrolled = optionEnrolled(ev, optionKey);
  const early = earlyBirdSlots(ev);
  if (enrolled < early) {
    const left = early - enrolled;
    return {
      key: 'early',
      label: 'Early Bird',
      enrolled,
      earlyLeft: left,
      note: left + ' of ' + early + ' Early Bird left'
    };
  }
  return {
    key: 'regular',
    label: 'Registration',
    enrolled,
    earlyLeft: 0,
    note: 'After ' + early + ' Early Bird slots'
  };
}

export function tierFor(ev) {
  if (ev && ev.optionCounts) {
    const early = earlyBirdSlots(ev);
    const anyEarly = optionKeysFor(ev).some((key) => optionEnrolled(ev, key) < early);
    if (anyEarly) {
      return { key: 'early', label: 'Early Bird', note: 'First ' + early + ' slots per option' };
    }
    return { key: 'regular', label: 'Registration', note: 'After ' + early + ' Early Bird slots' };
  }

  const enrolled = Number(ev.enrolled || 0);
  const early = earlyBirdSlots(ev);
  if (enrolled < early) {
    return { key: 'early', label: 'Early Bird', note: 'First ' + early + ' slots' };
  }
  return { key: 'regular', label: 'Registration', note: 'Slots ' + (early + 1) + '–' + totalSlots(ev) };
}

export function pricingFor(ev, sessionsOrCount) {
  const optKey = Array.isArray(sessionsOrCount) ? optionKeyFor(ev, sessionsOrCount) : null;
  const count = Array.isArray(sessionsOrCount) ? sessionsOrCount.length : Number(sessionsOrCount || 0);
  const tier = optKey ? tierForOption(ev, optKey) : tierFor(ev);
  const useDouble = count >= 2 && hasDouble(ev);
  const group = useDouble ? ev.pricing.double : ev.pricing.single;
  return {
    plan: useDouble ? 'double' : 'single',
    planLabel: useDouble ? '2 workshops' : '1 workshop',
    optionKey: optKey,
    tier: tier.key,
    label: tier.label,
    note: tier.note,
    amount: Number(group[tier.key] || 0)
  };
}

export function priceOf(ev) {
  if (ev && ev.optionCounts) {
    const early = earlyBirdSlots(ev);
    const singleEarlyOpen = (ev.sessions || []).some((s) => optionEnrolled(ev, s.id) < early);
    return Number(ev.pricing.single[singleEarlyOpen ? 'early' : 'regular'] || 0);
  }
  return pricingFor(ev, 1).amount;
}

export function soldOut(ev) {
  return Number(ev.enrolled || 0) >= totalSlots(ev);
}

export function seatsLeft(ev) {
  return Math.max(0, totalSlots(ev) - Number(ev.enrolled || 0));
}

export function posterSrc(ev) {
  const raw = ev.poster || 'assets/posters/art' + ev.art + '.jpg';
  return '/' + raw.replace(/^\/+/, '');
}

/* ── Events ──────────────────────────────────────────────────── */

export const EVENTS = [
  {
    id: 130,
    code: 'JAM/01',
    title: 'Rajaram — NOVERSE Jam',
    short: 'RAJARAM',
    kicker: 'DANCE BANGALORE · 2 SONGS',
    artist: 'RAJARAM',
    date: '2027-01-09',
    endDate: '2027-01-10',
    venue: 'Dance Bangalore · Bangalore',
    venueShort: 'BANGALORE · INDIA',
    earlyBirdSlots: 20,
    totalSlots: 90,
    enrolled: 0,
    art: 1,
    poster: 'assets/posters/rajaram.jpg',
    rawPoster: true,
    instagram: '@noversejam',
    contactPhone: '+918951191450',
    contactDisplay: '+91 895 1191 450',
    description:
      'NOVERSE lands in Bangalore for two nights with Rajaram. Two songs, two rooms, one chain — Song 01 is Use Your Body, Song 02 is Twist.\n\nBook one workshop or run both. First 20 slots per option get the early bird price; the rest move to registration.',
    pricing: {
      single: { early: 799, regular: 999 },
      double: { early: 1499, regular: 1799 }
    },
    sessions: [
      { id: 's1', name: 'Song 01 — Use Your Body', day: '2027-01-09', start: '18:00', end: '20:00', badge: 'Day One' },
      { id: 's2', name: 'Song 02 — Twist', day: '2027-01-10', start: '18:00', end: '20:00', badge: 'Day Two' }
    ]
  },
  {
    id: 131,
    code: 'JAM/02',
    title: 'Kamalesh — NOVERSE Jam',
    short: 'KAMALESH',
    kicker: 'DANCE BANGALORE · 2 SONGS',
    artist: 'KAMALESH',
    date: '2027-01-30',
    endDate: '2027-01-31',
    venue: 'Dance Bangalore · Bangalore',
    venueShort: 'BANGALORE · INDIA',
    earlyBirdSlots: 20,
    totalSlots: 90,
    enrolled: 0,
    art: 2,
    poster: 'assets/posters/kamalesh.jpg',
    rawPoster: true,
    instagram: '@noversejam',
    contactPhone: '+918951191450',
    contactDisplay: '+91 895 1191 450',
    description:
      'NOVERSE presents Kamalesh (Studio Maya) in Bangalore for two nights at Dance Bangalore — Song 01 is Taal Se Taal Mila, Song 02 is Bananza - Akon.\n\nBook one workshop or run both. First 20 slots per option get the early bird price; the rest move to registration.',
    pricing: {
      single: { early: 799, regular: 999 },
      double: { early: 1499, regular: 1799 }
    },
    sessions: [
      { id: 's1', name: 'Song 01 — Taal Se Taal Mila', day: '2027-01-30', badge: 'Day One' },
      { id: 's2', name: 'Song 02 — Bananza - Akon', day: '2027-01-31', badge: 'Day Two' }
    ]
  },
  {
    id: 132,
    code: 'JAM/03',
    title: 'Tejash — NOVERSE Jam',
    short: 'TEJASH',
    kicker: 'DANCE BANGALORE · 1 SONG',
    artist: 'TEJASH',
    date: '2027-01-16',
    venue: 'Dance Bangalore · Bangalore',
    venueShort: 'BANGALORE · INDIA',
    earlyBirdSlots: 20,
    totalSlots: 90,
    enrolled: 0,
    art: 3,
    poster: 'assets/posters/tejash.jpg',
    rawPoster: true,
    instagram: '@noversejam',
    contactPhone: '+918951191450',
    contactDisplay: '+91 895 1191 450',
    description:
      'NOVERSE presents Tejash Shakthi in Bangalore for a single-song workshop at Dance Bangalore — Konji Pesida Vanaam.\n\nFirst 20 slots get the early bird price (₹799); after 20 + on-spot move to ₹999.',
    pricing: {
      single: { early: 799, regular: 999 }
    },
    sessions: [
      { id: 's1', name: 'Song — Konji Pesida Vanaam', day: '2027-01-16', badge: '1 Song' }
    ]
  }
];

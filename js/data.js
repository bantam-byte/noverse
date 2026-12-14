/* ─────────────────────────────────────────────────────────────
   NOVERSE — events data + tiny shared formatting helpers
   ───────────────────────────────────────────────────────────── */

const NOVERSE_MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const NOVERSE_MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const NOVERSE_DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

const NV_EARLY_BIRD_SLOTS = 20;
const NV_TOTAL_SLOTS = 90;

const NOVERSE_CONTACT = {
  phone: '+918951191450',
  display: '+91 895 1191 450',
  instagram: '@noversejam'
};

function nvParseDate(iso) {
  const p = iso.split('-').map(Number);
  return new Date(p[0], p[1] - 1, p[2]);
}

function nvFmtTime(hhmm) {
  const p = hhmm.split(':').map(Number);
  let h = p[0];
  const m = p[1];
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return h + ':' + String(m).padStart(2, '0') + ' ' + ap;
}

function nvFmtDateLong(iso) {
  const d = nvParseDate(iso);
  return NOVERSE_DAYS[d.getDay()] + ', ' + d.getDate() + ' ' + NOVERSE_MONTHS_LONG[d.getMonth()] + ' ' + d.getFullYear();
}

function nvFmtDateShort(iso) {
  const d = nvParseDate(iso);
  return d.getDate() + ' ' + NOVERSE_MONTHS[d.getMonth()].charAt(0) + NOVERSE_MONTHS[d.getMonth()].slice(1).toLowerCase() + ' ' + d.getFullYear();
}

function nvMoney(n) {
  return '₹' + Number(n).toLocaleString('en-IN');
}

/* First session start → last session end */
function nvTimeRange(ev) {
  const first = ev.sessions[0];
  const last = ev.sessions[ev.sessions.length - 1];
  return nvFmtTime(first.start) + ' – ' + nvFmtTime(last.end);
}

function nvTimeCompact(ev) {
  return nvTimeRange(ev);
}

/* Events can run across more than one day (two songs, two nights). */
function nvSessionDays(ev) {
  const days = (ev.sessions || []).map(function (s) { return s.day; }).filter(Boolean);
  if (!days.length) return [ev.date];
  return days;
}

function nvFirstDay(ev) {
  return nvSessionDays(ev)[0];
}

function nvLastDay(ev) {
  const days = nvSessionDays(ev);
  return days[days.length - 1];
}

function nvDateRangeShort(ev) {
  const first = nvFirstDay(ev);
  const last = nvLastDay(ev);
  if (first === last) return nvFmtDateShort(first);
  const a = nvParseDate(first);
  const b = nvParseDate(last);
  if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) {
    return a.getDate() + '–' + b.getDate() + ' ' + NOVERSE_MONTHS[a.getMonth()].charAt(0) + NOVERSE_MONTHS[a.getMonth()].slice(1).toLowerCase() + ' ' + a.getFullYear();
  }
  return nvFmtDateShort(first) + ' – ' + nvFmtDateShort(last);
}

function nvDateRangeLong(ev) {
  const first = nvFirstDay(ev);
  const last = nvLastDay(ev);
  if (first === last) return nvFmtDateLong(first);
  return nvFmtDateLong(first) + ' – ' + nvFmtDateLong(last);
}

/* ─────────────────────────────────────────────────────────────
   Slot + price model

   Every event has 90 slots.
   Slots 1–20  = Early Bird
   Slots 21–90 = Registration
   ───────────────────────────────────────────────────────────── */

function nvEarlyBirdSlots(ev) {
  return ev.earlyBirdSlots || NV_EARLY_BIRD_SLOTS;
}

function nvTotalSlots(ev) {
  return ev.totalSlots || NV_TOTAL_SLOTS;
}

function nvTier(ev) {
  const enrolled = Number(ev.enrolled || 0);
  const early = nvEarlyBirdSlots(ev);
  if (enrolled < early) {
    return { key: 'early', label: 'Early Bird', note: 'First ' + early + ' slots' };
  }
  return { key: 'regular', label: 'Registration', note: 'Slots ' + (early + 1) + '–' + nvTotalSlots(ev) };
}

function nvPricing(ev, count) {
  const tier = nvTier(ev);
  const hasDouble = !!(ev.pricing && ev.pricing.double);
  const group = count >= 2 && hasDouble ? ev.pricing.double : ev.pricing.single;
  return {
    group: count >= 2 && hasDouble ? 'double' : 'single',
    tier: tier.key,
    label: tier.label,
    note: tier.note,
    amount: Number(group[tier.key] || 0)
  };
}

function nvPrice(ev) {
  return nvPricing(ev, 1).amount;
}

function nvSoldOut(ev) {
  return Number(ev.enrolled || 0) >= nvTotalSlots(ev);
}

function nvSeatsLeft(ev) {
  return Math.max(0, nvTotalSlots(ev) - Number(ev.enrolled || 0));
}

/* Kept for small compatibility spots (grid price, etc.) */
function nvActiveTier(ev) {
  const tier = nvTier(ev);
  return { tier: { price: nvPrice(ev), label: tier.label }, index: tier.key === 'early' ? 0 : 1 };
}

/* ─────────────────────────────────────────────────────────────
   Events
   ───────────────────────────────────────────────────────────── */

const NOVERSE_EVENTS = [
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
    enrolled: 12,
    art: 1,
    poster: 'assets/posters/rajaram.jpg',
    rawPoster: true,
    instagram: '@noversejam',
    contactPhone: '+918951191450',
    contactDisplay: '+91 895 1191 450',
    description:
      'NOVERSE lands in Bangalore for two nights with Rajaram. Two songs, two rooms, one chain — Song 01 is Use Your Body, Song 02 is Twist.\n\nBook one workshop or run both. First 20 slots get the early bird price; the rest move to registration.',
    pricing: {
      single: { early: 799, regular: 999 },
      double: { early: 1499, regular: 1799 }
    },
    sessions: [
      { id: 's1', name: 'Song 01 — Use Your Body', day: '2027-01-09', start: '18:00', end: '21:00', badge: 'Day One' },
      { id: 's2', name: 'Song 02 — Twist', day: '2027-01-10', start: '18:00', end: '21:00', badge: 'Day Two' }
    ]
  },
  {
    id: 131,
    code: 'W/02',
    title: 'Redline — Popping & Locking Intensive',
    short: 'REDLINE',
    kicker: 'POPPING · LOCKING',
    artist: 'VEX',
    date: '2027-01-16',
    venue: 'Noverse Lab · Lower Parel',
    venueShort: 'LOWER PAREL · MUMBAI',
    earlyBirdSlots: 20,
    totalSlots: 90,
    enrolled: 11,
    art: 2,
    instagram: '@vex.pops',
    description:
      'VEX opens up the mechanics behind popping and locking — hits, stops, isolations, wrist-o-rolls and the kind of control that makes every beat land harder.\n\nThree hours, zero fluff. Wear something you can move in and bring a water bottle.',
    pricing: {
      single: { early: 999, regular: 1099 }
    },
    sessions: [
      { id: 's1', name: 'Full Intensive', start: '17:00', end: '20:00' }
    ]
  },
  {
    id: 132,
    code: 'W/03',
    title: 'Midnight Chrome — Heels Choreography',
    short: 'MIDNIGHT CHROME',
    kicker: 'HEELS · CHOREOGRAPHY',
    artist: 'NYX',
    date: '2027-01-23',
    venue: 'Noverse Studio · Bandra West',
    venueShort: 'BANDRA W. · MUMBAI',
    earlyBirdSlots: 20,
    totalSlots: 90,
    enrolled: 19,
    art: 3,
    instagram: '@nyx.heels',
    description:
      'NYX brings the midnight energy: slow, deliberate heels technique, then a full choreography built around control, lines and a little menace.\n\nHeels optional for the first hour, encouraged for the second. Knee pads welcome.',
    pricing: {
      single: { early: 899, regular: 999 }
    },
    sessions: [
      { id: 's1', name: 'Technique + Choreo', start: '19:00', end: '21:00' }
    ]
  },
  {
    id: 133,
    code: 'B/04',
    title: 'Chain Reaction — 2v2 Battle Night',
    short: 'CHAIN REACTION',
    kicker: '2V2 ALL-STYLE BATTLE',
    artist: 'ALL CREWS',
    date: '2027-01-30',
    venue: 'The Yard · Andheri East',
    venueShort: 'ANDHERI E. · MUMBAI',
    earlyBirdSlots: 20,
    totalSlots: 90,
    enrolled: 64,
    art: 4,
    instagram: '@noverse.battles',
    description:
      'Eight crews. One chain. A 2v2 all-style bracket with a live DJ, no pre-made sets and a crowd that decides everything.\n\nDoors 6:00 PM, first battle 6:30 PM. Register your duo or grab a pass at the door.',
    pricing: {
      single: { early: 399, regular: 499 }
    },
    sessions: [
      { id: 's1', name: '2v2 Open Bracket', start: '18:00', end: '22:00' }
    ]
  },
  {
    id: 134,
    code: 'W/05',
    title: 'Liquid Metal — Krump Foundation',
    short: 'LIQUID METAL',
    kicker: 'KRUMP · FOUNDATION',
    artist: 'ROOK',
    date: '2027-02-06',
    venue: 'Noverse Lab · Lower Parel',
    venueShort: 'LOWER PAREL · MUMBAI',
    earlyBirdSlots: 20,
    totalSlots: 90,
    enrolled: 8,
    art: 5,
    instagram: '@rook.krump',
    description:
      'ROOK walks you through the foundation of Krump — stomps, chest pops, arm swings and the discipline that turns raw energy into something clean.\n\nExpect a heavy warm-up, a lab on musicality and a final cypher to close the night.',
    pricing: {
      single: { early: 699, regular: 799 }
    },
    sessions: [
      { id: 's1', name: 'Foundation + Cypher', start: '17:00', end: '19:30' }
    ]
  },
  {
    id: 135,
    code: 'W/06',
    title: 'Neon Ritual — Bollywood Fusion',
    short: 'NEON RITUAL',
    kicker: 'BOLLYWOOD · FUSION',
    artist: 'AARA',
    date: '2027-02-13',
    venue: 'Noverse Studio · Bandra West',
    venueShort: 'BANDRA W. · MUMBAI',
    earlyBirdSlots: 20,
    totalSlots: 90,
    enrolled: 30,
    art: 6,
    instagram: '@aara.flows',
    description:
      'AARA blends desi drama with modern groove — mudras and swagger, thunderous beats and a full Bollywood-fusion routine built to be performed, not just learned.\n\nAll levels welcome. Bring water, a towel and your loudest energy.',
    pricing: {
      single: { early: 799, regular: 899 }
    },
    sessions: [
      { id: 's1', name: 'Full Routine', start: '18:00', end: '20:30' }
    ]
  }
];

/* ─────────────────────────────────────────────────────────────
   Poster markup (shared between the grid and the detail page)
   ───────────────────────────────────────────────────────────── */
function nvPosterHTML(ev) {
  const src = ev.poster || ('assets/posters/art' + ev.art + '.jpg');

  /* Supplied event posters already carry their own type — don't stack ours on top. */
  if (ev.rawPoster) {
    return (
      '<div class="poster poster--raw">' +
        '<img class="poster__art" src="' + src + '" alt="" draggable="false">' +
      '</div>'
    );
  }

  const d = nvParseDate(ev.date);
  const nameClass = ev.artist.length > 9 ? ' is-xlong' : (ev.artist.length > 6 ? ' is-long' : '');
  return (
    '<div class="poster poster--v' + ev.art + '">' +
      '<img class="poster__art" src="' + src + '" alt="" draggable="false">' +
      '<span class="poster__tint"></span>' +
      '<span class="poster__flare"></span>' +
      '<span class="poster__grain"></span>' +
      '<div class="poster__inner">' +
        '<div class="poster__top">' +
          '<span class="poster__brand">NOVERSE</span>' +
          '<span class="poster__code">' + ev.code + '</span>' +
        '</div>' +
        '<div class="poster__center">' +
          '<span class="poster__kicker">' + ev.kicker + '</span>' +
          '<span class="poster__name' + nameClass + '">' + ev.artist + '</span>' +
          '<span class="poster__bar"></span>' +
          '<span class="poster__title">' + ev.short + '</span>' +
        '</div>' +
        '<div class="poster__bottom">' +
          '<span class="poster__day">' + String(d.getDate()).padStart(2, '0') + '<i>' + NOVERSE_MONTHS[d.getMonth()] + ' ’' + String(d.getFullYear()).slice(2) + '</i></span>' +
          '<span class="poster__meta">' + ev.venueShort.replace(' · ', '<br>') + '<br>' + nvTimeCompact(ev) + '</span>' +
        '</div>' +
      '</div>' +
    '</div>'
  );
}

/* Small inline icons */
const NV_ICONS = {
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11Z"/><circle cx="12" cy="10" r="2.6"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8.1 10a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.6 2Z"/></svg>',
  instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.4" cy="6.6" r="1" fill="currentColor" stroke="none"/></svg>',
  whatsapp: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.08-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.45.13-.6.13-.14.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.91-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.03 1.02-1.03 2.48s1.06 2.87 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2-1.41.25-.7.25-1.29.18-1.41-.08-.13-.28-.2-.57-.35m-5.42 7.4h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.89 9.89-9.89 2.64 0 5.12 1.03 6.99 2.9a9.83 9.83 0 0 1 2.89 6.99c0 5.45-4.44 9.89-9.88 9.89m8.41-18.3A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.88 11.88 0 0 0 5.69 1.45c6.55 0 11.89-5.34 11.89-11.9 0-3.17-1.23-6.16-3.48-8.4Z"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  ticket: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9V6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v3a3 3 0 0 0 0 6v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3a3 3 0 0 0 0-6Z"/><path d="M14 5v2M14 11v2M14 17v2"/></svg>'
};

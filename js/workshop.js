/* Workshop detail + registration flow */
(function () {
  const root = document.getElementById('wsMain');
  const params = new URLSearchParams(window.location.search);
  const id = Number(params.get('id'));
  const ev = NOVERSE_EVENTS.find(function (e) { return e.id === id; });

  const API_URL = '/api/register';
  const IS_LOCAL_PREVIEW = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  const IS_STATIC_PREVIEW = IS_LOCAL_PREVIEW && window.location.port === '4173';
  const CONTACT = NOVERSE_CONTACT || { phone: '+918951191450', display: '+91 895 1191 450', instagram: '@noversejam' };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* ── not found ─────────────────────────────────────────── */
  if (!ev) {
    root.innerHTML =
      '<div class="state-center">' +
        '<div style="font-size:42px">⛓️</div>' +
        '<h2>That room is closed</h2>' +
        '<p>This session isn’t on the board anymore. Head back and pick another room.</p>' +
        '<a class="back-link" href="index.html#workshops">← Browse all workshops</a>' +
      '</div>';
    return;
  }

  document.title = ev.title + ' | NOVERSE';
  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) metaDesc.setAttribute('content', ev.description.replace(/\s+/g, ' ').slice(0, 155));

  /* ── helpers ───────────────────────────────────────────── */
  const isMulti = ev.sessions.length > 1;
  const hasDouble = !!(ev.pricing && ev.pricing.double);
  const shareUrl = 'https://wa.me/?text=' + encodeURIComponent(
    ev.title + ' — ' + nvDateRangeShort(ev) + ' · ' + ev.venue + '\n' + window.location.href
  );
  const igUrl = 'https://instagram.com/' + (ev.instagram || CONTACT.instagram).replace('@', '');
  const phoneUrl = 'https://wa.me/' + (ev.contactPhone || CONTACT.phone).replace(/\D/g, '');
  const phoneDisplay = ev.contactDisplay || CONTACT.display;

  const state = {
    sessions: new Set(),
    processing: false,
    total: 0,
    enrolled: Number(ev.enrolled || 0),
    totalSlots: nvTotalSlots(ev),
    earlyBirdSlots: nvEarlyBirdSlots(ev)
  };

  if (!isMulti) state.sessions.add(ev.sessions[0].id);

  function splitTitle(title) {
    const parts = title.split(' — ');
    if (parts.length < 2) return esc(title);
    return esc(parts[0]) + ' — <span class="accent">' + esc(parts.slice(1).join(' — ')) + '</span>';
  }

  function tierInfo() {
    if (state.enrolled < state.earlyBirdSlots) {
      return { key: 'early', label: 'Early Bird', note: 'First ' + state.earlyBirdSlots + ' slots' };
    }
    return { key: 'regular', label: 'Registration', note: 'After ' + state.earlyBirdSlots + ' slots' };
  }

  function planInfo(count) {
    if (count >= 2 && hasDouble) return { key: 'double', label: '2 Workshops' };
    return { key: 'single', label: '1 Workshop' };
  }

  function priceFor(count) {
    const tier = tierInfo();
    const plan = planInfo(count);
    const group = ev.pricing[plan.key] || ev.pricing.single;
    return {
      plan: plan,
      tier: tier,
      amount: Number(group[tier.key] || 0)
    };
  }

  function feeBoardHTML() {
    const plans = [{ key: 'single', label: '1 Workshop', prices: ev.pricing.single }];
    if (hasDouble) plans.push({ key: 'double', label: '2 Workshops', prices: ev.pricing.double });

    const cells = plans.map(function (p) {
      return (
        '<div class="fee-plan-label" data-plan="' + p.key + '">' + esc(p.label) + '</div>' +
        '<div class="fee-cell fee-cell--early" data-plan="' + p.key + '" data-tier="early">' +
          '<span class="fee-cell__price">' + nvMoney(p.prices.early) + '</span>' +
        '</div>' +
        '<div class="fee-cell fee-cell--regular" data-plan="' + p.key + '" data-tier="regular">' +
          '<span class="fee-cell__price">' + nvMoney(p.prices.regular) + '</span>' +
        '</div>'
      );
    }).join('');

    return (
      '<div class="fee-board" aria-label="Workshop fees">' +
        '<div class="fee-board__head">' +
          '<span class="fee-board__title">Workshop Fees</span>' +
          '<span class="fee-board__rule"></span>' +
        '</div>' +
        '<div class="fee-board__grid">' +
          '<div class="fee-board__corner" aria-hidden="true"></div>' +
          '<div class="fee-col-head" data-tier="early">' +
            '<span class="fee-col-head__label">Early Bird</span>' +
            '<span class="fee-col-head__note">First ' + state.earlyBirdSlots + ' slots</span>' +
          '</div>' +
          '<div class="fee-col-head" data-tier="regular">' +
            '<span class="fee-col-head__label">Registration</span>' +
            '<span class="fee-col-head__note">After ' + state.earlyBirdSlots + ' slots</span>' +
          '</div>' +
          cells +
        '</div>' +
        '<p class="fee-board__note">First ' + state.earlyBirdSlots + ' slots are Early Bird. Remaining slots up to ' + state.totalSlots + ' are Registration.</p>' +
      '</div>'
    );
  }

  function sessionsHTML() {
    if (!isMulti) return '';
    const list = ev.sessions.map(function (s) {
      const sessionDate = s.day ? nvFmtDateShort(s.day) : nvFmtDateShort(ev.date);
      return (
        '<label class="session-option" data-session="' + s.id + '">' +
          '<input type="checkbox" value="' + s.id + '" />' +
          '<span class="session-option__box"></span>' +
          '<span class="session-option__body">' +
            '<span class="session-option__name">' + esc(s.name) +
              (s.badge ? '<span class="session-option__badge">' + esc(s.badge) + '</span>' : '') +
            '</span>' +
            '<span class="session-option__meta">' +
              '<span class="session-option__time">' + NV_ICONS.calendar + sessionDate + '</span>' +
              '<span class="session-option__time">' + NV_ICONS.clock + nvFmtTime(s.start) + ' – ' + nvFmtTime(s.end) + '</span>' +
            '</span>' +
          '</span>' +
        '</label>'
      );
    }).join('');

    return (
      '<div class="sessions">' +
        '<div class="section-label">Choose your workshop(s) <span>Select one or both</span></div>' +
        '<div class="session-list" id="sessionList">' + list + '</div>' +
        '<button type="button" class="select-all" id="selectAllSessions">Select both workshops</button>' +
        '<div class="hint-text" id="sessionPriceHint">One workshop is ' + nvMoney(ev.pricing.single[tierInfo().key]) + ' · Both workshops are ' +
          nvMoney((ev.pricing.double || ev.pricing.single)[tierInfo().key]) + ' at your current tier.</div>' +
      '</div>'
    );
  }

  function render() {
    root.innerHTML =
      '<div class="ws-hero">' +
        '<div class="ws-poster">' + nvPosterHTML(ev) + '</div>' +
        '<h1 class="ws-title">' + splitTitle(ev.title) + '</h1>' +
        '<p class="ws-desc">' + esc(ev.description) + '</p>' +
        '<div class="ws-details">' +
          '<span class="detail-item">' + NV_ICONS.calendar + nvDateRangeLong(ev) + '</span>' +
          '<span class="detail-item">' + NV_ICONS.clock + nvTimeRange(ev) + '</span>' +
          '<span class="detail-item">' + NV_ICONS.pin + esc(ev.venue) + '</span>' +
          '<a class="detail-item" href="' + igUrl + '" target="_blank" rel="noopener">' + NV_ICONS.instagram + esc(ev.instagram || CONTACT.instagram) + '</a>' +
          '<a class="detail-item" href="tel:' + esc(phoneUrl.replace('https://wa.me/', '')) + '">' + NV_ICONS.phone + esc(phoneDisplay) + '</a>' +
          '<a class="detail-item is-wa" href="' + shareUrl + '" target="_blank" rel="noopener">' + NV_ICONS.whatsapp + 'Share with a friend</a>' +
        '</div>' +
      '</div>' +

      '<div class="booking-card" id="bookingCard">' +
        '<form id="bookingForm" novalidate>' +
          '<div class="hp-field" aria-hidden="true">' +
            '<label for="bkWebsite">Website</label>' +
            '<input id="bkWebsite" name="website" type="text" tabindex="-1" autocomplete="off" />' +
          '</div>' +

          '<div class="form-group" data-field="name">' +
            '<label for="bkName">Full Name</label>' +
            '<input class="form-control" id="bkName" type="text" placeholder="Full name (e.g. John Doe)" autocomplete="name" maxlength="80" />' +
            '<div class="field-error">Enter your full name.</div>' +
          '</div>' +
          '<div class="form-group" data-field="email">' +
            '<label for="bkEmail">Email Address</label>' +
            '<input class="form-control" id="bkEmail" type="email" placeholder="Enter your email" autocomplete="email" maxlength="120" inputmode="email" />' +
            '<div class="field-error">Enter a valid email address.</div>' +
          '</div>' +
          '<div class="form-group" data-field="phone">' +
            '<label for="bkPhone">Phone Number <span class="optional">10 digits</span></label>' +
            '<input class="form-control" id="bkPhone" type="tel" placeholder="10-digit mobile number" autocomplete="tel" inputmode="numeric" maxlength="10" />' +
            '<div class="field-error">Enter a valid 10-digit phone number.</div>' +
          '</div>' +
          '<div class="form-group" data-field="instagram">' +
            '<label for="bkInstagram">Instagram Handle <span class="optional">Optional</span></label>' +
            '<input class="form-control" id="bkInstagram" type="text" placeholder="@yourhandle" autocomplete="off" maxlength="60" autocapitalize="none" spellcheck="false" />' +
            '<div class="field-error">Enter a valid Instagram handle (or leave it blank).</div>' +
          '</div>' +

          sessionsHTML() +
          feeBoardHTML() +

          '<div class="tc-container">' +
            '<div class="tc-quickglance">' +
              '<span>⏰ Arrive 15 min early</span>' +
              '<span>🎒 Bag storage provided</span>' +
              '<span>👟 Clean shoes required</span>' +
              '<span>🚫 No refunds</span>' +
            '</div>' +
            '<div class="tc-title">Terms &amp; Conditions</div>' +
            '<div class="tc-box">' +
              '<p class="tc-highlight">• <strong>No refunds, transfers, or adjustments</strong> once a booking is confirmed — under any circumstances.</p>' +
              '<p>• Kindly carry a valid government-issued photo ID (Aadhaar / Passport / Voter ID / Driving License) for verification.</p>' +
              '<p>• We follow a strict clean-space policy. Please carry a clean pair of shoes to change into at the designated footwear area.</p>' +
              '<p>• Please bring your own water bottle and towel for comfort and hydration.</p>' +
              '<p>• We request everyone to respect the space, the teachers, and fellow movers.</p>' +
              '<p>✨ By proceeding with the registration, you agree to the above terms.</p>' +
            '</div>' +
            '<label class="tc-check-container">' +
              '<input type="checkbox" id="tcCheck" />' +
              '<span>I accept the Terms &amp; Conditions</span>' +
            '</label>' +
          '</div>' +

          '<div class="price-section">' +
            '<div class="section-label">Your registration <span id="planSummary">Select a workshop</span></div>' +
            '<div class="price-breakdown" id="priceBreakdown">' +
              '<div class="breakdown-row"><span id="bdPlanLabel"></span><span id="bdRate"></span></div>' +
              '<div class="breakdown-row is-total"><span>Total</span><span id="bdTotal"></span></div>' +
            '</div>' +
            '<div class="total-display">' +
              '<div>' +
                '<div class="total-display__label">Amount payable</div>' +
                '<div class="total-note" id="totalNote">First ' + state.earlyBirdSlots + ' slots get Early Bird pricing</div>' +
              '</div>' +
              '<div class="total-display__amount" id="totalAmount">₹0</div>' +
            '</div>' +
            '<div class="form-status" id="formStatus" role="alert" aria-live="assertive"></div>' +
            '<button class="pay-btn" id="payBtn" type="submit" disabled>Reserve My Spot</button>' +
            '<div class="pay-note">No payment is collected on this page. We’ll confirm your slot on WhatsApp and share payment details.</div>' +
            '<div class="reward-note">🔗 Stick around after the session — the NOVERSE after-party is real.</div>' +
          '</div>' +
        '</form>' +
      '</div>' +

      '<div class="success" id="successView" aria-live="polite"></div>' +

      '<section class="ws-more" aria-labelledby="moreTitle">' +
        '<div class="ws-more__eyebrow">More to explore</div>' +
        '<h2 class="ws-more__title" id="moreTitle">Other upcoming sessions</h2>' +
        '<div class="ws-more__grid">' +
          NOVERSE_EVENTS.filter(function (e) { return e.id !== ev.id; }).slice(0, 3).map(function (o) {
            return (
              '<a class="compact-card" href="workshop.html?id=' + o.id + '">' +
                '<div class="compact-card__poster">' + nvPosterHTML(o) + '</div>' +
                '<div class="compact-card__title">' + esc(o.title) + '</div>' +
                '<div class="compact-card__meta">' +
                  '<span>' + nvDateRangeShort(o) + '</span>' +
                  '<span class="price-badge">' + nvMoney(nvPrice(o)) + '</span>' +
                '</div>' +
              '</a>'
            );
          }).join('') +
        '</div>' +
      '</section>';
  }

  /* ── deterministic pseudo-QR ticket pass ───────────────── */
  function makeQR(seed) {
    const N = 25;
    const g = [];
    for (let r = 0; r < N; r++) g.push(new Array(N).fill(0));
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
      for (let c = 0; c < N; c++) g[r][c] = rnd() > 0.52 ? 1 : 0;
    }
    function finder(r0, c0) {
      for (let i = -1; i <= 7; i++) {
        for (let j = -1; j <= 7; j++) {
          const rr = r0 + i, cc = c0 + j;
          if (rr < 0 || cc < 0 || rr >= N || cc >= N) continue;
          if (i < 0 || j < 0 || i > 6 || j > 6) { g[rr][cc] = 0; continue; }
          const edge = i === 0 || i === 6 || j === 0 || j === 6;
          const core = i >= 2 && i <= 4 && j >= 2 && j <= 4;
          g[rr][cc] = (edge || core) ? 1 : 0;
        }
      }
    }
    finder(0, 0);
    finder(0, N - 7);
    finder(N - 7, 0);
    for (let i = 8; i < N - 8; i++) {
      g[6][i] = i % 2 === 0 ? 1 : 0;
      g[i][6] = i % 2 === 0 ? 1 : 0;
    }
    g[N - 8][8] = 1;
    let rects = '';
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (g[r][c]) rects += '<rect x="' + (c + 2) + '" y="' + (r + 2) + '" width="1" height="1"/>';
      }
    }
    return '<svg viewBox="0 0 ' + (N + 4) + ' ' + (N + 4) + '" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges" role="img" aria-label="Your registration pass">' +
      '<rect width="' + (N + 4) + '" height="' + (N + 4) + '" fill="#ffffff"/>' +
      '<g fill="#0d0405">' + rects + '</g></svg>';
  }

  function makeRef() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    const buf = new Uint8Array(6);
    if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(buf);
    for (let i = 0; i < 6; i++) {
      out += chars[(buf[i] || Math.floor(Math.random() * 256)) % chars.length];
    }
    return 'NVR-' + out;
  }

  /* ── bind booking flow ─────────────────────────────────── */
  render();

  const form = document.getElementById('bookingForm');
  const bookingCard = document.getElementById('bookingCard');
  const successView = document.getElementById('successView');
  const payBtn = document.getElementById('payBtn');
  const totalAmount = document.getElementById('totalAmount');
  const totalNote = document.getElementById('totalNote');
  const tcCheck = document.getElementById('tcCheck');
  const selectAllBtn = document.getElementById('selectAllSessions');
  const formStatus = document.getElementById('formStatus');
  const honeypot = document.getElementById('bkWebsite');

  function selectedSessions() {
    return ev.sessions.filter(function (s) { return state.sessions.has(s.id); });
  }

  function selectedRange(sel) {
    if (!sel.length) return nvTimeRange(ev);
    return nvFmtTime(sel[0].start) + ' – ' + nvFmtTime(sel[sel.length - 1].end);
  }

  function fieldVal(id) {
    const el = document.getElementById(id);
    return el ? el.value.trim() : '';
  }

  const rules = {
    bkName: function (v) { return v.trim().length >= 2; },
    bkEmail: function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()); },
    bkPhone: function (v) { return v.replace(/\D/g, '').length === 10; },
    bkInstagram: function (v) {
      const t = v.trim();
      return t === '' || /^@?[A-Za-z0-9._]{1,30}$/.test(t);
    }
  };

  function formOk() {
    return Object.keys(rules).every(function (id) { return rules[id](fieldVal(id)); });
  }

  function canReserve() {
    return state.sessions.size > 0 && formOk() && tcCheck.checked && !state.processing && state.enrolled < state.totalSlots;
  }

  function setStatus(message, kind) {
    if (!formStatus) return;
    formStatus.textContent = message || '';
    formStatus.className = 'form-status' + (message ? ' is-visible' : '') + (kind ? ' is-' + kind : '');
  }

  function refresh() {
    const sel = selectedSessions();
    const count = sel.length;
    const info = priceFor(count || 1);
    const total = count > 0 ? info.amount : 0;
    state.total = total;

    document.querySelectorAll('.session-option').forEach(function (el) {
      el.classList.toggle('is-checked', state.sessions.has(el.dataset.session));
    });

    if (selectAllBtn) {
      const all = state.sessions.size === ev.sessions.length;
      selectAllBtn.textContent = all ? 'Clear selection' : (ev.sessions.length === 2 ? 'Select both workshops' : 'Select all sessions');
    }

    /* Fee board highlights: chosen plan row + active pricing tier column */
    const selectedPlan = count > 0 ? planInfo(count).key : null;
    const tier = tierInfo();
    document.querySelectorAll('.fee-cell').forEach(function (cell) {
      cell.classList.toggle('is-active', cell.dataset.plan === selectedPlan && cell.dataset.tier === tier.key);
    });
    document.querySelectorAll('.fee-plan-label').forEach(function (label) {
      label.classList.toggle('is-active', label.dataset.plan === selectedPlan);
    });
    document.querySelectorAll('.fee-col-head').forEach(function (head) {
      head.classList.toggle('is-active', head.dataset.tier === tier.key);
    });

    const summary = document.getElementById('planSummary');
    const bd = document.getElementById('priceBreakdown');
    if (bd) bd.classList.toggle('is-visible', count > 0);

    if (count > 0) {
      const planLabel = count >= 2 && hasDouble ? '2 workshops' : '1 workshop';
      if (summary) summary.textContent = planLabel + ' · ' + tier.label;
      document.getElementById('bdPlanLabel').textContent = planLabel + ' — ' + tier.label + ' (' + tier.note + ')';
      document.getElementById('bdRate').textContent = nvMoney(total);
      document.getElementById('bdTotal').textContent = nvMoney(total);
    } else if (summary) {
      summary.textContent = 'Select a workshop';
    }

    totalAmount.textContent = nvMoney(total);
    if (totalNote) {
      totalNote.textContent = state.enrolled >= state.totalSlots
        ? 'All ' + state.totalSlots + ' slots are full'
        : tier.label + ' · ' + tier.note;
    }
    const priceHint = document.getElementById('sessionPriceHint');
    if (priceHint) {
      priceHint.textContent = 'One workshop is ' + nvMoney(ev.pricing.single[tier.key]) + ' · Both workshops are ' +
        nvMoney((ev.pricing.double || ev.pricing.single)[tier.key]) + ' at your current tier.';
    }

    const soldOut = state.enrolled >= state.totalSlots;
    payBtn.disabled = !canReserve();
    if (state.processing) {
      payBtn.textContent = 'Saving your spot…';
    } else if (soldOut) {
      payBtn.textContent = 'Sold Out';
    } else if (count === 0) {
      payBtn.textContent = 'Select at least one workshop';
    } else {
      payBtn.textContent = 'Reserve My Spot · ' + nvMoney(total);
    }
  }

  /* sessions */
  if (isMulti) {
    document.querySelectorAll('.session-option input').forEach(function (inp) {
      inp.addEventListener('change', function () {
        if (inp.checked) state.sessions.add(inp.value);
        else state.sessions.delete(inp.value);
        setStatus('');
        refresh();
      });
    });
    selectAllBtn.addEventListener('click', function () {
      const all = state.sessions.size === ev.sessions.length;
      state.sessions.clear();
      if (!all) ev.sessions.forEach(function (s) { state.sessions.add(s.id); });
      document.querySelectorAll('.session-option input').forEach(function (inp) {
        inp.checked = state.sessions.has(inp.value);
      });
      setStatus('');
      refresh();
    });
  }
  refresh();

  /* inputs */
  const phoneInput = document.getElementById('bkPhone');
  phoneInput.addEventListener('input', function () {
    phoneInput.value = phoneInput.value.replace(/[^0-9]/g, '').slice(0, 10);
  });

  const igInput = document.getElementById('bkInstagram');
  igInput.addEventListener('blur', function () {
    const v = igInput.value.trim();
    if (v && v.charAt(0) !== '@') igInput.value = '@' + v.replace(/^@+/, '');
  });

  Object.keys(rules).forEach(function (id) {
    const el = document.getElementById(id);
    const group = el.closest('.form-group');
    el.addEventListener('blur', function () {
      const v = el.value.trim();
      const ok = rules[id](v);
      if (v === '' && id !== 'bkInstagram') group.classList.remove('has-error');
      else {
        group.classList.toggle('has-error', !ok);
        el.classList.toggle('is-invalid', !ok);
      }
    });
    el.addEventListener('input', function () {
      const v = el.value.trim();
      const ok = rules[id](v);
      if (ok) { group.classList.remove('has-error'); el.classList.remove('is-invalid'); }
      refresh();
    });
  });

  tcCheck.addEventListener('change', function () { setStatus(''); refresh(); });

  /* submit */
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (state.processing) return;
    setStatus('');

    const invalid = [];
    Object.keys(rules).forEach(function (id) {
      const el = document.getElementById(id);
      const ok = rules[id](el.value);
      el.closest('.form-group').classList.toggle('has-error', !ok);
      el.classList.toggle('is-invalid', !ok);
      if (!ok) invalid.push(el);
    });
    if (invalid.length) {
      invalid[0].focus();
      return;
    }
    if (state.sessions.size === 0) {
      setStatus('Select at least one workshop to continue.', 'error');
      const firstSession = document.querySelector('.session-option input');
      if (firstSession) firstSession.focus();
      return;
    }
    if (!tcCheck.checked) {
      setStatus('Please accept the Terms & Conditions to continue.', 'error');
      tcCheck.focus();
      return;
    }
    if (state.enrolled >= state.totalSlots) {
      setStatus('All slots for this event are full.', 'error');
      refresh();
      return;
    }

    state.processing = true;
    refresh();
    submitRegistration();
  });

  function showLocalPreviewSaved() {
    completeBooking({
      reference: makeRef(),
      tier: tierInfo().label,
      amount: state.total,
      enrolled: state.enrolled + 1,
      localDemo: true
    });
  }

  async function submitRegistration() {
    const sel = selectedSessions();
    const payload = {
      eventId: ev.id,
      name: fieldVal('bkName'),
      email: fieldVal('bkEmail'),
      phone: fieldVal('bkPhone'),
      instagram: fieldVal('bkInstagram'),
      sessions: sel.map(function (s) { return s.id; }),
      termsAccepted: tcCheck.checked,
      website: honeypot ? honeypot.value : ''
    };

    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(payload)
      });

      /* Static local preview has no Netlify Functions; keep local testing possible. */
      if (res.status === 404 && IS_LOCAL_PREVIEW) {
        showLocalPreviewSaved();
        return;
      }

      let data = null;
      try { data = await res.json(); } catch (err) { data = null; }

      if (!res.ok || !data || !data.ok) {
        const detail = data && (data.error || data.message);
        throw new Error(detail || 'We could not save your registration right now.');
      }

      completeBooking(data);
    } catch (err) {
      state.processing = false;
      refresh();
      const message = (err && err.message) ? err.message : 'We could not save your registration right now.';
      const suffix = /whatsapp/i.test(message) ? '' : ' Please try again, or WhatsApp us at ' + phoneDisplay + '.';
      setStatus(message + suffix, 'error');
    }
  }

  function completeBooking(data) {
    const sel = selectedSessions();
    const total = Number(data.amount != null ? data.amount : state.total);
    const ref = data.reference || makeRef();
    const tierLabel = data.label || tierInfo().label;
    const pass = makeQR(ref + '|' + ev.id + '|' + sel.map(function (s) { return s.id; }).join(',') + '|' + total);
    const name = fieldVal('bkName');
    const firstName = name.split(/\s+/)[0] || 'Dancer';
    const phone = fieldVal('bkPhone');
    const localDemo = !!data.localDemo;

    state.enrolled = Number(data.enrolled != null ? data.enrolled : state.enrolled + 1);

    successView.innerHTML =
      '<div class="success__icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></div>' +
      '<h3>Spot reserved, ' + esc(firstName) + '.</h3>' +
      (localDemo
        ? '<p><strong>Local preview only:</strong> this registration was not sent to Google Sheets. Once the Netlify function is connected, it will be stored automatically.</p>'
        : '<p>Your registration is saved with the NOVERSE team. We’ll message you on WhatsApp at <strong>+91 ' + esc(phone) + '</strong> with payment details to confirm your seat.</p>') +
      '<div class="qr-frame">' + pass + '</div>' +
      '<div class="success__ref">Reference ' + esc(ref) + '</div>' +
      '<div class="success__ticket">' +
        '<div class="success__ticket-row"><span>Event</span><span>' + esc(ev.title) + '</span></div>' +
        '<div class="success__ticket-row"><span>Sessions</span><span>' + esc(sel.map(function (s) { return s.name; }).join(' + ')) + '</span></div>' +
        '<div class="success__ticket-row"><span>Date</span><span>' + nvDateRangeLong(ev) + '</span></div>' +
        '<div class="success__ticket-row"><span>Time</span><span>' + selectedRange(sel) + '</span></div>' +
        '<div class="success__ticket-row"><span>Venue</span><span>' + esc(ev.venue) + '</span></div>' +
        '<div class="success__ticket-row"><span>Tier</span><span>' + esc(tierLabel) + '</span></div>' +
        '<div class="success__ticket-row"><span>Amount</span><span>' + nvMoney(total) + '</span></div>' +
        '<div class="success__ticket-row"><span>Payment</span><span>' + (localDemo ? 'Not collected (preview)' : 'Pending confirmation') + '</span></div>' +
      '</div>' +
      '<div class="success__next">Keep this reference. We’ll use it when confirming your payment and entry pass on WhatsApp.</div>' +
      '<div class="success__actions">' +
        '<a class="success__btn" href="index.html#workshops">Back to all workshops</a>' +
        '<button type="button" class="success__btn is-ghost" id="bookAgain">Book another spot</button>' +
      '</div>';

    state.processing = false;
    setStatus('');
    bookingCard.style.display = 'none';
    successView.classList.add('is-visible');
    successView.style.scrollMarginTop = '18px';
    successView.scrollIntoView({ behavior: 'smooth', block: 'start' });

    const again = document.getElementById('bookAgain');
    if (again) {
      again.addEventListener('click', function () {
        successView.classList.remove('is-visible');
        bookingCard.style.display = '';
        form.reset();
        state.sessions.clear();
        if (!isMulti) state.sessions.add(ev.sessions[0].id);
        document.querySelectorAll('.form-group.has-error').forEach(function (g) { g.classList.remove('has-error'); });
        document.querySelectorAll('.form-control.is-invalid').forEach(function (el) { el.classList.remove('is-invalid'); });
        setStatus('');
        refresh();
        bookingCard.style.scrollMarginTop = '18px';
        bookingCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }

  /* Pull live slot count / active tier from the Sheets-backed function when available. */
  async function syncAvailability() {
    if (IS_STATIC_PREVIEW) return;
    try {
      const res = await fetch(API_URL + '?eventId=' + encodeURIComponent(ev.id), {
        headers: { 'Accept': 'application/json' },
        cache: 'no-store'
      });
      if (!res.ok || res.status === 404) return;
      const data = await res.json();
      if (data && data.ok && typeof data.enrolled === 'number') {
        state.enrolled = data.enrolled;
        state.earlyBirdSlots = Number(data.earlyBirdSlots || state.earlyBirdSlots);
        state.totalSlots = Number(data.totalSlots || state.totalSlots);
        refresh();
      }
    } catch (err) {
      /* Offline / static preview: keep local data. */
    }
  }

  syncAvailability();
})();

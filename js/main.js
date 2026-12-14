/* Loading screen → workshops grid */
(function () {
  const body = document.body;
  const home = document.getElementById('home');
  const gridScreen = document.getElementById('gridScreen');
  const eventsGrid = document.getElementById('eventsGrid');

  const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const LOAD_MS = prefersReducedMotion ? 900 : 2400;
  const IS_STATIC_PREVIEW = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
    window.location.port === '4173';

  let autoTimer = null;
  let hideTimer = null;

  function eventCardHTML(ev, i) {
    const tier = nvTier(ev);
    const soldOut = nvSoldOut(ev);

    return (
      '<article class="event-card" data-event-id="' + ev.id + '" style="--i:' + i + '">' +
        '<a class="event-card__link" href="workshop.html?id=' + ev.id + '">' +
          '<div class="event-card__poster" aria-hidden="true">' +
            nvPosterHTML(ev) +
            '<span class="book-pill">Book now ' + NV_ICONS.arrow + '</span>' +
          '</div>' +
          '<div class="event-card__info">' +
            '<h2 class="event-card__title" id="evt-title-' + ev.id + '">' + ev.title + '</h2>' +
            '<div class="event-card__meta">' +
              '<span class="meta-item">' + NV_ICONS.calendar + nvDateRangeShort(ev) + '</span>' +
              '<span class="meta-item">' + NV_ICONS.clock + nvTimeRange(ev) + '</span>' +
            '</div>' +
            '<div class="event-card__foot">' +
              '<span class="price-badge">' + nvMoney(nvPrice(ev)) + '</span>' +
              '<span class="tier-note' + (tier.key === 'early' ? ' is-early' : '') + '">' +
                (soldOut ? 'Sold out' : tier.label) +
              '</span>' +
            '</div>' +
          '</div>' +
        '</a>' +
      '</article>'
    );
  }

  function renderGrid() {
    eventsGrid.innerHTML = NOVERSE_EVENTS.map(eventCardHTML).join('');
  }

  function updateCardPricing() {
    NOVERSE_EVENTS.forEach(function (ev) {
      const card = eventsGrid.querySelector('[data-event-id="' + ev.id + '"]');
      if (!card) return;
      const tier = nvTier(ev);
      const soldOut = nvSoldOut(ev);
      const price = card.querySelector('.price-badge');
      const note = card.querySelector('.tier-note');
      if (price) price.textContent = nvMoney(nvPrice(ev));
      if (note) {
        note.textContent = soldOut ? 'Sold out' : tier.label;
        note.classList.toggle('is-early', tier.key === 'early');
      }
    });
  }

  /* Optional live counts from the Sheets-backed function. Fails silently on
     plain static hosting / local preview and keeps the seeded numbers. */
  async function syncLiveCounts() {
    if (IS_STATIC_PREVIEW) return;
    try {
      const res = await fetch('/api/register', {
        headers: { 'Accept': 'application/json' },
        cache: 'no-store'
      });
      if (!res.ok) return;
      const data = await res.json();
      if (!data || !data.events) return;
      NOVERSE_EVENTS.forEach(function (ev) {
        const live = data.events[ev.id];
        if (live && typeof live.enrolled === 'number') ev.enrolled = live.enrolled;
      });
      updateCardPricing();
    } catch (err) {
      /* Static preview. */
    }
  }

  function showGrid(instant) {
    clearTimeout(autoTimer);
    clearTimeout(hideTimer);
    if (!eventsGrid.dataset.ready) {
      renderGrid();
      eventsGrid.dataset.ready = '1';
      syncLiveCounts();
    }
    gridScreen.hidden = false;
    body.classList.add('is-grid');
    window.scrollTo(0, 0);
    if (instant) {
      gridScreen.classList.add('is-visible');
    } else {
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          gridScreen.classList.add('is-visible');
        });
      });
    }
  }

  function showLoading() {
    body.classList.remove('is-grid');
    gridScreen.classList.remove('is-visible');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(function () {
      if (!body.classList.contains('is-grid')) gridScreen.hidden = true;
    }, 520);
    window.scrollTo(0, 0);
  }

  function enterGrid() {
    clearTimeout(autoTimer);
    if (window.location.hash !== '#workshops') {
      history.replaceState(null, '', window.location.pathname + window.location.search + '#workshops');
    }
    showGrid(false);
  }

  function scheduleEnter() {
    clearTimeout(autoTimer);
    autoTimer = setTimeout(enterGrid, LOAD_MS);
  }

  function syncFromHash(instant) {
    if (window.location.hash === '#workshops') {
      showGrid(instant);
    } else {
      showLoading();
      scheduleEnter();
    }
  }

  window.addEventListener('hashchange', function () { syncFromHash(false); });

  // subtle red spotlight that follows the pointer on the loading screen
  if (home && window.matchMedia('(pointer:fine)').matches) {
    home.addEventListener('pointermove', function (e) {
      const r = home.getBoundingClientRect();
      home.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100) + '%');
      home.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100) + '%');
    });
  }

  syncFromHash(true);
})();

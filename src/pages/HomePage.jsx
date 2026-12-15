import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useLocation, useNavigate } from 'react-router-dom';
import { fetchLiveCounts, selectEvents } from '../store/eventsSlice';
import { markIntroSeen } from '../store/uiSlice';
import Background from '../components/Background';
import EventCard from '../components/EventCard';

const HOME_TITLE = 'NOVERSE JAM — Dance Workshops · Bangalore';
const HOME_DESCRIPTION = 'NOVERSE JAM — two dance workshops with Rajaram at Dance Bangalore, 9–10 January 2027. First 20 slots are Early Bird.';

export default function HomePage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const events = useSelector(selectEvents);
  const introSeen = useSelector((state) => state.ui.introSeen);

  const prefersReduced = useRef(
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  ).current;
  const loadMs = prefersReduced ? 900 : 2400;

  const hashTarget = location.hash === '#workshops';
  const [isGrid, setIsGrid] = useState(introSeen || hashTarget);
  const [gridVisible, setGridVisible] = useState(false);
  const homeRef = useRef(null);

  /* Keep the document body scoped to the home page while this route is
     mounted (the App shell manages page-home / page-workshop). */
  useLayoutEffect(() => {
    document.body.classList.toggle('is-grid', isGrid);
    return () => document.body.classList.remove('is-grid');
  }, [isGrid]);

  /* Automatic loading-screen → grid transition. The mark is not clickable. */
  useEffect(() => {
    if (isGrid) return undefined;
    const timer = setTimeout(() => {
      dispatch(markIntroSeen());
      setIsGrid(true);
    }, loadMs);
    return () => clearTimeout(timer);
  }, [dispatch, isGrid, loadMs]);

  /* Deep link / back link straight to the grid skips the intro. */
  useEffect(() => {
    if (location.hash === '#workshops' && !isGrid) {
      dispatch(markIntroSeen());
      setIsGrid(true);
    }
  }, [dispatch, isGrid, location.hash]);

  /* Set the grid hash once, so refreshing or sharing keeps the grid view. */
  useEffect(() => {
    if (!isGrid) return;
    window.scrollTo(0, 0);
    if (location.hash !== '#workshops') {
      navigate({ pathname: '/', hash: '#workshops' }, { replace: true });
    }
    dispatch(fetchLiveCounts());
  }, [dispatch, isGrid, location.hash, navigate]);

  /* Animate the grid in after the overlay begins fading. */
  useEffect(() => {
    if (!isGrid) {
      setGridVisible(false);
      return undefined;
    }
    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setGridVisible(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [isGrid]);

  useEffect(() => {
    document.title = HOME_TITLE;
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute('content', HOME_DESCRIPTION);
  }, []);

  function handlePointerMove(e) {
    const home = homeRef.current;
    if (!home) return;
    const rect = home.getBoundingClientRect();
    home.style.setProperty('--mx', ((e.clientX - rect.left) / rect.width) * 100 + '%');
    home.style.setProperty('--my', ((e.clientY - rect.top) / rect.height) * 100 + '%');
  }

  return (
    <>
      <Background />

      <main>
        <div
          className="home"
          id="home"
          ref={homeRef}
          role="status"
          aria-live="polite"
          aria-label="Loading NOVERSE workshops"
          onPointerMove={handlePointerMove}
        >
          <div className="home__mark">
            <img src="/assets/logo.png" alt="NOVERSE" draggable="false" />
          </div>
          <p className="home__tagline">No Boundaries, No Limits</p>
          <div className="home__loader" aria-hidden="true"><span /></div>
        </div>

        {isGrid && (
          <section
            className={'grid-screen' + (gridVisible ? ' is-visible' : '')}
            id="gridScreen"
            aria-labelledby="gridTitle"
          >
            <div className="grid-wrap">
              <header className="grid-head">
                <div className="grid-eyebrow"><span className="dot" /> Upcoming · 2026 / 27</div>
                <h1 className="grid-title" id="gridTitle">
                  <span className="grid-title__out">Workshops</span>
                  <span className="grid-title__fill">&amp; Battles</span>
                </h1>
                <p className="grid-sub">Pick your room. Lock your spot. <span>The chain only moves forward.</span></p>
              </header>

              <div className="events-grid" id="eventsGrid">
                {events.map((event, index) => (
                  <EventCard key={event.id} event={event} index={index} />
                ))}
              </div>

              <footer className="grid-foot">
                <span>© 2027 Noverse</span>
                <span>Bangalore · 9–10 Jan 2027</span>
                <a href="https://instagram.com/noversejam" target="_blank" rel="noopener noreferrer">@noversejam</a>
              </footer>
            </div>
          </section>
        )}
      </main>

      <noscript>
        <div className="state-center" style={{ position: 'relative', zIndex: 6, minHeight: '100vh' }}>
          <h2>JavaScript required</h2>
          <p>Enable JavaScript to enter the NOVERSE workshop grid.</p>
        </div>
      </noscript>
    </>
  );
}

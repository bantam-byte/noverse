import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  CONTACT,
  dateRangeLong,
  dateRangeShort,
  money,
  priceOf,
  timeRange
} from '../data/events';
import { fetchLiveCounts, selectEventById } from '../store/eventsSlice';
import { startBooking } from '../store/bookingSlice';
import { markIntroSeen } from '../store/uiSlice';
import Background from '../components/Background';
import BookingForm from '../components/BookingForm';
import Poster from '../components/Poster';
import Icon from '../components/Icons';

export default function WorkshopPage() {
  const dispatch = useDispatch();
  const params = useParams();
  const [searchParams] = useSearchParams();
  const rawId = params.id || searchParams.get('id');
  const event = useSelector((state) => selectEventById(state, rawId));
  const events = useSelector((state) => state.events.items);
  const moreEvents = event ? events.filter((e) => e.id !== event.id).slice(0, 3) : [];

  useEffect(() => {
    dispatch(fetchLiveCounts({ force: true }));
  }, [dispatch]);

  useEffect(() => {
    if (!event) return;
    dispatch(startBooking({
      eventId: event.id,
      defaultSessions: event.sessions.length === 1 ? [event.sessions[0].id] : []
    }));
  }, [dispatch, event?.id]);

  useEffect(() => {
    if (!event) {
      document.title = 'Room not found | NOVERSE';
      return undefined;
    }
    const previousTitle = document.title;
    const meta = document.querySelector('meta[name="description"]');
    const previousDescription = meta ? meta.getAttribute('content') : null;

    document.title = event.title + ' | NOVERSE';
    if (meta) meta.setAttribute('content', event.description.replace(/\s+/g, ' ').slice(0, 155));

    return () => {
      document.title = previousTitle;
      if (meta && previousDescription != null) meta.setAttribute('content', previousDescription);
    };
  }, [event]);

  const shareUrl = event
    ? 'https://wa.me/?text=' + encodeURIComponent(
      event.title + ' — ' + dateRangeShort(event) + ' · ' + event.venue + '\n' + window.location.href
    )
    : '';

  return (
    <>
      <Background />

      <header className="ws-top">
        <Link className="back-link" to="/" onClick={() => dispatch(markIntroSeen())} aria-label="Back to workshops">
          <Icon name="arrowLeft" />
          Back to workshops
        </Link>
        <Link className="ws-brand" to="/" onClick={() => dispatch(markIntroSeen())} aria-label="NOVERSE workshops">
          <img src="/assets/logo.png" alt="NOVERSE" />
        </Link>
      </header>

      <main className="ws-main" id="wsMain">
        {!event ? (
          <NotFoundRoom />
        ) : (
          <>
            <div className="ws-hero">
              <div className="ws-poster">
                <Poster event={event} />
              </div>
              <h1 className="ws-title">
                {event.title.split(' — ').map((part, i) => (
                  <span key={i}>
                    {i > 0 ? ' — ' : ''}
                    {i === 0 ? part : <span className="accent">{part}</span>}
                  </span>
                ))}
              </h1>
              <p className="ws-desc">{event.description}</p>
              <div className="ws-details">
                <span className="detail-item"><Icon name="calendar" />{dateRangeLong(event)}</span>
                {timeRange(event) ? <span className="detail-item"><Icon name="clock" />{timeRange(event)}</span> : null}
                <span className="detail-item"><Icon name="pin" />{event.venue}</span>
                <a
                  className="detail-item"
                  href={'https://instagram.com/' + (event.instagram || CONTACT.instagram).replace('@', '')}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Icon name="instagram" />{event.instagram || CONTACT.instagram}
                </a>
                <a className="detail-item" href={'tel:' + (event.contactPhone || CONTACT.phone).replace(/\D/g, '')}>
                  <Icon name="phone" />{event.contactDisplay || CONTACT.display}
                </a>
                <a className="detail-item is-wa" href={shareUrl} target="_blank" rel="noopener noreferrer">
                  <Icon name="whatsapp" />Share with a friend
                </a>
              </div>
            </div>

            <BookingForm event={event} />

            {moreEvents.length > 0 && (
              <section className="ws-more" aria-labelledby="moreTitle">
                <div className="ws-more__eyebrow">More to explore</div>
                <h2 className="ws-more__title" id="moreTitle">Other upcoming sessions</h2>
                <div className="ws-more__grid">
                  {moreEvents.map((other) => (
                    <Link key={other.id} className="compact-card" to={'/workshop/' + other.id}>
                      <div className="compact-card__poster"><Poster event={other} /></div>
                      <div className="compact-card__title">{other.title}</div>
                      <div className="compact-card__meta">
                        <span>{dateRangeShort(other)}</span>
                        <span className="price-badge">{money(priceOf(other))}</span>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>

      <footer className="site-foot">
        <span>© 2027 NOVERSE</span>
        <Link to="/" onClick={() => dispatch(markIntroSeen())}>Workshops</Link>
        <span>No refunds · No ego</span>
      </footer>
    </>
  );
}

function NotFoundRoom() {
  const dispatch = useDispatch();
  return (
    <div className="state-center">
      <div style={{ fontSize: 42 }}>⛓️</div>
      <h2>That room is closed</h2>
      <p>This session isn’t on the board anymore. Head back and pick another room.</p>
      <Link className="back-link" to="/" onClick={() => dispatch(markIntroSeen())}>← Back to workshops</Link>
    </div>
  );
}

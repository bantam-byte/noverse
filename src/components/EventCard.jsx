import { Link } from 'react-router-dom';
import { tierFor, soldOut, priceOf, money, dateRangeShort, timeRange } from '../data/events';
import Poster from './Poster';
import Icon from './Icons';

export default function EventCard({ event, index }) {
  const tier = tierFor(event);
  const isSoldOut = soldOut(event);
  const time = timeRange(event);

  return (
    <article className="event-card" data-event-id={event.id} style={{ '--i': index }}>
      <Link className="event-card__link" to={'/workshop/' + event.id}>
        <div className="event-card__poster" aria-hidden="true">
          <Poster event={event} />
          <span className="book-pill">
            Book now <Icon name="arrow" />
          </span>
        </div>
        <div className="event-card__info">
          <h2 className="event-card__title" id={'evt-title-' + event.id}>{event.title}</h2>
          <div className="event-card__meta">
            <span className="meta-item"><Icon name="calendar" />{dateRangeShort(event)}</span>
            {time ? <span className="meta-item"><Icon name="clock" />{time}</span> : null}
          </div>
          <div className="event-card__foot">
            <span className="price-badge">{money(priceOf(event))}</span>
            <span className={'tier-note' + (tier.key === 'early' && !isSoldOut ? ' is-early' : '')}>
              {isSoldOut ? 'Sold out' : tier.label}
            </span>
          </div>
        </div>
      </Link>
    </article>
  );
}

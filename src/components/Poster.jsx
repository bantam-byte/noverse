import { posterSrc, parseDate, MONTHS, timeRange } from '../data/events';

/* Placeholder-class posters are generated from the event record; the real
   NOVERSE JAM poster (`rawPoster: true`) is printed as supplied. */
export default function Poster({ event }) {
  const src = posterSrc(event);

  if (event.rawPoster) {
    return (
      <div className="poster poster--raw">
        <img className="poster__art" src={src} alt="" draggable="false" />
      </div>
    );
  }

  const d = parseDate(event.date);
  const nameClass = event.artist.length > 9 ? ' is-xlong' : event.artist.length > 6 ? ' is-long' : '';
  const venueLines = event.venueShort.split(' · ');

  return (
    <div className={'poster poster--v' + event.art}>
      <img className="poster__art" src={src} alt="" draggable="false" />
      <span className="poster__tint" />
      <span className="poster__flare" />
      <span className="poster__grain" />
      <div className="poster__inner">
        <div className="poster__top">
          <span className="poster__brand">NOVERSE</span>
          <span className="poster__code">{event.code}</span>
        </div>
        <div className="poster__center">
          <span className="poster__kicker">{event.kicker}</span>
          <span className={'poster__name' + nameClass}>{event.artist}</span>
          <span className="poster__bar" />
          <span className="poster__title">{event.short}</span>
        </div>
        <div className="poster__bottom">
          <span className="poster__day">
            {String(d.getDate()).padStart(2, '0')}
            <i>{MONTHS[d.getMonth()]} ’{String(d.getFullYear()).slice(2)}</i>
          </span>
          <span className="poster__meta">
            {venueLines.map((line, i) => (
              <span key={line}>
                {line}
                {i < venueLines.length - 1 ? <br /> : null}
              </span>
            ))}
            <br />
            {timeRange(event)}
          </span>
        </div>
      </div>
    </div>
  );
}

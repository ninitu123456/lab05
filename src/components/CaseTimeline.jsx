import { CASE_TIMELINE } from '../constants/caseTimeline.js';

const dateFormatter = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'long', timeZone: 'Asia/Ho_Chi_Minh' });

export default function CaseTimeline() {
  return (
    <section className="case-timeline" aria-labelledby="case-timeline-title">
      <h3 id="case-timeline-title" className="case-timeline__title">Case timeline (sourced)</h3>
      <ol className="case-timeline__list">
        {CASE_TIMELINE.map((event) => (
          <li key={event.id} className="case-timeline__item">
            {event.date ? (
              <time dateTime={event.date} className="case-timeline__date">
                {dateFormatter.format(new Date(event.date))}
              </time>
            ) : (
              <span className="case-timeline__date">{event.dateLabel}</span>
            )}
            <p className="case-timeline__event">
              <strong>{event.title}.</strong> {event.detail}
            </p>
            <p className="case-timeline__sources">
              Sources:{' '}
              {event.sources.map((s, i) => (
                <span key={s.url}>
                  {i > 0 && ', '}
                  <a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a>
                </span>
              ))}
            </p>
          </li>
        ))}
      </ol>
      <p className="case-timeline__disclaimer">
        Evidence clips and telemetry in this dashboard are synthetic demo data for a lab exercise, not official records.
      </p>
    </section>
  );
}
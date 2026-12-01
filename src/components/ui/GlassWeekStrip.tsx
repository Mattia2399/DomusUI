import clsx from 'clsx';
import './pageKit.css';
import './glassWeekStrip.css';

export type GlassWeekDay = {
  /** The day, as YYYY-MM-DD. */
  iso: string;
  date: Date;
};

export type GlassWeekDot = { key: string; color: string };

export type GlassWeekStripProps = {
  /** Usually today and the six days after it; the first one is today. */
  days: readonly GlassWeekDay[];
  /** The things of each day, as small dots in their colours. */
  dotsByDay: ReadonlyMap<string, readonly GlassWeekDot[]>;
  locale: string;
  ariaLabel: string;
  /** What a screen reader says for a day: "Giovedì 27: Organico". */
  dayDescription: (day: GlassWeekDay) => string;
  className?: string;
};

const MAX_DOTS = 4;

/**
 * A week to read in a block of glass: the letter of each day, its number (today in a filled circle)
 * and a dot for each thing of the day. Nothing to press. docs/design/app/casa.html (.week).
 */
export function GlassWeekStrip({ days, dotsByDay, locale, ariaLabel, dayDescription, className }: GlassWeekStripProps) {
  const letter = new Intl.DateTimeFormat(locale, { weekday: 'narrow' });
  return (
    <ul className={clsx('glass-week-strip page-glass', className)} aria-label={ariaLabel}>
      {days.map((day, index) => (
        <li key={day.iso} className={index === 0 ? 'is-today' : undefined} aria-label={dayDescription(day)}>
          <span aria-hidden="true">{letter.format(day.date)}</span>
          <b aria-hidden="true">{day.date.getDate()}</b>
          <span className="glass-week-strip-dots" aria-hidden="true">
            {(dotsByDay.get(day.iso) ?? []).slice(0, MAX_DOTS).map((dot) => (
              <i key={dot.key} style={{ background: dot.color }} />
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default GlassWeekStrip;

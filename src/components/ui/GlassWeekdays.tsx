import type { CSSProperties } from 'react';
import clsx from 'clsx';
import './glassWeekdays.css';

/** The days of the week as Home Assistant and the Core write them, Monday first. */
export const WEEKDAY_IDS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type WeekdayId = (typeof WEEKDAY_IDS)[number];

export type GlassWeekdaysProps = {
  /** The days chosen, in any order; they are given back Monday first. */
  value: readonly string[];
  onChange: (days: WeekdayId[]) => void;
  /** The whole name of each day, for screen readers: "lunedì". */
  dayName: (day: WeekdayId) => string;
  /** What is shown on the button: "L". */
  dayLetter: (day: WeekdayId) => string;
  /** Spoken name of the group, or the id of the caption that names it. */
  ariaLabel?: string;
  ariaLabelledBy?: string;
  /** `round`: circles of 44 (Irrigazione); `square`: the whole column, radius 14 (Rifiuti, casa.html). */
  shape?: 'round' | 'square';
  disabled?: boolean;
  className?: string;
  /** The colour of the chosen days, when it is not the function's: `--fn-accent` and `--fn-on-fill`. */
  style?: CSSProperties;
};

/**
 * The seven days to pick one or more of: a button for each, filled in the colour of the function
 * when chosen. docs/design/irrigazione (sheetProg) and docs/design/app/casa.html (the sheet of a kind of waste).
 */
export function GlassWeekdays({ value, onChange, dayName, dayLetter, ariaLabel, ariaLabelledBy, shape = 'round', disabled, className, style }: GlassWeekdaysProps) {
  return (
    <div className={clsx('glass-weekdays', `is-${shape}`, className)} style={style} role="group" aria-label={ariaLabel} aria-labelledby={ariaLabelledBy}>
      {WEEKDAY_IDS.map((day) => {
        const on = value.includes(day);
        return (
          <button
            key={day}
            type="button"
            aria-pressed={on}
            aria-label={dayName(day)}
            className={on ? 'is-on' : undefined}
            disabled={disabled}
            onClick={() => onChange(WEEKDAY_IDS.filter((item) => (item === day ? !on : value.includes(item))))}
          >
            {dayLetter(day)}
          </button>
        );
      })}
    </div>
  );
}

export default GlassWeekdays;

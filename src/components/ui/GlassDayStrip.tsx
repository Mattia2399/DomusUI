import React from 'react';
import clsx from 'clsx';
import './glassDayStrip.css';

export type GlassDayStripProps = {
  /** The first day of the strip, usually today: only its date counts. */
  from: Date | number;
  /** How many days, the first included: today and the next 30. */
  count?: number;
  /** The chosen day, counted from the first: 0 is the first day. */
  value: number;
  onChange: (day: number) => void;
  locale: string;
  /** Written in full on the first two days. */
  todayLabel: string;
  tomorrowLabel: string;
  /** The name of the group, for a screen reader. */
  label: string;
  disabled?: boolean;
  className?: string;
};

const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** The day `offset` days after `from`, at midnight: counted on the calendar, so a change of hour does not skip a day. */
export function dayAfter(from: Date | number, offset: number) {
  const day = new Date(from);
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() + offset);
  return day;
}

/*
 * Days as tiles that scroll sideways: the weekday, the number and the month,
 * "Oggi" and "Domani" in full. A group of choices: the arrows move between days.
 * docs/design/pannelli/timer.html
 */
export function GlassDayStrip({ from, count = 31, value, onChange, locale, todayLabel, tomorrowLabel, label, disabled, className }: GlassDayStripProps) {
  const chosen = React.useRef<HTMLButtonElement | null>(null);
  const start = dayAfter(from, 0).getTime();
  const days = React.useMemo(() => {
    const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' });
    const month = new Intl.DateTimeFormat(locale, { month: 'short' });
    const spoken = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' });
    return Array.from({ length: count }, (_, offset) => {
      const date = dayAfter(start, offset);
      const name = offset === 0 ? todayLabel : offset === 1 ? tomorrowLabel : capitalize(weekday.format(date).replace(/\.$/, ''));
      return {
        offset,
        name,
        number: date.getDate(),
        month: month.format(date).replace(/\.$/, ''),
        spoken: offset < 2 ? `${name}, ${spoken.format(date)}` : spoken.format(date),
      };
    });
  }, [count, locale, start, todayLabel, tomorrowLabel]);

  React.useEffect(() => {
    chosen.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [value]);

  const choose = (next: number) => {
    const day = Math.min(count - 1, Math.max(0, next));
    if (day !== value) onChange(day);
    return day;
  };

  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      className={clsx('glass-day-strip', disabled && 'is-disabled', className)}
      onKeyDown={(event) => {
        if (disabled) return;
        const moves: Record<string, number> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1, Home: -count, End: count };
        const move = moves[event.key];
        if (move === undefined) return;
        event.preventDefault();
        const group = event.currentTarget;
        const day = choose(value + move);
        // The focus follows the choice, as in every group of radios.
        window.requestAnimationFrame(() => {
          group.querySelector<HTMLButtonElement>(`[data-day="${day}"]`)?.focus();
        });
      }}
    >
      {days.map((day) => {
        const on = day.offset === value;
        return (
          <button
            key={day.offset}
            ref={on ? chosen : undefined}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={day.spoken}
            tabIndex={on ? 0 : -1}
            disabled={disabled}
            data-day={day.offset}
            className={clsx('glass-day-strip-day', on && 'is-on')}
            onClick={() => choose(day.offset)}
          >
            <span>{day.name}</span>
            <b>{day.number}</b>
            <small>{day.month}</small>
          </button>
        );
      })}
    </div>
  );
}

export default GlassDayStrip;

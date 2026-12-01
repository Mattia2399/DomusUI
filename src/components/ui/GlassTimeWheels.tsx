import React from 'react';
import clsx from 'clsx';
import './glassTimeWheels.css';

export type GlassTimeWheelsProps = {
  hour: number;
  minute: number;
  onChange: (hour: number, minute: number) => void;
  hourLabel: string;
  minuteLabel: string;
  /** The minutes on their wheel: 0, 5, 10… */
  minuteStep?: number;
  disabled?: boolean;
  className?: string;
};

/** The height of one row: the wheel stops on whole rows. Kept in step with glassTimeWheels.css. */
export const WHEEL_ROW = 40;
/** Rows shown above and below the chosen one. */
const AROUND = 2;
const SETTLE_MS = 120;

const pad = (value: number) => String(value).padStart(2, '0');

/** The row nearest to a value, for a value that is not on the wheel (07:03 on a wheel of fives). */
function indexOf(values: readonly number[], value: number) {
  let best = 0;
  values.forEach((candidate, index) => {
    if (Math.abs(candidate - value) < Math.abs(values[best] - value)) best = index;
  });
  return best;
}

type WheelProps = {
  values: readonly number[];
  value: number;
  onChange: (value: number) => void;
  label: string;
  /** How far PageUp and PageDown go. */
  page: number;
  disabled?: boolean;
};

/*
 * One wheel: it scrolls and stops on a row, as on an iPhone. The arrows move it
 * by one, PageUp and PageDown by a page, Home and End to its ends; a row can be tapped.
 */
function Wheel({ values, value, onChange, label, page, disabled }: WheelProps) {
  const root = React.useRef<HTMLDivElement>(null);
  const settle = React.useRef<number | null>(null);
  const index = indexOf(values, value);
  // The row in the band while the finger moves, before it stops.
  const [near, setNear] = React.useState(index);

  React.useEffect(() => {
    const node = root.current;
    if (!node) return;
    if (Math.round(node.scrollTop / WHEEL_ROW) !== index) node.scrollTop = index * WHEEL_ROW;
    setNear(index);
  }, [index]);

  React.useEffect(
    () => () => {
      if (settle.current !== null) window.clearTimeout(settle.current);
    },
    [],
  );

  const choose = (next: number) => {
    const clamped = Math.min(values.length - 1, Math.max(0, next));
    if (clamped !== index) onChange(values[clamped]);
  };

  return (
    <div
      ref={root}
      role="spinbutton"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuemin={values[0]}
      aria-valuemax={values[values.length - 1]}
      aria-valuenow={values[index]}
      aria-valuetext={pad(values[index])}
      aria-disabled={disabled || undefined}
      className="glass-time-wheel"
      onScroll={(event) => {
        const node = event.currentTarget;
        setNear(Math.min(values.length - 1, Math.max(0, Math.round(node.scrollTop / WHEEL_ROW))));
        if (settle.current !== null) window.clearTimeout(settle.current);
        settle.current = window.setTimeout(() => {
          settle.current = null;
          if (!disabled) choose(Math.round(node.scrollTop / WHEEL_ROW));
        }, SETTLE_MS);
      }}
      onKeyDown={(event) => {
        if (disabled) return;
        const moves: Record<string, number> = { ArrowUp: -1, ArrowDown: 1, PageUp: -page, PageDown: page, Home: -values.length, End: values.length };
        const move = moves[event.key];
        if (move === undefined) return;
        event.preventDefault();
        choose(index + move);
      }}
    >
      {Array.from({ length: AROUND }, (_, key) => (
        <span key={`top-${key}`} className="glass-time-wheel-row" aria-hidden="true" />
      ))}
      {values.map((candidate, key) => (
        <span
          key={candidate}
          aria-hidden="true"
          className={clsx('glass-time-wheel-row', key === near && 'is-current')}
          onClick={() => {
            if (!disabled) choose(key);
          }}
        >
          {pad(candidate)}
        </span>
      ))}
      {Array.from({ length: AROUND }, (_, key) => (
        <span key={`bottom-${key}`} className="glass-time-wheel-row" aria-hidden="true" />
      ))}
    </div>
  );
}

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

/*
 * The hour and the minutes as two wheels, with a band on the chosen row.
 * docs/design/pannelli/timer.html
 */
export function GlassTimeWheels({ hour, minute, onChange, hourLabel, minuteLabel, minuteStep = 5, disabled, className }: GlassTimeWheelsProps) {
  const minutes = React.useMemo(() => Array.from({ length: Math.ceil(60 / minuteStep) }, (_, index) => index * minuteStep), [minuteStep]);
  return (
    <div className={clsx('glass-time-wheels', disabled && 'is-disabled', className)}>
      <i className="glass-time-wheels-band" aria-hidden="true" />
      <Wheel values={HOURS} value={hour} onChange={(next) => onChange(next, minute)} label={hourLabel} page={6} disabled={disabled} />
      <span className="glass-time-wheels-colon" aria-hidden="true">
        :
      </span>
      <Wheel values={minutes} value={minute} onChange={(next) => onChange(hour, next)} label={minuteLabel} page={3} disabled={disabled} />
    </div>
  );
}

export default GlassTimeWheels;

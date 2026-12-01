import React from 'react';
import clsx from 'clsx';
import { Minus, Plus } from 'lucide-react';
import { controlBlocked, controlStateAria, controlStateClass, type GlassControlState } from './glassControl';
import { angleAt, clampMinutes, crossesHour, DEGREES_PER_MINUTE, ringOf, turnBetween } from './glassDurationDialGeometry';
import './glassDurationDial.css';

export type GlassDurationDialProps = GlassControlState & {
  /** Minutes. */
  value: number;
  /** At every minute while dragging: the dial only chooses, whoever holds it decides when to send. */
  onChange: (minutes: number) => void;
  min?: number;
  max?: number;
  /** What − and + add or take away. */
  step?: number;
  label: string;
  /** The duration in words: "1 h 45 min". Large in the middle, and what a screen reader says. */
  format: (minutes: number) => string;
  /** The small line under the duration: "un giro = 1 ora". */
  note?: React.ReactNode;
  lessLabel: string;
  moreLabel: string;
  className?: string;
};

const SIZE = 260;
const CENTRE = SIZE / 2;
const RADIUS = 104;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const TICKS = Array.from({ length: 12 }, (_, index) => (index * 30 * Math.PI) / 180);
const KEY_MINUTES: Record<string, number> = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 15, PageDown: -15 };

/** A small tap of the phone at each whole hour, where the device can. */
function buzz() {
  try {
    navigator.vibrate?.(8);
  } catch {
    // Some browsers refuse it without a gesture: the dial works the same.
  }
}

/*
 * A ring to drag for a duration. One turn is one hour; turning on adds hours up
 * to the maximum, turning back takes them away. Past an hour a faint full ring
 * stays under the arc. − and + at its sides, the arrows by one minute, PageUp and
 * PageDown by fifteen. docs/design/pannelli/timer.html
 */
export function GlassDurationDial({
  value,
  onChange,
  min = 1,
  max = 1440,
  step = 5,
  label,
  format,
  note,
  lessLabel,
  moreLabel,
  disabled: isDisabled = false,
  pending = false,
  error = false,
  className,
}: GlassDurationDialProps) {
  const disabled = controlBlocked({ disabled: isDisabled, pending });
  const [dragging, setDragging] = React.useState(false);
  // The angle under the finger, and the part of a minute not yet turned.
  const drag = React.useRef<{ pointer: number; angle: number; rest: number; minutes: number } | null>(null);
  const shown = clampMinutes(value, min, max);

  const set = (next: number, fromDrag = false) => {
    const minutes = clampMinutes(next, min, max);
    if (minutes === shown && !fromDrag) return;
    if (fromDrag && crossesHour(drag.current?.minutes ?? shown, minutes)) buzz();
    if (drag.current) drag.current.minutes = minutes;
    if (minutes !== shown) onChange(minutes);
  };

  const angleOf = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return angleAt(event.clientX - box.left, event.clientY - box.top, box.width, box.height);
  };

  const ring = ringOf(shown);
  const knob = ring.fraction * 360 * (Math.PI / 180);

  return (
    <div className={clsx('glass-duration-dial', isDisabled && 'is-disabled', controlStateClass({ pending, error }), className)}>
      <button type="button" className="glass-duration-step" aria-label={lessLabel} disabled={disabled || shown <= min} onClick={() => set(shown - step)}>
        <Minus aria-hidden="true" />
      </button>
      <div
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={shown}
        aria-valuetext={format(shown)}
        aria-disabled={disabled || undefined}
        {...controlStateAria({ pending, error })}
        className={clsx('glass-duration-ring', dragging && 'is-dragging')}
        onPointerDown={(event) => {
          if (disabled) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture?.(event.pointerId);
          drag.current = { pointer: event.pointerId, angle: angleOf(event), rest: 0, minutes: shown };
          setDragging(true);
        }}
        onPointerMove={(event) => {
          const state = drag.current;
          if (!state || state.pointer !== event.pointerId) return;
          const angle = angleOf(event);
          state.rest += turnBetween(state.angle, angle) / DEGREES_PER_MINUTE;
          state.angle = angle;
          // A whole turn must add a whole hour, not 59 minutes and a rounding error.
          const whole = Math.trunc(state.rest + Math.sign(state.rest) * 1e-6);
          if (!whole) return;
          state.rest -= whole;
          set(state.minutes + whole, true);
        }}
        onPointerUp={() => {
          drag.current = null;
          setDragging(false);
        }}
        onPointerCancel={() => {
          drag.current = null;
          setDragging(false);
        }}
        onKeyDown={(event) => {
          if (disabled) return;
          const move = event.key === 'Home' ? min - shown : event.key === 'End' ? max - shown : KEY_MINUTES[event.key];
          if (move === undefined) return;
          event.preventDefault();
          set(shown + move);
        }}
      >
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
          <circle cx={CENTRE} cy={CENTRE} r={RADIUS} className="glass-duration-track" />
          {ring.under ? <circle cx={CENTRE} cy={CENTRE} r={RADIUS} className="glass-duration-under" /> : null}
          {ring.fraction > 0 ? (
            <circle
              cx={CENTRE}
              cy={CENTRE}
              r={RADIUS}
              className="glass-duration-arc"
              strokeDasharray={`${ring.fraction * CIRCUMFERENCE} ${CIRCUMFERENCE}`}
              transform={`rotate(-90 ${CENTRE} ${CENTRE})`}
            />
          ) : null}
          {TICKS.map((angle) => (
            <line
              key={angle}
              className="glass-duration-tick"
              x1={CENTRE + (RADIUS - 26) * Math.sin(angle)}
              y1={CENTRE - (RADIUS - 26) * Math.cos(angle)}
              x2={CENTRE + (RADIUS - 20) * Math.sin(angle)}
              y2={CENTRE - (RADIUS - 20) * Math.cos(angle)}
            />
          ))}
          <circle cx={CENTRE + RADIUS * Math.sin(knob)} cy={CENTRE - RADIUS * Math.cos(knob)} r={17} className="glass-duration-knob" />
        </svg>
        <span className="glass-duration-text">
          <b>{format(shown)}</b>
          {note ? <span>{note}</span> : null}
        </span>
      </div>
      <button type="button" className="glass-duration-step" aria-label={moreLabel} disabled={disabled || shown >= max} onClick={() => set(shown + step)}>
        <Plus aria-hidden="true" />
      </button>
    </div>
  );
}

export default GlassDurationDial;

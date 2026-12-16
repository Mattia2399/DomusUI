import React from "react";
import clsx from "clsx";
import { Minus, Plus } from "lucide-react";
import {
  controlBlocked,
  controlStateAria,
  controlStateClass,
  type GlassControlSize,
  type GlassControlState,
} from "./glassControl";
import "./glassValues.css";

type RingExtras = {
  /** A small line above the value: what the device does with it ("Riscalda a"). */
  caption?: React.ReactNode;
  note?: React.ReactNode;
  /** Where the reading of now falls: a dot on the arc. */
  current?: number | null;
  /** − and + in the open part at the bottom, one step each. */
  steppers?: { less: string; more: string };
  /** Small marks along the inside of the arc, as on a wall thermostat. */
  ticks?: boolean;
  size?: GlassControlSize;
  className?: string;
};

export type GlassRingSliderProps = GlassControlState &
  RingExtras & {
    label: string;
    value: number;
    min: number;
    max: number;
    step?: number;
    onValueChange: (value: number) => void;
    /** Send the value while it moves, or only when it is let go. */
    commit?: "live" | "release";
    format?: (value: number) => string;
    /** The coloured part runs from the start of the arc to the value, or from the value to the end (cooling). */
    fillFrom?: "start" | "end";
  };

export type GlassRingRangeSliderProps = GlassControlState &
  RingExtras & {
    label: string;
    low: number;
    high: number;
    min: number;
    max: number;
    step?: number;
    /** The least distance the two ends keep. */
    gap?: number;
    onChange: (low: number, high: number) => void;
    commit?: "live" | "release";
    /** The value in the middle, for the two ends. */
    format: (low: number, high: number) => string;
    /** The names of the two ends; they also choose which one − + and the keys move. */
    lowLabel: string;
    highLabel: string;
  };

const ARC = 270;
const START = 135;
const RADIUS = 84;
const SIZE = 200;
const TICKS = 28;

/** Where a point falls along the arc, from 0 to 1. Past the ends it goes to the nearer one. */
export function shareOnArc(x: number, y: number) {
  const degrees = (Math.atan2(y, x) * 180) / Math.PI;
  const along = (degrees - START + 720) % 360;
  if (along <= ARC) return along / ARC;
  return along - ARC < (360 - ARC) / 2 ? 1 : 0;
}

const pointAt = (share: number, radius = RADIUS) => {
  const radians = ((START + share * ARC) * Math.PI) / 180;
  return {
    x: SIZE / 2 + radius * Math.cos(radians),
    y: SIZE / 2 + radius * Math.sin(radians),
  };
};

const arcBetween = (from: number, to: number) => {
  const a = pointAt(from);
  const b = pointAt(to);
  return `M ${a.x} ${a.y} A ${RADIUS} ${RADIUS} 0 ${(to - from) * ARC > 180 ? 1 : 0} 1 ${b.x} ${b.y}`;
};

const WHOLE_ARC = arcBetween(0, 1);

const TICK_LINES = Array.from({ length: TICKS + 1 }, (_, index) => {
  const share = index / TICKS;
  return {
    from: pointAt(share, RADIUS - 16),
    to: pointAt(share, RADIUS - (index % 4 ? 19 : 22)),
  };
});

/** The nearest step, counted from the minimum, without the dust of floating point. */
export function snapToStep(
  entry: number,
  min: number,
  max: number,
  step: number,
) {
  const inside = Math.max(min, Math.min(max, entry));
  const snapped = min + Math.round((inside - min) / step) * step;
  return Math.round(Math.min(max, snapped) * 10000) / 10000;
}

const shareOf = (value: number, min: number, max: number) =>
  Math.max(0, Math.min(1, (value - min) / (max - min || 1)));

type FaceProps = Pick<RingExtras, "caption" | "note" | "current" | "ticks"> & {
  min: number;
  max: number;
  fill: [number, number] | null;
  handles: Array<{ key: string; value: number; selected?: boolean }>;
  text: string;
};

type ButtonsProps = {
  steppers?: { less: string; more: string };
  under?: React.ReactNode;
  blocked: boolean;
  onLess: () => void;
  onMore: () => void;
  lessDisabled: boolean;
  moreDisabled: boolean;
};

/* Beside the slider, not inside it: − and + in the open part, and what sits under the value. */
function RingButtons({
  steppers,
  under,
  blocked,
  onLess,
  onMore,
  lessDisabled,
  moreDisabled,
}: ButtonsProps) {
  return (
    <>
      {under ? <span className="glass-ring-slider-under">{under}</span> : null}
      {steppers ? (
        <span className="glass-ring-slider-steppers">
          <button
            type="button"
            aria-label={steppers.less}
            disabled={blocked || lessDisabled}
            onClick={onLess}
          >
            <Minus size={22} strokeWidth={2.4} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={steppers.more}
            disabled={blocked || moreDisabled}
            onClick={onMore}
          >
            <Plus size={22} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </span>
      ) : null}
    </>
  );
}

/* What the two rings share: the track, the colour, the marks, the dot of now and the text. */
function RingFace({
  min,
  max,
  fill,
  handles,
  text,
  caption,
  note,
  current,
  ticks,
}: FaceProps) {
  const now =
    typeof current === "number" && Number.isFinite(current)
      ? pointAt(shareOf(current, min, max))
      : null;
  return (
    <>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
        <path d={WHOLE_ARC} className="glass-ring-slider-track" />
        {ticks
          ? TICK_LINES.map((tick, index) => (
              <line
                key={index}
                x1={tick.from.x}
                y1={tick.from.y}
                x2={tick.to.x}
                y2={tick.to.y}
                className="glass-ring-slider-tick"
              />
            ))
          : null}
        {fill && fill[1] - fill[0] > 0.001 ? (
          <path
            d={arcBetween(fill[0], fill[1])}
            className="glass-ring-slider-fill"
          />
        ) : null}
        {now ? (
          <circle
            cx={now.x}
            cy={now.y}
            r={4.5}
            className="glass-ring-slider-now"
          />
        ) : null}
        {handles.map((handle) => {
          const point = pointAt(shareOf(handle.value, min, max));
          return (
            <circle
              key={handle.key}
              cx={point.x}
              cy={point.y}
              r={12}
              className={clsx(
                "glass-ring-slider-handle",
                handle.selected && "is-selected",
              )}
            />
          );
        })}
      </svg>
      <span className="glass-ring-slider-text">
        {caption ? <small>{caption}</small> : null}
        <b>{text}</b>
        {note ? <span>{note}</span> : null}
      </span>
    </>
  );
}

const keyDirection = (key: string) =>
  key === "ArrowUp" || key === "ArrowRight"
    ? 1
    : key === "ArrowDown" || key === "ArrowLeft"
      ? -1
      : 0;

function valueFromPointer(
  event: React.PointerEvent<HTMLElement>,
  min: number,
  max: number,
  step: number,
) {
  const box = event.currentTarget.getBoundingClientRect();
  return snapToStep(
    min +
      shareOnArc(
        event.clientX - box.left - box.width / 2,
        event.clientY - box.top - box.height / 2,
      ) *
        (max - min),
    min,
    max,
    step,
  );
}

/* An arc of 270 degrees with its handle and the value in the middle. */
export function GlassRingSlider({
  label,
  value,
  min,
  max,
  step = 1,
  onValueChange,
  commit = "live",
  format = String,
  fillFrom = "start",
  caption,
  note,
  current,
  steppers,
  ticks,
  size = "group",
  className,
  disabled,
  pending,
  error,
}: GlassRingSliderProps) {
  const state = { disabled, pending, error };
  const blocked = controlBlocked(state);
  const [dragged, setDragged] = React.useState<number | null>(null);
  const shown = dragged ?? value;
  const share = shareOf(shown, min, max);
  const snap = (entry: number) => snapToStep(entry, min, max, step);
  const change = (next: number) => {
    setDragged(next);
    if (commit === "live" && next !== value) onValueChange(next);
  };
  const stepBy = (direction: number) => {
    const next = snap(value + direction * step);
    if (next !== value) onValueChange(next);
  };
  return (
    <div
      className={clsx(
        "glass-ring-slider",
        `is-${size}`,
        steppers && "has-steppers",
        controlStateClass(state),
        className,
      )}
    >
      <div className="glass-ring-slider-dial">
        <div
          className="glass-ring-slider-face"
          role="slider"
          tabIndex={blocked ? -1 : 0}
          aria-label={label}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={shown}
          aria-valuetext={format(shown)}
          aria-disabled={blocked || undefined}
          {...controlStateAria(state)}
          onPointerDown={(event) => {
            if (blocked) return;
            event.currentTarget.setPointerCapture?.(event.pointerId);
            change(valueFromPointer(event, min, max, step));
          }}
          onPointerMove={(event) => {
            if (dragged !== null)
              change(valueFromPointer(event, min, max, step));
          }}
          onPointerUp={() => {
            if (dragged !== null && commit === "release" && dragged !== value)
              onValueChange(dragged);
            setDragged(null);
          }}
          onPointerCancel={() => setDragged(null)}
          onKeyDown={(event) => {
            if (blocked) return;
            const direction = keyDirection(event.key);
            if (!direction) return;
            event.preventDefault();
            stepBy(direction);
          }}
        >
          <RingFace
            min={min}
            max={max}
            fill={fillFrom === "end" ? [share, 1] : [0, share]}
            handles={[{ key: "value", value: shown }]}
            text={format(shown)}
            caption={caption}
            note={note}
            current={current}
            ticks={ticks}
          />
        </div>
        <RingButtons
          steppers={steppers}
          blocked={blocked}
          onLess={() => stepBy(-1)}
          onMore={() => stepBy(1)}
          lessDisabled={value <= min}
          moreDisabled={value >= max}
        />
      </div>
    </div>
  );
}

/* The same ring with two ends: the lowest and the highest, and the colour between them. */
export function GlassRingRangeSlider({
  label,
  low,
  high,
  min,
  max,
  step = 1,
  gap = step,
  onChange,
  commit = "release",
  format,
  lowLabel,
  highLabel,
  caption,
  note,
  current,
  steppers,
  ticks,
  size = "group",
  className,
  disabled,
  pending,
  error,
}: GlassRingRangeSliderProps) {
  const state = { disabled, pending, error };
  const blocked = controlBlocked(state);
  const [selected, setSelected] = React.useState<"low" | "high">("high");
  const [dragged, setDragged] = React.useState<{
    low: number;
    high: number;
  } | null>(null);
  const shown = dragged ?? { low, high };
  const snap = (entry: number) => snapToStep(entry, min, max, step);
  // One end never passes the other: it stops `gap` before it.
  const moved = (
    from: { low: number; high: number },
    end: "low" | "high",
    entry: number,
  ) =>
    end === "low"
      ? { low: Math.min(snap(entry), snap(from.high - gap)), high: from.high }
      : { low: from.low, high: Math.max(snap(entry), snap(from.low + gap)) };
  const send = (next: { low: number; high: number }) => {
    if (next.low !== low || next.high !== high) onChange(next.low, next.high);
  };
  const change = (next: { low: number; high: number }) => {
    setDragged(next);
    if (commit === "live") send(next);
  };
  const stepBy = (direction: number) =>
    send(
      moved(
        { low, high },
        selected,
        (selected === "low" ? low : high) + direction * step,
      ),
    );
  const endLabel = selected === "low" ? lowLabel : highLabel;
  const pick = (
    <span className="glass-ring-slider-pick">
      {(["low", "high"] as const).map((end) => (
        <button
          key={end}
          type="button"
          aria-pressed={selected === end}
          disabled={blocked}
          onClick={() => setSelected(end)}
        >
          {end === "low" ? lowLabel : highLabel}
        </button>
      ))}
    </span>
  );
  return (
    <div
      className={clsx(
        "glass-ring-slider",
        "is-range",
        `is-${size}`,
        steppers && "has-steppers",
        controlStateClass(state),
        className,
      )}
    >
      <div className="glass-ring-slider-dial">
        <div
          className="glass-ring-slider-face"
          role="slider"
          tabIndex={blocked ? -1 : 0}
          aria-label={`${label} · ${endLabel}`}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={selected === "low" ? shown.low : shown.high}
          aria-valuetext={format(shown.low, shown.high)}
          aria-disabled={blocked || undefined}
          {...controlStateAria(state)}
          onPointerDown={(event) => {
            if (blocked) return;
            event.currentTarget.setPointerCapture?.(event.pointerId);
            const entry = valueFromPointer(event, min, max, step);
            // The nearer end follows the finger.
            const end =
              Math.abs(entry - low) <= Math.abs(entry - high) ? "low" : "high";
            setSelected(end);
            change(moved({ low, high }, end, entry));
          }}
          onPointerMove={(event) => {
            if (dragged !== null)
              change(
                moved(
                  dragged,
                  selected,
                  valueFromPointer(event, min, max, step),
                ),
              );
          }}
          onPointerUp={() => {
            if (dragged !== null && commit === "release") send(dragged);
            setDragged(null);
          }}
          onPointerCancel={() => setDragged(null)}
          onKeyDown={(event) => {
            if (blocked) return;
            const direction = keyDirection(event.key);
            if (!direction) return;
            event.preventDefault();
            stepBy(direction);
          }}
        >
          <RingFace
            min={min}
            max={max}
            fill={[shareOf(shown.low, min, max), shareOf(shown.high, min, max)]}
            handles={[
              { key: "low", value: shown.low, selected: selected === "low" },
              { key: "high", value: shown.high, selected: selected === "high" },
            ]}
            text={format(shown.low, shown.high)}
            caption={caption}
            note={note}
            current={current}
            ticks={ticks}
          />
        </div>
        <RingButtons
          steppers={
            steppers
              ? {
                  less: `${steppers.less} · ${endLabel}`,
                  more: `${steppers.more} · ${endLabel}`,
                }
              : undefined
          }
          under={pick}
          blocked={blocked}
          onLess={() => stepBy(-1)}
          onMore={() => stepBy(1)}
          lessDisabled={
            selected === "low" ? low <= min : high - step < low + gap
          }
          moreDisabled={
            selected === "high" ? high >= max : low + step > high - gap
          }
        />
      </div>
    </div>
  );
}

export default GlassRingSlider;

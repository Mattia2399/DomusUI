/*
 * The geometry of GlassDurationDial: one turn is one hour, and turning on adds
 * hours. Pure functions, so the tests can check them without a browser.
 */

export const MINUTES_PER_TURN = 60;
/** A minute is six degrees: a whole turn is an hour. */
export const DEGREES_PER_MINUTE = 360 / MINUTES_PER_TURN;

/** Clockwise from the top, 0 to 360, of a point seen from the centre of a box. */
export function angleAt(x: number, y: number, width: number, height: number) {
  const dx = x - width / 2;
  const dy = y - height / 2;
  return ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
}

/** The shortest turn from one angle to the next: across the top it is a few degrees, not 359. */
export function turnBetween(from: number, to: number) {
  let delta = to - from;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return delta;
}

export function clampMinutes(minutes: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Math.round(minutes)));
}

/**
 * What the ring shows for a duration: how much of the last turn is full, and
 * whether a whole hour lies under it. Exactly one or more hours fill the ring.
 */
export function ringOf(minutes: number) {
  const hours = Math.floor(minutes / MINUTES_PER_TURN);
  const rest = minutes % MINUTES_PER_TURN;
  const fraction = hours > 0 && rest === 0 ? 1 : rest / MINUTES_PER_TURN;
  return { hours, fraction, under: hours > 0 && rest !== 0 };
}

/** Whether going from one duration to the other passes a whole hour: the place for a small vibration. */
export function crossesHour(from: number, to: number) {
  return Math.floor(from / MINUTES_PER_TURN) !== Math.floor(to / MINUTES_PER_TURN);
}

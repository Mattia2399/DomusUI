import type { ClimateHouseConfig, ClimateWeekday } from '../../../pages/climate/climateModel';
import type { SeriesPoint } from '../model/sensor';

/*
 * The row at the foot of the Expanded climate card (docs/design/clima/card-clima-misure.html,
 * 07/12/2026): the day of the program when Domus Clima runs this device on a schedule,
 * otherwise the room over the last 6 hours. Pure functions: the card hook reads the data.
 */

export const CLIMATE_TREND_HOURS = 6;

const WEEKDAYS: ClimateWeekday[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export type ClimateDaySegment = { from: number; to: number; target: number };
export type ClimateDayEvent = { time: string; target: number };
export type ClimateDayPlan = {
  /** Today in hours (0–24), each with the target the program asks for. */
  segments: ClimateDaySegment[];
  /** The lowest target of today: the stretches above it are drawn bright. */
  low: number;
  /** The next change, and in how many days. */
  next: (ClimateDayEvent & { inDays: number }) | null;
  /** The first change of tomorrow, when the next one is today. */
  tomorrow: ClimateDayEvent | null;
};

const minutesOf = (time: string) => {
  const match = /^(\d{1,2}):(\d{2})/.exec(time);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};

/**
 * Today's program for the zone of this climate entity, or null when Domus Clima does not
 * run it on a schedule (no zone, manual control, no events, no target for the zone).
 */
export function climateDayPlan(
  config: ClimateHouseConfig | null,
  controlMode: string | null,
  entityId: string,
  now: Date,
): ClimateDayPlan | null {
  if (!config || controlMode !== 'auto') return null;
  const zoneId = config.endpoints.find((endpoint) => endpoint.entity?.primaryEntityId === entityId)?.zoneId;
  if (!zoneId) return null;
  const targetOf = (profileId: string) => {
    const value = config.profiles.find((profile) => profile.id === profileId)?.zoneTargets?.[zoneId];
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  };
  const eventsOn = (offset: number) => {
    const day = WEEKDAYS[(((now.getDay() + offset) % 7) + 7) % 7];
    return (config.schedules.find((entry) => entry.day === day)?.events ?? [])
      .map((event) => ({ time: event.time, minutes: minutesOf(event.time), target: targetOf(event.profileId) }))
      .filter((event): event is { time: string; minutes: number; target: number } => event.minutes !== null && event.target !== null)
      .sort((a, b) => a.minutes - b.minutes);
  };

  // What holds at midnight: the last change of the days before.
  let start: number | null = null;
  for (let offset = -1; offset >= -7 && start === null; offset -= 1) {
    const events = eventsOn(offset);
    if (events.length > 0) start = events[events.length - 1].target;
  }
  const today = eventsOn(0);
  if (start === null && today.length === 0) return null;

  const segments: ClimateDaySegment[] = [];
  let from = 0;
  let target = start ?? today[0].target;
  for (const event of today) {
    const at = event.minutes / 60;
    if (at > from) segments.push({ from, to: at, target });
    from = at;
    target = event.target;
  }
  segments.push({ from, to: 24, target });

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  let next: ClimateDayPlan['next'] = null;
  const later = today.find((event) => event.minutes > nowMinutes);
  if (later) next = { time: later.time, target: later.target, inDays: 0 };
  for (let offset = 1; offset <= 7 && !next; offset += 1) {
    const first = eventsOn(offset)[0];
    if (first) next = { time: first.time, target: first.target, inDays: offset };
  }
  const firstTomorrow = eventsOn(1)[0];
  return {
    segments,
    low: Math.min(...segments.map((segment) => segment.target)),
    next,
    tomorrow: next?.inDays === 0 && firstTomorrow ? { time: firstTomorrow.time, target: firstTomorrow.target } : null,
  };
}

/** "06:30" → "6:30". */
export function shortTime(time: string) {
  return time.replace(/^0(\d)/, '$1');
}

/* The room temperature a climate entity reports, from its history with attributes. */
export function parseClimateTemperatureHistory(payload: unknown, entityId: string): SeriesPoint[] {
  if (!payload || typeof payload !== 'object') return [];
  const list = (payload as Record<string, unknown>)[entityId];
  if (!Array.isArray(list)) return [];
  const points: SeriesPoint[] = [];
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const attributes = (record.a ?? record.attributes) as Record<string, unknown> | undefined;
    const value = Number(attributes?.current_temperature);
    const stamp = record.lu ?? record.lc ?? record.last_updated ?? record.last_changed;
    const t = typeof stamp === 'number' ? stamp * 1000 : typeof stamp === 'string' ? Date.parse(stamp) : NaN;
    if (Number.isFinite(value) && Number.isFinite(t)) points.push({ t, v: value });
  }
  return points.sort((a, b) => a.t - b.t);
}

/** A line and its area in a box of 100 × height, with room for the target when there is one. */
export function trendPaths(points: SeriesPoint[], goal: number | null, height = 16) {
  if (points.length < 2) return null;
  const values = points.map((point) => point.v).concat(goal === null ? [] : [goal]);
  const low = Math.min(...values) - 0.2;
  const high = Math.max(...values) + 0.2;
  const t0 = points[0].t;
  const span = points[points.length - 1].t - t0 || 1;
  const y = (value: number) => 1 + (height - 2) * (1 - (value - low) / (high - low));
  const line = points.map((point) => `${(((point.t - t0) / span) * 100).toFixed(1)},${y(point.v).toFixed(1)}`).join(' ');
  return {
    line,
    area: `0,${height} ${line} 100,${height}`,
    goalY: goal === null ? null : y(goal),
    /** Where the last point is, in % of the height. */
    lastY: (y(points[points.length - 1].v) / height) * 100,
  };
}

/* The demo: a room that climbs towards the target over 6 hours, and a weekday program. */
export function demoClimateTrend(current: number, target: number | null, now = Date.now()): SeriesPoint[] {
  const goal = target ?? current;
  const startAt = current - Math.max(-1.6, Math.min(1.6, (goal - current) * 0.4 + 1.2 * Math.sign(goal - current || 1)));
  return Array.from({ length: 13 }, (_, index) => {
    const share = index / 12;
    const v = startAt + (current - startAt) * (1 - (1 - share) ** 2) + Math.sin(index * 1.7) * 0.05;
    return { t: now - (12 - index) * 30 * 60_000, v: Math.round(v * 10) / 10 };
  });
}

export function demoClimateConfig(entityId: string, comfort: number): ClimateHouseConfig {
  const profiles = [
    { id: 'comfort', name: 'Comfort', zoneTargets: { demo: comfort } },
    { id: 'night', name: 'Notte', zoneTargets: { demo: 18 } },
  ];
  const day = (weekday: ClimateWeekday) => ({
    day: weekday,
    events: [
      { time: '06:30', profileId: 'comfort' },
      { time: '08:30', profileId: 'night' },
      { time: '17:00', profileId: 'comfort' },
      { time: '22:30', profileId: 'night' },
    ],
  });
  return {
    version: 1,
    zones: [],
    endpoints: [{ id: 'demo', name: 'Demo', kind: 'air_conditioner', zoneId: 'demo', circuitId: null, roles: [], entity: { primaryEntityId: entityId, relatedControls: [] }, setpointKind: 'room_temperature' }],
    circuits: [],
    generators: [],
    profiles,
    schedules: WEEKDAYS.map(day),
    strategy: null,
  } as unknown as ClimateHouseConfig;
}

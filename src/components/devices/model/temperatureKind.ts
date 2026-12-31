import type { SeriesPoint } from './sensor';

/** °F to °C, the rest as it is (as sensorFamily, kept here to avoid a cycle). */
const toCelsius = (value: number, unit?: string | null) => (`${unit ?? ''}`.includes('F') ? ((value - 32) * 5) / 9 : value);

/**
 * What a temperature measures: the air of a room, a freezer, a fridge, hot water, the outside,
 * a pool or something else. Each kind has its own normal and its own advice, so a freezer at −18°
 * is fine and a boiler at 60° is not "hot" like a room.
 */
export type TemperatureKind = 'room' | 'freezer' | 'fridge' | 'hotWater' | 'outdoor' | 'pool' | 'other';

export const TEMPERATURE_KINDS: readonly TemperatureKind[] = ['room', 'freezer', 'fridge', 'hotWater', 'outdoor', 'pool', 'other'];

/** Where the choice of a kind is kept: the options of the entity in the registry of Home Assistant. */
export const TEMPERATURE_KIND_OPTION = { domain: 'domusos', key: 'temperature_kind' } as const;

export type TemperatureKindSpec = {
  /** °C: the band that is normal, drawn on the bar; null without one. */
  normal: [number, number] | null;
  /** °C: above it the thing is too warm; null when it never is. */
  hot: number | null;
  /** °C: below it the thing is too cold; null when it never is. */
  cold: number | null;
  /** °C: the ends of the bar; null to use the lowest and highest of the day. */
  scale: [number, number] | null;
};

/** The kinds that are not a room; a room keeps the comfort of SENSOR_ALERT_THRESHOLDS.temperature. */
export const TEMPERATURE_KIND_SPECS: Record<Exclude<TemperatureKind, 'room'>, TemperatureKindSpec> = {
  freezer: { normal: [-30, -15], hot: -12, cold: null, scale: [-30, 0] },
  fridge: { normal: [1, 6], hot: 8, cold: 0, scale: [-2, 12] },
  hotWater: { normal: [45, 75], hot: 85, cold: 40, scale: [20, 95] },
  outdoor: { normal: null, hot: 35, cold: 2, scale: null },
  pool: { normal: [24, 30], hot: 30, cold: 24, scale: [16, 36] },
  /** "Solo il valore". */
  other: { normal: null, hot: null, cold: null, scale: null },
};

export function isTemperatureKind(value: unknown): value is TemperatureKind {
  return typeof value === 'string' && (TEMPERATURE_KINDS as readonly string[]).includes(value);
}

// The names that say the kind, tried in this order.
const NAMED: Array<[Exclude<TemperatureKind, 'room'>, RegExp]> = [
  ['freezer', /freez|congel|surgel/i],
  ['fridge', /frigo|fridge|frigor|refriger|k[üu]hl/i],
  ['pool', /piscin|\bpool\b|swimming/i],
  ['hotWater', /boiler|bollit|\bacs\b|acqua[\s_-]*calda|hot[\s_-]*water|\bdhw\b|puffer|accum|caldaia|scaldabagno|scalda[\s_-]*acqua|water[\s_-]*heater/i],
  ['outdoor', /estern|outdoor|outside|exterior|fuori|\bout\b/i],
  ['other', /mandata|ritorno|\bflow\b|return|forno|oven|serbat|tank|cpu|processor|invert|motor|engine|\bnas\b|server|disk|acqua|water/i],
];

/** The kind a name says and the pattern that found it, or null. */
export const namedTemperatureKind = (text: string) => NAMED.find(([, pattern]) => pattern.test(text)) ?? null;

/**
 * The kind of a temperature: the one chosen for it, else the one its name says, else a room when
 * every value is one a room can have (−5…42 °C), else something else.
 */
export function resolveTemperatureKind(input: {
  name?: string | null;
  entityId?: string | null;
  value: number | null;
  unit?: string | null;
  history?: SeriesPoint[];
  chosen?: TemperatureKind | null;
}): TemperatureKind {
  if (input.chosen && isTemperatureKind(input.chosen)) return input.chosen;
  const text = `${input.name ?? ''} ${input.entityId ?? ''}`;
  const named = namedTemperatureKind(text);
  if (named) return named[0];
  const roomLike = [input.value, ...(input.history ?? []).map((point) => point.v)].every((value) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return true;
    const celsius = toCelsius(value, input.unit);
    return celsius > -5 && celsius < 42;
  });
  return roomLike ? 'room' : 'other';
}

/** Whether a temperature, in °C, is too warm or too cold for its kind (not a room). */
export function temperatureKindState(kind: Exclude<TemperatureKind, 'room'>, celsius: number): 'hot' | 'cold' | null {
  const spec = TEMPERATURE_KIND_SPECS[kind];
  if (spec.hot !== null && celsius > spec.hot) return 'hot';
  if (spec.cold !== null && celsius < spec.cold) return 'cold';
  return null;
}

/** The limits of a kind for resolveSensorAlert; nothing for a room, which keeps its comfort. */
export function kindLimitsOf(kind: TemperatureKind) {
  if (kind === 'room') return undefined;
  const { hot, cold } = TEMPERATURE_KIND_SPECS[kind];
  return { kind, hot, cold };
}

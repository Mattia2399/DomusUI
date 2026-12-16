import type { SeriesPoint } from './sensor';
import { toCelsius } from './sensorFamily';

/** Names of what holds water, food or machines, or stands outside: not a room to live in. */
const NOT_A_ROOM = /boiler|bollit|\bacs\b|acqua|water|puffer|accum|caldaia|mandata|ritorno|flow|return|forno|oven|frigo|fridge|freez|congel|piscin|pool|serbat|tank|cpu|invert|motor|engine|estern|outdoor|outside|fuori/i;

/**
 * Whether a temperature is the air of a room, which has an ideal and advice: not a boiler at 60°,
 * a freezer or the outside. Its name, or a value no room reaches, says it.
 */
export function isRoomTemperature(input: { name?: string | null; value: number | null; unit?: string | null; history?: SeriesPoint[] }) {
  if (input.name && NOT_A_ROOM.test(input.name)) return false;
  return [input.value, ...(input.history ?? []).map((point) => point.v)].every((value) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return true;
    const celsius = toCelsius(value, input.unit);
    return celsius > -5 && celsius < 42;
  });
}

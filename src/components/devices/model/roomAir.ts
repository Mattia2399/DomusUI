import type { SeriesPoint } from './sensor';
import { resolveTemperatureKind, type TemperatureKind } from './temperatureKind';

/**
 * Whether a temperature is the air of a room, which has an ideal and advice: not a boiler at 60°,
 * a freezer or the outside. The kind chosen for it, its name, or a value no room reaches, says it.
 */
export function isRoomTemperature(input: {
  name?: string | null;
  entityId?: string | null;
  value: number | null;
  unit?: string | null;
  history?: SeriesPoint[];
  chosen?: TemperatureKind | null;
}) {
  return resolveTemperatureKind(input) === 'room';
}

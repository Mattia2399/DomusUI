import type { SeriesPoint } from './sensor';
import { isMeteredPower, SENSOR_ALERT_THRESHOLDS, type SensorFamily } from './sensorFamily';
import { isTemperatureKind, namedTemperatureKind, resolveTemperatureKind, TEMPERATURE_KIND_OPTION, type TemperatureKind } from './temperatureKind';

/*
 * What a sensor measures ("Tipo"): a power is the whole house, one appliance or the solar panels; a
 * humidity a room, a bathroom, the soil or the outside. Each has its own normal, so an oven at 3 kW is
 * not "near the limit" of the meter. Domus reads it from the name; a choice made in the edit mode of a
 * card is kept in the options of the entity and holds wherever the sensor appears.
 * `other` is "Solo il valore": the number and its line, no word and no warning.
 */
export type SensorKind =
  | TemperatureKind
  | 'house' | 'appliance' | 'solar'
  | 'bath' | 'soil'
  | 'irrigation'
  | 'device' | 'phone' | 'store'
  | 'wind'
  | 'door' | 'window' | 'garage' | 'gate'
  | 'smoke' | 'gas' | 'leak';

export type SensorKindInput = {
  entityId: string;
  family: SensorFamily;
  deviceClass?: string | null;
  unit?: string | null;
  /** The name on the card, then the one of Home Assistant. */
  name?: string | null;
  friendlyName?: string | null;
  value: number | null;
  history?: SeriesPoint[];
  /** The card has the power of the meter: it is the whole house. */
  hasMeter?: boolean;
};

/** Why the automatic type is that one: a word of the name, Home Assistant, a value of a room, or nothing better. */
export type SensorKindReason = { by: 'name'; word: string } | { by: 'ha' } | { by: 'value' } | { by: 'usual' };

/** Every type but those of a temperature, which keep their own key. */
export const SENSOR_KIND_KEY = 'sensor_kind';

const NONE: readonly SensorKind[] = [];
const TEMPERATURE: readonly TemperatureKind[] = ['room', 'hotWater', 'fridge', 'freezer', 'outdoor', 'pool', 'other'];
const POWER: readonly SensorKind[] = ['house', 'appliance', 'solar', 'other'];
const HUMIDITY: readonly SensorKind[] = ['room', 'bath', 'soil', 'outdoor', 'other'];
const WATER: readonly SensorKind[] = ['house', 'irrigation', 'other'];
const GAS: readonly SensorKind[] = ['house', 'other'];
const BATTERY: readonly SensorKind[] = ['device', 'phone', 'store', 'other'];
const WIND: readonly SensorKind[] = ['wind', 'other'];
const OPENING: readonly SensorKind[] = ['door', 'window', 'garage', 'gate'];
const SAFETY: readonly SensorKind[] = ['smoke', 'gas', 'leak'];
const ALL = new Set<string>([...TEMPERATURE, ...POWER, ...HUMIDITY, ...WATER, ...BATTERY, ...WIND, ...OPENING, ...SAFETY]);

const SAFETY_KIND: Record<string, SensorKind> = { smoke: 'smoke', gas: 'gas', moisture: 'leak' };
const OPENING_KIND: Record<string, SensorKind> = { door: 'door', window: 'window', garage_door: 'garage' };
/** The device class whose words and icon a chosen type takes. */
const KIND_CLASS: Partial<Record<SensorKind, string>> = {
  door: 'door', window: 'window', garage: 'garage_door', gate: 'gate', smoke: 'smoke', gas: 'gas', leak: 'moisture',
};

/** The types a sensor can have; none for a family that has only one way to be read. */
export function sensorKindsOf({ family, deviceClass, unit }: Pick<SensorKindInput, 'family' | 'deviceClass' | 'unit'>): readonly SensorKind[] {
  const cls = deviceClass ?? '';
  switch (family) {
    case 'temperature':
      return cls === 'temperature_delta' ? NONE : TEMPERATURE;
    case 'energy':
      return isMeteredPower(cls, unit) ? POWER : NONE;
    case 'humidity':
      return unit === '%' ? HUMIDITY : NONE;
    case 'water':
      return cls === 'volume_storage' ? NONE : cls === 'gas' ? GAS : WATER;
    case 'battery':
      return BATTERY;
    case 'weather':
      return cls === 'wind_speed' || cls === 'speed' ? WIND : NONE;
    case 'opening':
      return OPENING;
    case 'safety':
      return SAFETY_KIND[cls] ? SAFETY : NONE;
    default:
      return NONE;
  }
}

// The names that say the type, tried in this order: what is precise comes before "casa".
const NAMED: Partial<Record<SensorFamily, Array<[SensorKind, RegExp]>>> = {
  energy: [
    ['solar', /solar|solaire|fotovolt|photovolt|pannell[oi]|\bpv\b|inverter/i],
    ['appliance', /forno|oven|\bfour\b|lavatric|lavastovigl|lave[\s-]|asciugatric|washer|washing|dryer|dishwasher|frigo|fridge|freezer|congel|boiler|scaldabagno|caldaia|\btv\b|televis|\bpc\b|computer|server|presa|plug|prise|stuf|heater|condizionat|clima|\bac\b|microond|microwave|piano cottura|induzion|bollitore|kettle|pompa|pump|lampad|luc[ei]\b|light|wallbox|charger|colonnina/i],
    ['house', /\bcasa\b|\bhome\b|\bhouse\b|maison|contator|\bmeter\b|compteur|linky|\brete\b|\bgrid\b|r[ée]seau|total|general|preliev|import|mains/i],
  ],
  humidity: [
    ['soil', /terren|terricc|\bsoil\b|moisture|\bsol\b|piant[ae]\b|\bplants?\b|plante|\bvas[oi]\b|\bpot\b|ficus|basilico|\borto\b|aiuol|prato|\blawn\b/i],
    ['bath', /bagno|\bbath|doccia|shower|douche|salle de bain|lavander|laundry/i],
    ['outdoor', /estern|outdoor|outside|ext[ée]rieur|fuori|giardin|garden|jardin|balcon|terrazz|terrace/i],
  ],
  water: [['irrigation', /irrig|giardin|garden|jardin|arros|sprinkler|\borto\b|prato|\blawn\b|gocciol/i]],
  battery: [
    ['store', /accumul|powerwall|batteria (di )?casa|home[\s-]battery|house[\s-]battery|storage|inverter|solar|fotovolt|stockage/i],
    ['phone', /phone|telefon|t[ée]l[ée]phone|cellular|smartphone|ipad|tablet|pixel|galaxy/i],
    ['device', /telecomand|remote|sensor|capteur|porta\b|finestra|door|window|pulsant|button/i],
  ],
  opening: [
    ['gate', /cancell|\bgate\b|portail/i],
    ['garage', /garage|\bbox\b/i],
    ['window', /finestr|window|fen[êe]tre/i],
    ['door', /\bport[ae]\b|\bdoor\b|porte|ingresso/i],
  ],
};

/** "Potenza" alone, with nothing else that says whose it is: the whole house. */
const PLAIN_POWER = /^\s*(potenza|consum[oi]|power|consumption|puissance|consommation)(\s+(attuale|istantane[ao]|elettric[ao]|current|instantan[ée]e?))?\s*$/i;

/** What is said when neither the name nor Home Assistant tells more. */
const USUAL: Partial<Record<SensorFamily, SensorKind>> = { energy: 'appliance', humidity: 'room', water: 'house', battery: 'device', opening: 'door' };

/** The whole words a match falls in: "boil" in "Boiler bagno" gives "Boiler". */
function wordAt(text: string, pattern: RegExp) {
  const match = pattern.exec(text);
  if (!match) return '';
  const start = text.lastIndexOf(' ', match.index) + 1;
  const end = text.indexOf(' ', match.index + match[0].trimEnd().length);
  return text.slice(start, end < 0 ? undefined : end).trim();
}

const sourcesOf = ({ name, friendlyName, entityId }: SensorKindInput) =>
  [name, friendlyName, (entityId.split('.')[1] ?? '').replace(/_/g, ' ')].filter((text): text is string => Boolean(text?.trim()));

/** The type Domus gives a sensor by itself, and why; null for a family without types. */
export function automaticSensorKind(input: SensorKindInput): { kind: SensorKind; reason: SensorKindReason } | null {
  if (sensorKindsOf(input).length === 0) return null;
  const { family } = input;
  const cls = input.deviceClass ?? '';
  const sources = sourcesOf(input);
  if (family === 'temperature') {
    const kind = resolveTemperatureKind({ name: sources.join(' '), entityId: input.entityId, value: input.value, unit: input.unit, history: input.history });
    const named = namedTemperatureKind(`${sources.join(' ')} ${input.entityId}`);
    const word = named ? sources.map((text) => wordAt(text, named[1])).find(Boolean) : undefined;
    return { kind, reason: word ? { by: 'name', word } : { by: 'value' } };
  }
  if (family === 'weather') return { kind: 'wind', reason: { by: 'ha' } };
  if (family === 'safety') return { kind: SAFETY_KIND[cls], reason: { by: 'ha' } };
  // A gate has no class of its own in Home Assistant: only its name says it.
  const patterns = OPENING_KIND[cls] ? NAMED.opening!.slice(0, 1) : NAMED[family] ?? [];
  for (const text of sources) {
    for (const [kind, pattern] of patterns) {
      const word = wordAt(text, pattern);
      if (word) return { kind, reason: { by: 'name', word } };
    }
  }
  if (OPENING_KIND[cls]) return { kind: OPENING_KIND[cls], reason: { by: 'ha' } };
  if (family === 'humidity' && cls === 'moisture') return { kind: 'soil', reason: { by: 'ha' } };
  if (family === 'energy') {
    const plain = sources.slice(0, -1).find((text) => PLAIN_POWER.test(text));
    if (plain) return { kind: 'house', reason: { by: 'name', word: plain.trim() } };
    if (input.hasMeter) return { kind: 'house', reason: { by: 'usual' } };
  }
  return { kind: USUAL[family] ?? 'other', reason: { by: 'usual' } };
}

/** The type of a sensor: the one chosen for it when it fits, else the automatic one. */
export function resolveSensorKind(input: SensorKindInput, chosen?: SensorKind | null): SensorKind | null {
  if (chosen && sensorKindsOf(input).includes(chosen)) return chosen;
  return automaticSensorKind(input)?.kind ?? null;
}

/** The class that gives an opening or a detector its words and icon. The alarm of a detector never changes. */
export function classOfKind(deviceClass: string, kind: SensorKind | null) {
  return (kind && KIND_CLASS[kind]) ?? deviceClass;
}

/** The type kept in the options of a registry entry, or null. */
export function chosenSensorKind(options: Record<string, unknown> | undefined | null): SensorKind | null {
  const own = options?.[TEMPERATURE_KIND_OPTION.domain];
  if (!own || typeof own !== 'object') return null;
  const { [TEMPERATURE_KIND_OPTION.key]: temperature, [SENSOR_KIND_KEY]: other } = own as Record<string, unknown>;
  if (isTemperatureKind(temperature)) return temperature;
  return typeof other === 'string' && ALL.has(other) ? (other as SensorKind) : null;
}

/** The normal band of a humidity: the ideal of a room, or that of a bathroom or of the soil. */
export function humidityBand(kind: SensorKind | null): [number, number] {
  const { ideal, dry, bathHumid, soilDry, soilWet } = SENSOR_ALERT_THRESHOLDS.humidity;
  return kind === 'bath' ? [dry, bathHumid] : kind === 'soil' ? [soilDry, soilWet] : ideal;
}

/** A battery whose charge goes down by design, or that was asked to stay quiet: never "to change". */
export const isQuietBattery = (kind: SensorKind | null) => kind === 'store' || kind === 'other';

export type IrrigationConfigurationZone = {
  id: string;
  name: string;
  entityId: string;
  soilMoistureEntityId?: string;
  [key: string]: unknown;
};

export type IrrigationProgram = {
  id: string;
  name: string;
  enabled: boolean;
  days: string[];
  startTime: string;
  zones: { zoneId: string; minutes: number }[];
};

export const IRRIGATION_MINIMUM_MAX_DURATION_MIN = 5;
export const IRRIGATION_ABSOLUTE_MAX_DURATION_MIN = 60;

export type IrrigationConfigurationModel = {
  rainSensorEnabled: boolean;
  blockOnRainSensorUnavailable: boolean;
  maximumManualDurationMin: number;
  maxConcurrentZones: number;
  parallelSafetyAcknowledged: boolean;
  rainDuringCycle: 'stop_immediately' | 'finish_active';
  seasonalPercent?: number;
  rainSensorEntityId: string;
  weatherEntityId: string;
  humidityEntityId: string;
  outdoorTempEntityId: string;
  soilMoistureEntityId: string;
  waterUsageEntityId: string;
  waterAverageEntityId: string;
  zones: IrrigationConfigurationZone[];
  programs?: IrrigationProgram[];
};

export type IrrigationEntityState = {
  state?: unknown;
  stateLabel?: unknown;
  last_changed?: unknown;
  last_updated?: unknown;
  rawAttributes?: Record<string, unknown>;
  attributes?: Record<string, unknown>;
  [key: string]: unknown;
};

export type IrrigationConfigurationField = Exclude<
  keyof IrrigationConfigurationModel,
  | 'zones'
  | 'programs'
  | 'seasonalPercent'
  | 'rainSensorEnabled'
  | 'blockOnRainSensorUnavailable'
  | 'maximumManualDurationMin'
  | 'maxConcurrentZones'
  | 'parallelSafetyAcknowledged'
  | 'rainDuringCycle'
>;

export type IrrigationConfigurationIssue = {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  field?: IrrigationConfigurationField;
  zoneId?: string;
};

const UNAVAILABLE_STATES = new Set(['', 'unknown', 'unavailable']);

const FIELD_KEYWORDS: Record<IrrigationConfigurationField, readonly string[]> = {
  rainSensorEntityId: ['rain', 'pioggia', 'precipitation', 'wet', 'acqua'],
  weatherEntityId: ['home', 'casa', 'weather', 'meteo', 'forecast'],
  humidityEntityId: ['outdoor', 'esterna', 'humidity', 'umidita', 'giardino'],
  outdoorTempEntityId: ['outdoor', 'esterna', 'temperature', 'temperatura', 'giardino'],
  soilMoistureEntityId: ['soil', 'terreno', 'moisture', 'umidita', 'garden', 'giardino'],
  waterUsageEntityId: ['irrigation', 'irrigazione', 'water', 'acqua', 'usage', 'consumo'],
  waterAverageEntityId: ['irrigation', 'irrigazione', 'water', 'acqua', 'average', 'media'],
};

function entityAttributes(entity: IrrigationEntityState | null | undefined) {
  return entity?.rawAttributes ?? entity?.attributes ?? {};
}

export function formatIrrigationEntityStateLabel(value: unknown, locale = 'it') {
  const source = `${value ?? ''}`.trim();
  if (!source) return 'N/D';
  const normalized = source.replace(',', '.');
  if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i.test(normalized)) return source;
  const numericValue = Number(normalized);
  if (!Number.isFinite(numericValue)) return source;
  return numericValue.toLocaleString(locale, {
    maximumFractionDigits: 2,
    useGrouping: true,
  });
}

export function getIrrigationEntityMetadata(
  entityId: string,
  states: Record<string, IrrigationEntityState>,
) {
  const normalizedId = entityId.trim();
  const entity = states[normalizedId];
  const attributes = entityAttributes(entity);
  const friendlyName = typeof attributes.friendly_name === 'string' && attributes.friendly_name.trim()
    ? attributes.friendly_name.trim()
    : normalizedId.split('.').pop()?.replace(/_/g, ' ') || normalizedId;
  const state = `${entity?.state ?? ''}`.trim();
  const rawStateLabel = entity?.stateLabel ?? state;
  const unit = typeof attributes.unit_of_measurement === 'string' ? attributes.unit_of_measurement.trim() : '';
  const deviceClass = typeof attributes.device_class === 'string' ? attributes.device_class.trim().toLowerCase() : '';

  return {
    entityId: normalizedId,
    friendlyName,
    state,
    stateLabel: formatIrrigationEntityStateLabel(
      /^[-+]?(?:\d+(?:[.,]\d+)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(state)
        ? state
        : rawStateLabel,
    ),
    unit,
    deviceClass,
    exists: Boolean(entity),
    available: Boolean(entity) && !UNAVAILABLE_STATES.has(state.toLowerCase()),
  };
}

function scoreKeywordMatch(source: string, keywords: readonly string[]) {
  return keywords.reduce((score, keyword, index) => (
    source.includes(keyword) ? score + Math.max(8, 28 - index * 3) : score
  ), 0);
}

function scoreGlobalEntity(
  field: IrrigationConfigurationField,
  entityId: string,
  states: Record<string, IrrigationEntityState>,
) {
  const metadata = getIrrigationEntityMetadata(entityId, states);
  const searchable = `${entityId} ${metadata.friendlyName} ${metadata.deviceClass}`.toLowerCase();
  let score = scoreKeywordMatch(searchable, FIELD_KEYWORDS[field]);

  if (metadata.available) score += 16;
  if (field === 'rainSensorEntityId' && entityId.startsWith('binary_sensor.')) score += 35;
  if (field === 'weatherEntityId' && entityId.startsWith('weather.')) score += 60;
  if (field === 'humidityEntityId' && metadata.deviceClass === 'humidity') score += 55;
  if (field === 'outdoorTempEntityId' && metadata.deviceClass === 'temperature') score += 55;
  if (field === 'soilMoistureEntityId' && ['moisture', 'humidity'].includes(metadata.deviceClass)) score += 42;
  if (
    (field === 'waterUsageEntityId' || field === 'waterAverageEntityId') &&
    ['water', 'volume', 'water_consumption'].includes(metadata.deviceClass)
  ) score += 48;
  if (field === 'waterAverageEntityId' && /(average|media|mean)/.test(searchable)) score += 35;
  if (field === 'waterUsageEntityId' && /(total|usage|consumo|consumption)/.test(searchable)) score += 28;
  return score;
}

function scoreZoneEntity(entityId: string, states: Record<string, IrrigationEntityState>) {
  const metadata = getIrrigationEntityMetadata(entityId, states);
  const searchable = `${entityId} ${metadata.friendlyName} ${metadata.deviceClass}`.toLowerCase();
  let score = metadata.available ? 16 : 0;
  if (entityId.startsWith('valve.')) score += 70;
  if (entityId.startsWith('switch.')) score += 38;
  if (entityId.startsWith('input_boolean.')) score += 18;
  score += scoreKeywordMatch(searchable, ['irrigation', 'irrigazione', 'valve', 'valvola', 'zone', 'zona', 'sprinkler', 'garden', 'giardino', 'pump', 'pompa']);
  return score;
}

export function rankIrrigationEntityOptions(
  field: IrrigationConfigurationField | 'zoneEntityId',
  options: readonly string[],
  states: Record<string, IrrigationEntityState>,
) {
  return Array.from(new Set(options.map((entityId) => entityId.trim()).filter(Boolean)))
    .map((entityId) => ({
      entityId,
      score: field === 'zoneEntityId'
        ? scoreZoneEntity(entityId, states)
        : scoreGlobalEntity(field, entityId, states),
    }))
    // Numbers as numbers: "Presa 2" before "Presa 10".
    .sort((first, second) => second.score - first.score || first.entityId.localeCompare(second.entityId, undefined, { numeric: true }))
    .map(({ entityId }) => entityId);
}

function bestIrrigationEntitySuggestion(
  field: IrrigationConfigurationField | 'zoneEntityId',
  options: readonly string[],
  states: Record<string, IrrigationEntityState>,
) {
  const ranked = Array.from(new Set(options.map((entityId) => entityId.trim()).filter(Boolean)))
    .map((entityId) => ({
      entityId,
      score: field === 'zoneEntityId'
        ? scoreZoneEntity(entityId, states)
        : scoreGlobalEntity(field, entityId, states),
    }))
    .sort((first, second) => second.score - first.score || first.entityId.localeCompare(second.entityId));
  const minimumScore = field === 'weatherEntityId' ? 50 : field === 'zoneEntityId' ? 58 : 42;
  return ranked[0] && ranked[0].score >= minimumScore ? ranked[0].entityId : '';
}

const WATER_UNITS = new Set(['l', 'ml', 'm³', 'm3', 'gal', 'ft³', 'ft3', 'ccf']);
const VALVE_WORDS = /(irrig|valv|valve|zona|zone|sprinkl|giardin|garden|pomp|pump|rubinet|tap|acqua|water|goccia|drip)/;

/** Without accents and capitals, so "umidita" finds "Umidità". */
const plainText = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Whether an entity is of the kind a role asks for: a rain sensor, a forecast, a humidity, a water meter, a
 * valve. Only these are offered at first (docs/design/irrigazione/irrigazione-prototipo.html, sheetPick); the
 * others come with a search.
 */
export function fitsIrrigationRole(
  field: IrrigationConfigurationField | 'zoneEntityId',
  entityId: string,
  states: Record<string, IrrigationEntityState>,
) {
  const domain = entityId.split('.')[0] ?? '';
  const metadata = getIrrigationEntityMetadata(entityId, states);
  const text = plainText(`${entityId} ${metadata.friendlyName}`);
  const unit = metadata.unit.toLowerCase();
  switch (field) {
    case 'rainSensorEntityId':
      return domain === 'binary_sensor' && (metadata.deviceClass === 'moisture' || /(rain|pioggia|precipit|pluie)/.test(text));
    case 'weatherEntityId':
      return domain === 'weather';
    case 'humidityEntityId':
      return domain === 'sensor' && metadata.deviceClass === 'humidity';
    case 'outdoorTempEntityId':
      return domain === 'sensor' && metadata.deviceClass === 'temperature';
    case 'soilMoistureEntityId':
      return domain === 'sensor' && (metadata.deviceClass === 'moisture'
        || (metadata.deviceClass === 'humidity' && /(soil|terreno|suolo|sol |terra|prato|lawn|orto)/.test(`${text} `)));
    case 'waterUsageEntityId':
    case 'waterAverageEntityId':
      return domain === 'sensor' && (['water', 'volume', 'water_consumption'].includes(metadata.deviceClass) || WATER_UNITS.has(unit));
    case 'zoneEntityId':
      return domain === 'valve' || (['switch', 'input_boolean'].includes(domain) && VALVE_WORDS.test(text));
    default:
      return false;
  }
}

export type IrrigationEntityChoices = {
  /** The entities to show, best first. */
  shown: string[];
  /** How many answer, beyond those shown. */
  hidden: number;
  /** The one the app would choose by itself ("Trovato da solo"), when there is one. */
  suggested: string;
  /** No search and only the entities of the right kind; false when none fits and every one is offered. */
  onlyFitting: boolean;
};

/** How many entities a choice shows at once, before asking to search. */
export const IRRIGATION_ENTITY_CHOICES_SHOWN = 40;

/**
 * The entities to offer for a role: without a search only those of the right kind, the one found by itself
 * first; with a search every entity of the domain whose name or id has all the words. The current one is
 * always there, so the choice can be read.
 */
export function irrigationEntityChoices(
  field: IrrigationConfigurationField | 'zoneEntityId',
  options: readonly string[],
  states: Record<string, IrrigationEntityState>,
  { query = '', current = '', limit = IRRIGATION_ENTITY_CHOICES_SHOWN, taken }: {
    query?: string;
    current?: string;
    limit?: number;
    /** Already used elsewhere (the valve of another zone): still shown, never the one found by itself. */
    taken?: ReadonlySet<string>;
  } = {},
): IrrigationEntityChoices {
  const ranked = rankIrrigationEntityOptions(field, options, states);
  const suggestion = bestIrrigationEntitySuggestion(field, taken ? options.filter((entityId) => !taken.has(entityId)) : options, states);
  const words = plainText(query).split(/\s+/).filter(Boolean);
  let pool: string[];
  let onlyFitting = false;
  if (words.length) {
    pool = ranked.filter((entityId) => {
      const text = plainText(`${entityId} ${getIrrigationEntityMetadata(entityId, states).friendlyName}`);
      return words.every((word) => text.includes(word));
    });
  } else {
    const fitting = ranked.filter((entityId) => fitsIrrigationRole(field, entityId, states));
    onlyFitting = fitting.length > 0;
    pool = onlyFitting ? fitting : ranked;
    // The one found by itself first, even when its kind is not certain.
    if (suggestion) pool = [suggestion, ...pool.filter((entityId) => entityId !== suggestion)];
  }
  const shown = pool.slice(0, limit);
  const currentId = current.trim();
  if (!words.length && currentId && !shown.includes(currentId)) shown.unshift(currentId);
  return { shown, hidden: Math.max(0, pool.length - limit), suggested: suggestion, onlyFitting };
}

export function applyIrrigationEntitySuggestions(
  config: IrrigationConfigurationModel,
  optionGroups: {
    binarySensorOptions: readonly string[];
    weatherOptions: readonly string[];
    sensorOptions: readonly string[];
    zoneEntityOptions: readonly string[];
  },
  states: Record<string, IrrigationEntityState>,
): IrrigationConfigurationModel {
  const availableIds = new Set([
    ...optionGroups.binarySensorOptions,
    ...optionGroups.weatherOptions,
    ...optionGroups.sensorOptions,
    ...optionGroups.zoneEntityOptions,
  ]);
  const optionSource: Record<IrrigationConfigurationField, readonly string[]> = {
    rainSensorEntityId: optionGroups.binarySensorOptions,
    weatherEntityId: optionGroups.weatherOptions,
    humidityEntityId: optionGroups.sensorOptions,
    outdoorTempEntityId: optionGroups.sensorOptions,
    soilMoistureEntityId: optionGroups.sensorOptions,
    waterUsageEntityId: optionGroups.sensorOptions,
    waterAverageEntityId: optionGroups.sensorOptions,
  };
  const next = { ...config, zones: config.zones.map((zone) => ({ ...zone })) };

  (Object.keys(optionSource) as IrrigationConfigurationField[]).forEach((field) => {
    if (next[field] && availableIds.has(next[field])) return;
    next[field] = bestIrrigationEntitySuggestion(field, optionSource[field], states);
  });

  const rankedZones = rankIrrigationEntityOptions('zoneEntityId', optionGroups.zoneEntityOptions, states)
    .filter((entityId) => bestIrrigationEntitySuggestion('zoneEntityId', [entityId], states) === entityId);
  const usedZoneEntities = new Set(next.zones.map((zone) => zone.entityId).filter((entityId) => availableIds.has(entityId)));
  let candidateIndex = 0;
  next.zones = next.zones.map((zone) => {
    if (zone.entityId && availableIds.has(zone.entityId)) return zone;
    while (rankedZones[candidateIndex] && usedZoneEntities.has(rankedZones[candidateIndex])) candidateIndex += 1;
    const entityId = rankedZones[candidateIndex] ?? '';
    if (entityId) usedZoneEntities.add(entityId);
    candidateIndex += 1;
    return { ...zone, entityId };
  });

  return next;
}

export function validateIrrigationConfiguration(
  config: IrrigationConfigurationModel,
  states: Record<string, IrrigationEntityState>,
  options: { allowDemoActuators?: boolean } = {},
): IrrigationConfigurationIssue[] {
  const issues: IrrigationConfigurationIssue[] = [];
  if (
    !Number.isFinite(config.maximumManualDurationMin) ||
    config.maximumManualDurationMin < IRRIGATION_MINIMUM_MAX_DURATION_MIN ||
    config.maximumManualDurationMin > IRRIGATION_ABSOLUTE_MAX_DURATION_MIN
  ) {
    issues.push({ severity: 'error', code: 'invalid_max_duration', message: 'La durata massima deve essere compresa tra 5 e 60 minuti.' });
  }
  if (config.rainSensorEnabled && !config.rainSensorEntityId.trim()) {
    issues.push({ severity: 'error', code: 'missing_rain_sensor', field: 'rainSensorEntityId', message: 'La protezione pioggia richiede un sensore associato.' });
  }
  const configuredActuators = config.zones.filter((zone) => zone.entityId.trim()).length;
  if (!Number.isInteger(config.maxConcurrentZones) || config.maxConcurrentZones < 1 || config.maxConcurrentZones > Math.max(1, configuredActuators)) {
    issues.push({ severity: 'error', code: 'invalid_concurrency', message: 'Il numero di zone simultanee supera le zone collegate.' });
  }
  if (config.maxConcurrentZones > 1 && !config.parallelSafetyAcknowledged) {
    issues.push({ severity: 'error', code: 'missing_parallel_ack', message: 'Conferma che l’impianto supporti la portata richiesta da più zone simultanee.' });
  }

  const expectedDomains: Record<IrrigationConfigurationField, string> = {
    rainSensorEntityId: 'binary_sensor',
    weatherEntityId: 'weather',
    humidityEntityId: 'sensor',
    outdoorTempEntityId: 'sensor',
    soilMoistureEntityId: 'sensor',
    waterUsageEntityId: 'sensor',
    waterAverageEntityId: 'sensor',
  };
  (Object.keys(expectedDomains) as IrrigationConfigurationField[]).forEach((field) => {
    const entityId = config[field].trim();
    if (entityId && !entityId.startsWith(`${expectedDomains[field]}.`)) {
      issues.push({
        severity: 'error',
        code: 'invalid_global_domain',
        field,
        message: `${entityId} non è compatibile con questo campo. È richiesta un’entità ${expectedDomains[field]}.*.`,
      });
    }
  });

  const configuredZoneEntities = new Set<string>();
  config.zones.forEach((zone, index) => {
    const entityId = zone.entityId.trim();
    if (!entityId) {
      issues.push({ severity: 'error', code: 'missing_zone_entity', zoneId: zone.id, message: `${zone.name || `Zona ${index + 1}`}: associa una valvola o uno switch.` });
      return;
    }
    const actuatorPattern = options.allowDemoActuators
      ? /^(valve|switch|input_boolean)\./
      : /^(valve|switch)\./;
    if (!actuatorPattern.test(entityId)) {
      issues.push({ severity: 'error', code: 'invalid_zone_domain', zoneId: zone.id, message: `${zone.name || `Zona ${index + 1}`}: il dominio ${entityId.split('.')[0] || 'sconosciuto'} non può controllare una zona.` });
    }
    if (configuredZoneEntities.has(entityId)) {
      issues.push({ severity: 'error', code: 'duplicate_zone_entity', zoneId: zone.id, message: `${entityId} è associata a più zone.` });
    }
    configuredZoneEntities.add(entityId);
  });

  const selectedEntities = [
    config.rainSensorEntityId,
    config.weatherEntityId,
    config.humidityEntityId,
    config.outdoorTempEntityId,
    config.soilMoistureEntityId,
    config.waterUsageEntityId,
    config.waterAverageEntityId,
    ...config.zones.flatMap((zone) => [zone.entityId, zone.soilMoistureEntityId ?? '']),
  ].map((entityId) => entityId.trim()).filter(Boolean);

  Array.from(new Set(selectedEntities)).forEach((entityId) => {
    const metadata = getIrrigationEntityMetadata(entityId, states);
    if (!metadata.exists) {
      issues.push({ severity: 'warning', code: 'entity_missing', message: `${entityId} non è presente negli stati ricevuti da Home Assistant.` });
    } else if (!metadata.available) {
      issues.push({ severity: 'warning', code: 'entity_unavailable', message: `${metadata.friendlyName} è attualmente non disponibile.` });
    }
  });

  return issues;
}

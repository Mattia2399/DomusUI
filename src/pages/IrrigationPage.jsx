import React from 'react';
import { motion } from 'framer-motion';
import { GlassSheet } from '../components/ui/GlassSheet';
import PageFrame from '../components/ui/PageFrame';
import DeferredGlassLoader from '../components/ui/DeferredGlassLoader';
import { PageHeader, PageHeaderButton, PageHeaderChip } from '../components/ui/PageHeader';
import SubPage from '../components/ui/SubPage';
import './IrrigationPage.css';
import { IrrigationTodayFacts, IrrigationTodayHero, IrrigationTodayUpcoming, IrrigationTodayZones } from '../components/apps/irrigation/IrrigationToday';
import { IrrigationRunSheet } from '../components/apps/irrigation/IrrigationRunSheet';
import { buildIrrigationToday } from '../components/apps/irrigation/irrigationTodayModel';
import { IrrigationZoneSheet } from '../components/apps/irrigation/IrrigationZoneSheet';
import IrrigationSettingsPage from '../components/apps/irrigation/IrrigationSettingsPage';
import IrrigationProgramsPage from '../components/apps/irrigation/IrrigationProgramsPage';
import IrrigationConsumptionPage from '../components/apps/irrigation/IrrigationConsumptionPage';
import IrrigationActivityPage from '../components/apps/irrigation/IrrigationActivityPage';
import { IrrigationMigrationSheet } from '../components/apps/irrigation/IrrigationMigrationSheet';
import { GlassList } from '../components/ui/GlassList';
import { GlassListRow } from '../components/ui/GlassListRow';
import { buildIrrigationConsumptionSeries, irrigationConsumptionPeriodDays, irrigationConsumptionPeriodStart, waterUnitMultiplier } from '../components/apps/irrigation/irrigationConsumptionModel';
import { IRRIGATION_ABSOLUTE_MAX_DURATION_MIN, IRRIGATION_MINIMUM_MAX_DURATION_MIN, formatIrrigationEntityStateLabel } from '../components/apps/irrigation/irrigationConfigurationModel';
import { createHaAppConfigurationsRepository, IRRIGATION_CONFIGURATION_CACHE_KEY, IRRIGATION_DEMO_CONFIGURATION_CACHE_KEY } from '../services/haAppConfigurationsRepository';
import { normalizeHassUrl } from '../services/haLive';
import { IRRIGATION_CORE_TYPES, callIrrigationCoreCommand, fromIrrigationCoreDocument, getIrrigationCoreConfig, getIrrigationCoreState, isIrrigationCoreState, isIrrigationCoreDocument, saveIrrigationCoreConfig, previewIrrigationLegacyMigration } from '../services/irrigationCoreClient';
import { useI18n } from '../i18n/I18nProvider';
import { useCan } from '../security/AccessControlProvider';
import { useInNavigationBar } from '../navigation/useInNavigationBar';
import { useAmbient } from '../theme/ambient/AmbientProvider';
import { resolveIrrigationAmbient } from '../components/apps/irrigation/irrigationAmbient';
import { CloudRain, Droplets, Flower2, Leaf, LeafyGreen, Plus, Sprout, Settings, TreePine, Trees, TriangleAlert, Waves, X } from 'lucide-react';
import { FunctionResetSection } from '../components/functionReset/FunctionResetSection';
import { takeIrrigationSetupStarted } from '../components/apps/irrigation/setup/irrigationSetupHandoff';

const containerVariants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.1, delayChildren: 0.08 } },
};

const cardVariants = {
  hidden: { opacity: 0, y: 18, scale: 0.985 },
  visible: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] } },
};



const IRRIGATION_SECTION_ROUTES = {
  overview: '/irrigation',
  calendar: '/irrigation/calendar',
  usage: '/irrigation/consumption',
  activity: '/irrigation/activity',
  configuration: '/irrigation/settings',
};

const IRRIGATION_DEMO_ZONE_NAME_KEYS = {
  'north-lawn': 'irrigation.demoZone.north-lawn',
  'entry-flowerbeds': 'irrigation.demoZone.entry-flowerbeds',
  'smart-garden': 'irrigation.demoZone.smart-garden',
  'perimeter-hedge': 'irrigation.demoZone.perimeter-hedge',
};

const IRRIGATION_ZONE_ICON_OPTIONS = [
  { key: 'sprout', label: 'Germoglio', icon: Sprout },
  { key: 'leaf', label: 'Foglia', icon: Leaf },
  { key: 'leafy-green', label: 'Fogliame', icon: LeafyGreen },
  { key: 'flower-2', label: 'Fiore', icon: Flower2 },
  { key: 'tree-pine', label: 'Pino', icon: TreePine },
  { key: 'trees', label: 'Alberi', icon: Trees },
];

const IRRIGATION_ZONE_ICON_COMPONENTS = {
  ...Object.fromEntries(IRRIGATION_ZONE_ICON_OPTIONS.map((option) => [option.key, option.icon])),
  droplets: Droplets,
  rain: CloudRain,
  waves: Waves,
};

const IRRIGATION_ZONE_STATUS_VALUES = new Set(['active', 'idle', 'scheduled', 'alert']);
const DEFAULT_NEW_ZONE_ICON_KEY = 'sprout';

const DEFAULT_IRRIGATION_ZONES = [
  {
    id: 'north-lawn',
    name: 'Prato Nord',
    detail: 'In corso (5m / 15m)',
    progress: 33,
    status: 'active',
    enabled: true,
    iconKey: 'tree-pine',
    entityId: 'switch.irrigation_north_lawn',
    manualDurationMin: 15,
    days: ['mon', 'wed', 'fri'],
    startTimes: ['05:30'],
    baseDuration: 15,
  },
  {
    id: 'entry-flowerbeds',
    name: 'Aiuole Ingresso',
    detail: 'Ultima attivazione: 2 ore fa',
    status: 'idle',
    enabled: false,
    iconKey: 'flower-2',
    entityId: 'switch.irrigation_entry_beds',
    manualDurationMin: 10,
    days: ['tue', 'thu', 'sat'],
    startTimes: ['06:00'],
    baseDuration: 10,
  },
  {
    id: 'smart-garden',
    name: 'Orto Smart',
    detail: 'Prossimo ciclo: Domani 05:30',
    status: 'scheduled',
    enabled: false,
    iconKey: 'sprout',
    entityId: 'switch.irrigation_smart_garden',
    manualDurationMin: 12,
    days: ['mon', 'thu', 'sun'],
    startTimes: ['05:45'],
    baseDuration: 12,
  },
  {
    id: 'perimeter-hedge',
    name: 'Siepe Perimetrale',
    detail: 'Anomalia pressione rilevata',
    status: 'alert',
    enabled: false,
    iconKey: 'trees',
    entityId: 'switch.irrigation_perimeter_hedge',
    manualDurationMin: 8,
    days: ['tue', 'fri'],
    startTimes: ['06:15'],
    baseDuration: 8,
  },
];

const WATER_USAGE_BARS = [52, 74, 63, 100, 47, 65, 32];
const IRRIGATION_CONSUMPTION_CACHE_TTL_MS = 5 * 60 * 1000;
const IRRIGATION_CONSUMPTION_SESSION_CACHE_PREFIX = 'domusui.irrigation.consumption-history.v1:';
const IRRIGATION_WEEKDAY_TOKENS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const IRRIGATION_JS_DAY_TO_TOKEN = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const IRRIGATION_JS_DAY_TO_SHORT = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
const DEFAULT_ZONE_DAYS = ['mon', 'wed', 'fri'];
const DEFAULT_ZONE_START_TIMES = ['05:30'];
const DEFAULT_ZONE_BASE_DURATION = 10;

const DEFAULT_IRRIGATION_CONFIG = {
  rainSensorEnabled: true,
  blockOnRainSensorUnavailable: true,
  maximumManualDurationMin: 30,
  maxConcurrentZones: 1,
  parallelSafetyAcknowledged: false,
  rainDuringCycle: 'stop_immediately',
  rainSensorEntityId: 'binary_sensor.rain_sensor',
  weatherEntityId: '',
  humidityEntityId: 'sensor.outdoor_humidity',
  outdoorTempEntityId: 'sensor.outdoor_temperature',
  soilMoistureEntityId: 'sensor.soil_moisture',
  waterUsageEntityId: 'sensor.irrigation_water_usage_l',
  waterAverageEntityId: 'sensor.irrigation_water_average_l',
  zones: DEFAULT_IRRIGATION_ZONES.map((zone) => ({ ...zone })),
};

function buildDemoIrrigationPrograms(zones) {
  if (!zones.length) return [];
  return [
    {
      id: 'demo-morning', name: 'Mattina', enabled: true,
      days: ['mon', 'wed', 'fri'], startTime: '05:30',
      zones: zones.slice(0, 2).map((zone) => ({ zoneId: zone.id, minutes: zone.baseDuration ?? 10 })),
    },
    ...(zones[2] ? [{
      id: 'demo-garden', name: 'Orto', enabled: true,
      days: ['tue', 'thu', 'sat'], startTime: '06:00',
      zones: zones.slice(2, 4).map((zone) => ({ zoneId: zone.id, minutes: zone.baseDuration ?? 10 })),
    }] : []),
  ];
}

function buildLegacyIrrigationProgramPreview(zones, maximumMinutes) {
  return zones.flatMap((zone) => normalizeStartTimes(zone.startTimes, []).map((startTime, index) => ({
    id: `legacy-${zone.id}-${index}`,
    name: zone.name,
    enabled: zone.enabled !== false,
    days: normalizeWeekdays(zone.days, []),
    startTime,
    zones: [{ zoneId: zone.id, minutes: clamp(
      Math.round(toNumberOrUndefined(zone.baseDuration) ?? zone.manualDurationMin ?? DEFAULT_ZONE_BASE_DURATION),
      1,
      maximumMinutes,
    ) }],
  })));
}

function toErrorMessage(error, fallback) {
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }
  return fallback;
}


function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function normalizeEntityId(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function getIrrigationRuntimeConfigurationConflict(currentConfig, nextConfig, sessions, t) {
  if (!Array.isArray(sessions) || sessions.length === 0) return null;
  if (
    currentConfig.maxConcurrentZones !== nextConfig.maxConcurrentZones ||
    currentConfig.parallelSafetyAcknowledged !== nextConfig.parallelSafetyAcknowledged
  ) {
    return t('irrigation.notify.activeConcurrencyBlocked');
  }
  if (
    currentConfig.rainSensorEnabled !== nextConfig.rainSensorEnabled ||
    currentConfig.rainSensorEntityId !== nextConfig.rainSensorEntityId ||
    currentConfig.blockOnRainSensorUnavailable !== nextConfig.blockOnRainSensorUnavailable ||
    currentConfig.rainDuringCycle !== nextConfig.rainDuringCycle
  ) {
    return t('irrigation.notify.activeRainProtectionBlocked');
  }
  const currentZones = new Map(currentConfig.zones.map((zone) => [zone.id, zone]));
  const nextZones = new Map(nextConfig.zones.map((zone) => [zone.id, zone]));
  for (const session of sessions) {
    const currentZone = currentZones.get(session.zoneId);
    const nextZone = nextZones.get(session.zoneId);
    const name = currentZone?.name || session.zoneId || t('irrigation.summary.zoneFallback');
    if (!nextZone) return t('irrigation.notify.activeZoneRemovalBlocked', { name });
    if (currentZone?.entityId !== nextZone.entityId) {
      return t('irrigation.notify.activeZoneActuatorBlocked', { name });
    }
  }
  return null;
}

function normalizeZoneName(value, fallback) {
  if (typeof value !== 'string') {
    return fallback;
  }
  const trimmed = value.trim();
  return trimmed || fallback;
}

function sanitizeZoneId(value, fallback) {
  const source = typeof value === 'string' ? value.trim().toLowerCase() : '';
  const sanitized = source
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return sanitized || fallback;
}

function buildUniqueZoneId(existingZones, candidateId) {
  const usedIds = new Set(existingZones.map((zone) => zone.id));
  const baseId = sanitizeZoneId(candidateId, `zona-${existingZones.length + 1}`);
  if (!usedIds.has(baseId)) {
    return baseId;
  }

  let suffix = 2;
  while (usedIds.has(`${baseId}-${suffix}`)) {
    suffix += 1;
  }
  return `${baseId}-${suffix}`;
}

function cloneZoneList(zones) {
  return zones.map((zone) => ({ ...zone }));
}

function cloneDefaultIrrigationZones() {
  return cloneZoneList(DEFAULT_IRRIGATION_ZONES);
}

function normalizeIrrigationZone(rawZone, index, fallbackZone = DEFAULT_IRRIGATION_ZONES[index]) {
  const source = rawZone && typeof rawZone === 'object' ? rawZone : {};
  const fallback = fallbackZone ?? {
    id: `zona-${index + 1}`,
    name: `Zona ${index + 1}`,
    detail: 'Nessun ciclo programmato',
    progress: 0,
    status: 'idle',
    enabled: false,
    iconKey: DEFAULT_NEW_ZONE_ICON_KEY,
    entityId: '',
    soilMoistureEntityId: '',
    manualDurationMin: 10,
    days: [...DEFAULT_ZONE_DAYS],
    startTimes: [...DEFAULT_ZONE_START_TIMES],
    baseDuration: DEFAULT_ZONE_BASE_DURATION,
  };

  const statusSource = typeof source.status === 'string' ? source.status.trim().toLowerCase() : '';
  const iconSource = typeof source.iconKey === 'string' ? source.iconKey.trim().toLowerCase() : '';
  const progressSource =
    toNumberOrUndefined(source.progress) ??
    toNumberOrUndefined(source.rawProgress) ??
    toNumberOrUndefined(source.defaultProgress);
  const manualDurationSource =
    toNumberOrUndefined(source.manualDurationMin) ??
    toNumberOrUndefined(source.manual_duration_min) ??
    toNumberOrUndefined(source.manualDuration);
  const baseDurationSource =
    toNumberOrUndefined(source.baseDuration) ??
    toNumberOrUndefined(source.base_duration) ??
    toNumberOrUndefined(source.duration);

  return {
    id: sanitizeZoneId(source.id, fallback.id),
    name: normalizeZoneName(source.name, fallback.name),
    detail: normalizeZoneName(source.detail, fallback.detail),
    progress: clamp(Math.round(progressSource ?? fallback.progress ?? 0), 0, 100),
    status: IRRIGATION_ZONE_STATUS_VALUES.has(statusSource) ? statusSource : fallback.status,
    enabled: typeof source.enabled === 'boolean' ? source.enabled : Boolean(fallback.enabled),
    iconKey: IRRIGATION_ZONE_ICON_COMPONENTS[iconSource] ? iconSource : fallback.iconKey,
    entityId: normalizeEntityId(source.entityId ?? source.entity_id ?? source.zoneEntity ?? fallback.entityId),
    soilMoistureEntityId: normalizeEntityId(
      source.soilMoistureEntityId ?? source.soil_moisture_entity_id ?? fallback.soilMoistureEntityId,
    ),
    manualDurationMin: clamp(
      Math.round(manualDurationSource ?? fallback.manualDurationMin ?? 10),
      1,
      IRRIGATION_ABSOLUTE_MAX_DURATION_MIN,
    ),
    days: normalizeWeekdays(source.days ?? source.selectedDays, fallback.days ?? DEFAULT_ZONE_DAYS),
    startTimes: normalizeStartTimes(
      source.startTimes ?? source.start_times ?? source.scheduleTimes,
      fallback.startTimes ?? DEFAULT_ZONE_START_TIMES,
    ),
    baseDuration: clamp(
      Math.round(baseDurationSource ?? fallback.baseDuration ?? fallback.manualDurationMin ?? DEFAULT_ZONE_BASE_DURATION),
      1,
      IRRIGATION_ABSOLUTE_MAX_DURATION_MIN,
    ),
  };
}

function cloneDefaultIrrigationConfig() {
  const zones = cloneDefaultIrrigationZones();
  return {
    ...DEFAULT_IRRIGATION_CONFIG,
    zones,
    programs: buildDemoIrrigationPrograms(zones),
  };
}

function normalizeIrrigationConfig(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const legacyZoneSource = Array.isArray(source.zoneEntityIds) ? source.zoneEntityIds : [];
  const zonesSource = Array.isArray(source.zones) ? source.zones : [];
  const migratedLegacyZones = legacyZoneSource.length
    ? DEFAULT_IRRIGATION_ZONES.map((zone, index) => ({
        ...zone,
        entityId: normalizeEntityId(legacyZoneSource[index] ?? zone.entityId),
      }))
    : [];
  const normalizedZonesSource = zonesSource.length ? zonesSource
    : migratedLegacyZones.length ? migratedLegacyZones
      : Array.isArray(source.zones) ? [] : DEFAULT_IRRIGATION_ZONES;
  const normalizedZones = normalizedZonesSource.map(
    (zone, index) => normalizeIrrigationZone(zone, index),
  );

  const usedIds = new Set();
  const zones = normalizedZones.map((zone, index) => {
    let nextId = sanitizeZoneId(zone.id, `zona-${index + 1}`);
    let suffix = 2;
    while (usedIds.has(nextId)) {
      nextId = `${sanitizeZoneId(zone.id, 'zona')}-${suffix}`;
      suffix += 1;
    }
    usedIds.add(nextId);
    return {
      ...zone,
      id: nextId,
    };
  });

  return {
    rainSensorEnabled:
      typeof source.rainSensorEnabled === 'boolean'
        ? source.rainSensorEnabled
        : typeof source.rainBypass === 'boolean'
          ? !source.rainBypass
          : DEFAULT_IRRIGATION_CONFIG.rainSensorEnabled,
    blockOnRainSensorUnavailable:
      typeof source.blockOnRainSensorUnavailable === 'boolean'
        ? source.blockOnRainSensorUnavailable
        : DEFAULT_IRRIGATION_CONFIG.blockOnRainSensorUnavailable,
    maximumManualDurationMin: clamp(
      Math.round(
        toNumberOrUndefined(source.maximumManualDurationMin) ??
        toNumberOrUndefined(source.maxManualDurationMin) ??
        DEFAULT_IRRIGATION_CONFIG.maximumManualDurationMin,
      ),
      IRRIGATION_MINIMUM_MAX_DURATION_MIN,
      IRRIGATION_ABSOLUTE_MAX_DURATION_MIN,
    ),
    maxConcurrentZones: clamp(
      Math.round(toNumberOrUndefined(source.maxConcurrentZones) ?? 1),
      1,
      Math.max(1, zones.filter((zone) => normalizeEntityId(zone.entityId)).length),
    ),
    parallelSafetyAcknowledged: source.parallelSafetyAcknowledged === true,
    rainDuringCycle: source.rainDuringCycle === 'finish_active' ? 'finish_active' : 'stop_immediately',
    seasonalPercent: clamp(Math.round(toNumberOrUndefined(source.seasonalPercent) ?? 100), 50, 150),
    rainSensorEntityId: normalizeEntityId(
      source.rainSensorEntityId ?? source.globalRainSensor ?? DEFAULT_IRRIGATION_CONFIG.rainSensorEntityId,
    ),
    weatherEntityId: normalizeEntityId(
      source.weatherEntityId ?? source.globalWeatherEntity ?? DEFAULT_IRRIGATION_CONFIG.weatherEntityId,
    ),
    humidityEntityId: normalizeEntityId(
      source.humidityEntityId ?? source.globalHumiditySensor ?? DEFAULT_IRRIGATION_CONFIG.humidityEntityId,
    ),
    outdoorTempEntityId: normalizeEntityId(
      source.outdoorTempEntityId ?? source.globalTempSensor ?? DEFAULT_IRRIGATION_CONFIG.outdoorTempEntityId,
    ),
    soilMoistureEntityId: normalizeEntityId(
      source.soilMoistureEntityId ?? source.soilMoistureSensor ?? DEFAULT_IRRIGATION_CONFIG.soilMoistureEntityId,
    ),
    waterUsageEntityId: normalizeEntityId(
      source.waterUsageEntityId ?? source.waterConsumptionSensor ?? DEFAULT_IRRIGATION_CONFIG.waterUsageEntityId,
    ),
    waterAverageEntityId: normalizeEntityId(source.waterAverageEntityId ?? DEFAULT_IRRIGATION_CONFIG.waterAverageEntityId),
    zones,
    ...(Array.isArray(source.programs) ? {
      programs: source.programs.map((program) => ({
        ...program,
        days: Array.isArray(program.days) ? [...program.days] : [],
        zones: Array.isArray(program.zones) ? program.zones.map((step) => ({ ...step })) : [],
      })),
    } : {}),
  };
}

function readStoredIrrigationConfig(runtimeMode = 'real') {
  const fallback = runtimeMode === 'demo'
    ? cloneDefaultIrrigationConfig()
    : cloneEmptyRealIrrigationConfig();
  if (typeof window === 'undefined') {
    return fallback;
  }
  const cacheKey = runtimeMode === 'demo'
    ? IRRIGATION_DEMO_CONFIGURATION_CACHE_KEY
    : IRRIGATION_CONFIGURATION_CACHE_KEY;
  const raw = window.localStorage.getItem(cacheKey);
  if (!raw) {
    return fallback;
  }
  try {
    const normalized = normalizeIrrigationConfig(JSON.parse(raw));
    if (runtimeMode === 'demo' && !Array.isArray(normalized.programs)) {
      return { ...normalized, programs: buildDemoIrrigationPrograms(normalized.zones) };
    }
    return runtimeMode !== 'demo' && isUntouchedIrrigationDemoConfig(normalized)
      ? cloneEmptyRealIrrigationConfig()
      : normalized;
  } catch {
    return fallback;
  }
}

function toNumberOrUndefined(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string') {
    const normalized = value.trim().replace(',', '.');
    if (!normalized) {
      return undefined;
    }
    const parsed = Number.parseFloat(normalized);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return undefined;
}

function isEntityOnState(state) {
  const normalized = `${state ?? ''}`.trim().toLowerCase();
  return ['on', 'open', 'running', 'active', 'true', 'wet', 'detected'].includes(normalized);
}

function isEntityUnavailableState(state) {
  const normalized = `${state ?? ''}`.trim().toLowerCase();
  return normalized === 'unavailable' || normalized === 'unknown' || normalized === '';
}

function formatEntityName(entityId) {
  const source = (entityId.split('.').pop() ?? entityId).replace(/_/g, ' ').trim();
  if (!source) {
    return 'Entita';
  }
  return source.charAt(0).toUpperCase() + source.slice(1);
}

function resolveEntityDisplayName(entityId, entity, fallback) {
  const friendlyName =
    typeof entity?.rawAttributes?.friendly_name === 'string' ? entity.rawAttributes.friendly_name.trim() : '';
  if (friendlyName) {
    return friendlyName;
  }
  if (entityId) {
    return formatEntityName(entityId);
  }
  return fallback;
}

function resolveNumericEntityValue(states, entityId, fallback) {
  const normalizedId = normalizeEntityId(entityId);
  if (!normalizedId) {
    return fallback;
  }
  const entity = states?.[normalizedId];
  if (!entity) {
    return fallback;
  }
  return (
    toNumberOrUndefined(entity.numericValue) ??
    toNumberOrUndefined(entity.currentValue) ??
    toNumberOrUndefined(entity.targetValue) ??
    toNumberOrUndefined(entity.state) ??
    fallback
  );
}

function resolveBooleanEntityValue(states, entityId, fallback = false) {
  const normalizedId = normalizeEntityId(entityId);
  if (!normalizedId) {
    return fallback;
  }
  const entity = states?.[normalizedId];
  if (!entity) {
    return fallback;
  }
  return isEntityOnState(entity.state);
}



function isValidTimeToken(value) {
  return typeof value === 'string' && /^([01]\d|2[0-3]):([0-5]\d)$/.test(value.trim());
}

function normalizeWeekdays(days, fallback = DEFAULT_ZONE_DAYS) {
  const source = Array.isArray(days) ? days : [];
  const normalized = source
    .map((day) => `${day ?? ''}`.trim().toLowerCase())
    .filter((day) => IRRIGATION_WEEKDAY_TOKENS.includes(day));
  const unique = Array.from(new Set(normalized));
  if (unique.length > 0) {
    return unique;
  }
  return [...fallback];
}

function normalizeStartTimes(startTimes, fallback = DEFAULT_ZONE_START_TIMES) {
  const source = Array.isArray(startTimes) ? startTimes : [];
  const normalized = source
    .map((time) => `${time ?? ''}`.trim())
    .filter((time) => isValidTimeToken(time));
  const unique = Array.from(new Set(normalized));
  if (unique.length > 0) {
    return unique;
  }
  return [...fallback];
}

function formatForecastDayLabel(datetime, nowDate = new Date()) {
  if (typeof datetime !== 'string' || !datetime.trim()) {
    return 'oggi';
  }
  const candidateDate = new Date(datetime);
  if (Number.isNaN(candidateDate.getTime())) {
    return 'oggi';
  }

  const startOfToday = new Date(nowDate);
  startOfToday.setHours(0, 0, 0, 0);
  const startOfCandidate = new Date(candidateDate);
  startOfCandidate.setHours(0, 0, 0, 0);
  const daysDistance = Math.round((startOfCandidate.getTime() - startOfToday.getTime()) / 86400000);

  if (daysDistance <= 0) {
    return 'oggi';
  }
  if (daysDistance === 1) {
    return 'domani';
  }
  return IRRIGATION_JS_DAY_TO_SHORT[candidateDate.getDay()] ?? 'prossimi giorni';
}

function resolveRainForecastInfo(weatherEntity) {
  if (!weatherEntity || typeof weatherEntity !== 'object') {
    return null;
  }

  const forecastEntries = Array.isArray(weatherEntity.forecast)
    ? weatherEntity.forecast
    : Array.isArray(weatherEntity?.rawAttributes?.forecast)
      ? weatherEntity.rawAttributes.forecast
      : [];
  const entryWithProbability = forecastEntries.find((entry) => {
    const probability = toNumberOrUndefined(entry?.precipitationProbability ?? entry?.precipitation_probability);
    return probability !== undefined;
  });
  const fallbackEntry = forecastEntries.find((entry) => {
    const precipitation = toNumberOrUndefined(entry?.precipitation);
    return precipitation !== undefined;
  });

  const resolvedValue =
    toNumberOrUndefined(entryWithProbability?.precipitationProbability ?? entryWithProbability?.precipitation_probability) ??
    toNumberOrUndefined(weatherEntity?.rawAttributes?.precipitation_probability) ??
    toNumberOrUndefined(fallbackEntry?.precipitation);

  if (resolvedValue === undefined) {
    return null;
  }

  const dayLabel = formatForecastDayLabel(entryWithProbability?.datetime ?? fallbackEntry?.datetime);
  return {
    probability: clamp(Math.round(resolvedValue), 0, 100),
    dayLabel,
  };
}

function findNextIrrigationSlot(days, startTimes, nowDate = new Date()) {
  const normalizedDays = normalizeWeekdays(days, []);
  const normalizedTimes = normalizeStartTimes(startTimes, []);

  if (normalizedDays.length === 0 || normalizedTimes.length === 0) {
    return null;
  }

  const sortedTimes = [...normalizedTimes].sort((first, second) => first.localeCompare(second));

  for (let offset = 0; offset <= 13; offset += 1) {
    const baseDate = new Date(nowDate);
    baseDate.setHours(0, 0, 0, 0);
    baseDate.setDate(baseDate.getDate() + offset);
    const dayToken = IRRIGATION_JS_DAY_TO_TOKEN[baseDate.getDay()];

    if (!normalizedDays.includes(dayToken)) {
      continue;
    }

    for (const timeToken of sortedTimes) {
      if (!isValidTimeToken(timeToken)) {
        continue;
      }
      const [hoursText, minutesText] = timeToken.split(':');
      const hours = Number.parseInt(hoursText, 10);
      const minutes = Number.parseInt(minutesText, 10);
      const candidateDate = new Date(baseDate);
      candidateDate.setHours(hours, minutes, 0, 0);
      if (candidateDate > nowDate) {
        return {
          date: candidateDate,
          dayToken,
          timeToken,
        };
      }
    }
  }

  return null;
}

function formatNextIrrigationLabel(days, startTimes, nowDate = new Date(), locale = 'it') {
  const nextSlot = findNextIrrigationSlot(days, startTimes, nowDate);
  if (!nextSlot) {
    return ({ it: 'non programmata', en: 'not scheduled', fr: 'non programmée' })[locale] ?? 'not scheduled';
  }

  const startOfToday = new Date(nowDate);
  startOfToday.setHours(0, 0, 0, 0);
  const startOfSlotDay = new Date(nextSlot.date);
  startOfSlotDay.setHours(0, 0, 0, 0);
  const daysDistance = Math.round((startOfSlotDay.getTime() - startOfToday.getTime()) / 86400000);

  if (daysDistance === 0) {
    return `${new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(0, 'day')} ${nextSlot.timeToken}`;
  }
  if (daysDistance === 1) {
    return `${new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(1, 'day')} ${nextSlot.timeToken}`;
  }
  return `${new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(nextSlot.date)} ${nextSlot.timeToken}`;
}

function cloneEmptyRealIrrigationConfig() {
  return {
    ...cloneDefaultIrrigationConfig(),
    programs: undefined,
    rainSensorEnabled: false,
    rainSensorEntityId: '',
    weatherEntityId: '',
    humidityEntityId: '',
    outdoorTempEntityId: '',
    soilMoistureEntityId: '',
    waterUsageEntityId: '',
    waterAverageEntityId: '',
    zones: [],
  };
}

function prepareLegacyIrrigationConfigForCore(config) {
  const normalized = normalizeIrrigationConfig(config);
  const zones = normalized.zones.map((zone) => /^(valve|switch)\./.test(zone.entityId)
    ? zone
    : { ...zone, entityId: '', enabled: false });
  const maxConcurrentZones = Math.min(
    normalized.maxConcurrentZones,
    Math.max(1, zones.filter((zone) => zone.entityId).length),
  );
  return {
    ...normalized,
    zones,
    maxConcurrentZones,
    parallelSafetyAcknowledged: maxConcurrentZones > 1
      ? normalized.parallelSafetyAcknowledged
      : false,
  };
}

function isUntouchedIrrigationDemoConfig(config) {
  const normalized = normalizeIrrigationConfig(config);
  return normalized.zones.length === DEFAULT_IRRIGATION_ZONES.length &&
    normalized.zones.every((zone, index) => zone.entityId === DEFAULT_IRRIGATION_ZONES[index]?.entityId) &&
    normalized.rainSensorEntityId === DEFAULT_IRRIGATION_CONFIG.rainSensorEntityId &&
    normalized.humidityEntityId === DEFAULT_IRRIGATION_CONFIG.humidityEntityId &&
    normalized.outdoorTempEntityId === DEFAULT_IRRIGATION_CONFIG.outdoorTempEntityId;
}




function resolveOptionalNumericEntityValue(states, entityId) {
  return resolveNumericEntityValue(states, entityId, null);
}

function getEntityAttributes(entity) {
  return entity?.rawAttributes ?? entity?.attributes ?? {};
}

function buildDemoConsumptionSeries(period) {
  const source = period === '7d'
    ? WATER_USAGE_BARS
    : period === '30d'
      ? [55, 68, 42, 76, 62, 88, 51, 70, 59, 81, 46, 65, 72, 57, 39]
      : [48, 55, 67, 74, 82, 96, 100, 91, 73, 61, 52, 46];
  const total = period === '7d' ? 1240 : period === '30d' ? 5314 : 64657;
  const weight = source.reduce((sum, value) => sum + value, 0);
  const monthNames = ['Set', 'Ott', 'Nov', 'Dic', 'Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago'];
  return source.map((value, index) => ({
    key: `demo-${period}-${index}`,
    label: period === '7d'
      ? ['Lu', 'Ma', 'Me', 'Gi', 'Ve', 'Sa', 'Do'][index]
      : period === '12m'
        ? monthNames[index]
        : `${index * 2 + 1}`,
    value: Math.round((total * value / Math.max(weight, 1)) * 10) / 10,
  }));
}

function buildConsumptionSnapshotBars(points) {
  const values = Array.isArray(points)
    ? points.slice(-7).map((point) => Math.max(0, Number(point?.value) || 0))
    : [];
  if (!values.length) return [];
  const maximum = Math.max(...values, 0);
  const normalized = values.map((value) => maximum > 0 ? Math.round((value / maximum) * 100) : 0);
  return [...Array(Math.max(0, 7 - normalized.length)).fill(0), ...normalized];
}

function readConsumptionHistorySessionCache(cacheKey) {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(`${IRRIGATION_CONSUMPTION_SESSION_CACHE_PREFIX}${cacheKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Number.isFinite(parsed?.updatedAt) || !Array.isArray(parsed?.points)) return null;
    const points = parsed.points
      .filter((point) => point && typeof point.key === 'string' && typeof point.label === 'string' && Number.isFinite(point.value))
      .map((point) => ({ key: point.key, label: point.label, value: point.value }));
    return points.length ? { points, updatedAt: parsed.updatedAt } : null;
  } catch {
    return null;
  }
}

function writeConsumptionHistorySessionCache(cacheKey, value) {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      `${IRRIGATION_CONSUMPTION_SESSION_CACHE_PREFIX}${cacheKey}`,
      JSON.stringify(value),
    );
  } catch {
    // A disabled or full browser cache must never block live HA data.
  }
}

/** The old "Gestisci zone" (/zones/manage, /zones/edit): Impostazioni with Zone e valvole open. */
function irrigationRouteOpensZones(pathLike) {
  try {
    const parsed = new URL(pathLike || '/irrigation', 'http://dashboard.local');
    return [parsed.pathname, parsed.hash.replace(/^#/, '')].some((candidate) =>
      /\/irrigation\/zones?\/(manage|edit)(\/|$)/i.test(`/${candidate ?? ''}`.replace(/\/+/g, '/')));
  } catch {
    return false;
  }
}

function resolveIrrigationSectionFromTarget(pathLike) {
  const fallback = 'overview';
  try {
    const parsed = new URL(pathLike || '/irrigation', 'http://dashboard.local');
    const candidates = [parsed.pathname, parsed.hash.replace(/^#/, '')];
    for (const candidate of candidates) {
      const segments = `${candidate ?? ''}`
        .split('/')
        .map((entry) => entry.trim().toLowerCase())
        .filter(Boolean);
      const irrigationIndex = segments.findIndex((entry) => entry === 'irrigation');
      if (irrigationIndex === -1) continue;
      const token = segments[irrigationIndex + 1] ?? '';
      if (!token || token === 'overview') return 'overview';
      // The old pages of the zones: Oggi shows every zone, and they are changed in Impostazioni.
      if (token === 'zones' || token === 'zone') {
        return irrigationRouteOpensZones(pathLike) ? 'configuration' : 'overview';
      }
      if (token === 'calendar' || token === 'schedule') return 'calendar';
      if (token === 'consumption' || token === 'usage' || token === 'consumi') return 'usage';
      if (token === 'activity' || token === 'history' || token === 'registro') return 'activity';
      if (token === 'settings' || token === 'configuration' || token === 'config') return 'configuration';
    }
  } catch {
    return fallback;
  }
  return fallback;
}

function resolveIrrigationSectionFromLocation() {
  if (typeof window === 'undefined') return 'overview';
  return resolveIrrigationSectionFromTarget(window.location.href);
}

function navigateTo(path) {
  if (typeof window === 'undefined') {
    return;
  }
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const currentRoute = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (normalized === currentRoute) {
    return;
  }

  window.history.pushState({}, '', normalized);
  window.dispatchEvent(new PopStateEvent('popstate'));
  console.log(`Navigating to ${normalized}`);
}


function IrrigationDashboardView({
  canConfigureApps = false,
  currentUserId = null,
  runtimeMode = 'real',
  haConnected = false,
  haStates = {},
  haEntityIds = [],
  haUrl = '',
  haToken = '',
  onCallService,
  onCallApi,
  onSubscribeApi,
  onNotify,
  navigationRoute = '',
  originRoute = null,
  onNavigate = navigateTo,
}) {
  // irrigation.control in the interface; the integration decides every command again.
  const canControlIrrigation = useCan('irrigation.control');
  // The ‹ only when Irrigazione is not in the bar of this device: then it came from Casa (REGOLE-app.md §3).
  const inNavigationBar = useInNavigationBar('irrigation');
  const { locale, t } = useI18n();
  // App settings live in the dedicated house-wide configuration page.
  const [activeWorkspaceSection, setActiveWorkspaceSection] = React.useState(() => {
    const initialSection = navigationRoute
      ? resolveIrrigationSectionFromTarget(navigationRoute)
      : resolveIrrigationSectionFromLocation();
    return initialSection;
  });
  const previousSectionRef = React.useRef('overview');
  const entryHistoryIndexRef = React.useRef(
    typeof window !== 'undefined' && Number.isInteger(window.history.state?.idx)
      ? window.history.state.idx
      : null,
  );
  const [masterControlState, setMasterControlState] = React.useState('stopped');
  const [irrigationConfig, setIrrigationConfig] = React.useState(() => readStoredIrrigationConfig(runtimeMode));
  const [irrigationConfigurationDraft, setIrrigationConfigurationDraft] = React.useState(
    () => readStoredIrrigationConfig(runtimeMode),
  );
  const [zoneEnabled, setZoneEnabled] = React.useState(() =>
    Object.fromEntries(irrigationConfig.zones.map((zone) => [zone.id, Boolean(zone.enabled)])),
  );
  const [manualZoneSessions, setManualZoneSessions] = React.useState({});
  const [manualNowTs, setManualNowTs] = React.useState(() => Date.now());
  const [zoneCommandPending, setZoneCommandPending] = React.useState({});
  const [selectedZoneId, setSelectedZoneId] = React.useState(null);
  const [selectedZoneDuration, setSelectedZoneDuration] = React.useState(10);
  const [configurationStatus, setConfigurationStatus] = React.useState(haConnected ? 'loading' : 'offline');
  const [configurationRevision, setConfigurationRevision] = React.useState(null);
  const [irrigationCoreStatus, setIrrigationCoreStatus] = React.useState(
    runtimeMode === 'demo' ? 'demo' : 'loading',
  );
  const [irrigationCoreState, setIrrigationCoreState] = React.useState(null);
  const [legacyMigrationGuideOpen, setLegacyMigrationGuideOpen] = React.useState(false);
  const [legacyRemovalPreparing, setLegacyRemovalPreparing] = React.useState(false);
  const [legacyImportConfiguration, setLegacyImportConfiguration] = React.useState(null);
  const [migrationOpen, setMigrationOpen] = React.useState(false);
  const [migrationPreview, setMigrationPreview] = React.useState(null);
  const [migrationError, setMigrationError] = React.useState(null);
  const [migrationBusy, setMigrationBusy] = React.useState(false);
  const migrationPendingRef = React.useRef(false);
  const migrationRequired = Boolean(legacyImportConfiguration || irrigationCoreState?.legacyMigrationRequired);
  const [irrigationActionFeedback, setIrrigationActionFeedback] = React.useState(null);
  const [persistedConfigurationSignature, setPersistedConfigurationSignature] = React.useState('');
  const [consumptionPeriod, setConsumptionPeriod] = React.useState('7d');
  const [consumptionHistory, setConsumptionHistory] = React.useState({
    status: runtimeMode === 'demo' ? 'available' : 'empty',
    points: runtimeMode === 'demo' ? buildDemoConsumptionSeries('7d') : [],
    isRefreshing: false,
    isStale: false,
    updatedAt: runtimeMode === 'demo' ? Date.now() : null,
  });
  const consumptionHistoryCacheRef = React.useRef(new Map());
  const manualZoneTimeoutsRef = React.useRef({});
  const programCommandPendingRef = React.useRef(false);
  const irrigationActionFeedbackTimerRef = React.useRef(null);
  const synchronizedCoreRevisionRef = React.useRef(null);
  const haStatesRef = React.useRef(haStates);
  const [runSheetOpen, setRunSheetOpen] = React.useState(false);
  // "Nuovo" in the header of Programmi: each tap opens the editor of a new program.
  const [newProgramRequest, setNewProgramRequest] = React.useState(0);
  // "Modifica la zona" of the panel of a zone: Impostazioni opens with the editor of that zone.
  // Also the old "Gestisci zone" (/zones/manage) and its link in Consumi: Impostazioni with Zone e valvole open.
  // «Ricomincia da zero» and «Ripristina» change the Core document: read it again.
  const [coreReload, setCoreReload] = React.useState(0);
  const reloadIrrigationCore = React.useCallback(() => setCoreReload((value) => value + 1), []);
  const [settingsRequest, setSettingsRequest] = React.useState(() =>
    irrigationRouteOpensZones(navigationRoute ?? (typeof window === 'undefined' ? '' : window.location.href)) ? { kind: 'zones' } : null);
  const clearSettingsRequest = React.useCallback(() => setSettingsRequest(null), []);
  const configuredConsumptionEntityId = normalizeEntityId(irrigationConfig.waterUsageEntityId);
  const configuredConsumptionEntity = configuredConsumptionEntityId ? haStates[configuredConsumptionEntityId] : null;
  const configuredConsumptionUnit = getEntityAttributes(configuredConsumptionEntity).unit_of_measurement ?? '';
  const navigateRef = React.useRef(onNavigate);
  navigateRef.current = onNavigate;
  React.useEffect(() => {
    // Once, when the page opens after «Avvia l'Irrigazione».
    if (takeIrrigationSetupStarted() && typeof onNotify === 'function') onNotify('success', t('irrigation.setup.started'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const publishIrrigationActionFeedback = React.useCallback((type, message) => {
    const normalizedMessage = String(message ?? '').trim();
    if (!normalizedMessage) return;
    if (typeof onNotify === 'function') {
      onNotify(type === 'error' ? 'alert' : type, normalizedMessage);
    }
    setIrrigationActionFeedback({ type, message: normalizedMessage, id: Date.now() });
    if (irrigationActionFeedbackTimerRef.current) {
      window.clearTimeout(irrigationActionFeedbackTimerRef.current);
    }
    irrigationActionFeedbackTimerRef.current = window.setTimeout(() => {
      setIrrigationActionFeedback(null);
      irrigationActionFeedbackTimerRef.current = null;
    }, 5000);
  }, [onNotify]);

  const applyIrrigationCoreState = React.useCallback((state) => {
    if (!isIrrigationCoreState(state)) return;
    setIrrigationCoreState(state);
    setMasterControlState(state.mode === 'enabled' ? 'running' : state.mode);
    const now = Date.now();
    setManualZoneSessions(Object.fromEntries(state.sessions.map((session) => {
      const parsedDeadline = session.deadline ? Date.parse(session.deadline) : Number.NaN;
      const remainingSeconds = Math.max(0, Number(session.remainingSeconds) || 0);
      return [session.zoneId, {
        startedAt: session.startedAt ? Date.parse(session.startedAt) : now,
        endAt: Number.isFinite(parsedDeadline) ? parsedDeadline : now + remainingSeconds * 1000,
        deadlineKnown: Number.isFinite(parsedDeadline),
        durationMin: session.durationMin,
        remainingSeconds,
        state: session.state,
      }];
    })));
    setManualNowTs(now);
  }, []);

  React.useEffect(() => () => {
    if (irrigationActionFeedbackTimerRef.current) {
      window.clearTimeout(irrigationActionFeedbackTimerRef.current);
    }
  }, []);
  const resolveConfiguredZoneName = React.useCallback((zone, index) => {
    const demoKey = runtimeMode === 'demo' ? IRRIGATION_DEMO_ZONE_NAME_KEYS[zone?.id] : null;
    return demoKey ? t(demoKey) : zone?.name?.trim() || t('irrigation.summary.zoneNumber', { count: index + 1 });
  }, [runtimeMode, t]);

  React.useEffect(() => {
    if (!navigationRoute) return;
    const nextSection = resolveIrrigationSectionFromTarget(navigationRoute);
    setActiveWorkspaceSection(nextSection);
    if (irrigationRouteOpensZones(navigationRoute)) setSettingsRequest({ kind: 'zones' });
  }, [navigationRoute]);

  React.useEffect(() => {
    if (navigationRoute) return undefined;
    const syncSection = () => {
      const nextSection = resolveIrrigationSectionFromLocation();
      setActiveWorkspaceSection(nextSection);
      if (irrigationRouteOpensZones(window.location.href)) setSettingsRequest({ kind: 'zones' });
    };
    window.addEventListener('popstate', syncSection);
    window.addEventListener('hashchange', syncSection);
    return () => {
      window.removeEventListener('popstate', syncSection);
      window.removeEventListener('hashchange', syncSection);
    };
  }, [navigationRoute]);

  React.useEffect(() => {
    haStatesRef.current = haStates;
  }, [haStates]);

  React.useEffect(() => {
    if (!['overview', 'usage'].includes(activeWorkspaceSection)) return undefined;

    if (runtimeMode === 'demo') {
      setConsumptionHistory({
        status: 'available',
        points: buildDemoConsumptionSeries(consumptionPeriod),
        isRefreshing: false,
        isStale: false,
        updatedAt: Date.now(),
      });
      return undefined;
    }

    const entityId = configuredConsumptionEntityId;
    const cacheScope = `${normalizeHassUrl(haUrl) || (typeof window !== 'undefined' ? window.location.origin : 'embedded')}|${currentUserId ?? 'anonymous'}`;
    const cacheKey = `${cacheScope}|${entityId}|${configuredConsumptionUnit}|${consumptionPeriod}`;
    let cached = consumptionHistoryCacheRef.current.get(cacheKey) ?? null;
    if (!cached) {
      cached = readConsumptionHistorySessionCache(cacheKey);
      if (cached) consumptionHistoryCacheRef.current.set(cacheKey, cached);
    }

    if (!haConnected) {
      setConsumptionHistory(cached
        ? { status: 'available', points: cached.points, isRefreshing: false, isStale: true, updatedAt: cached.updatedAt }
        : { status: 'offline', points: [], isRefreshing: false, isStale: false, updatedAt: null });
      return undefined;
    }

    if (!entityId || !configuredConsumptionEntity) {
      setConsumptionHistory({ status: 'empty', points: [], isRefreshing: false, isStale: false, updatedAt: null });
      return undefined;
    }

    if (typeof onCallApi !== 'function') {
      setConsumptionHistory(cached
        ? { status: 'available', points: cached.points, isRefreshing: false, isStale: true, updatedAt: cached.updatedAt }
        : { status: 'error', points: [], isRefreshing: false, isStale: false, updatedAt: null });
      return undefined;
    }

    const cacheIsFresh = cached && Date.now() - cached.updatedAt < IRRIGATION_CONSUMPTION_CACHE_TTL_MS;
    if (cacheIsFresh) {
      setConsumptionHistory({
        status: 'available',
        points: cached.points,
        isRefreshing: false,
        isStale: false,
        updatedAt: cached.updatedAt,
      });
      return undefined;
    }

    let cancelled = false;
    const endTime = new Date();
    const startTime = irrigationConsumptionPeriodStart(consumptionPeriod, endTime);
    const multiplier = waterUnitMultiplier(configuredConsumptionUnit);
    setConsumptionHistory(cached
      ? { status: 'available', points: cached.points, isRefreshing: true, isStale: false, updatedAt: cached.updatedAt }
      : { status: 'loading', points: [], isRefreshing: false, isStale: false, updatedAt: null });

    const loadConsumptionHistory = async () => {
      let payload = null;
      try {
        payload = await onCallApi({
          type: 'history/history_during_period',
          start_time: startTime.toISOString(),
          end_time: endTime.toISOString(),
          entity_ids: [entityId],
          include_start_time_state: true,
          significant_changes_only: false,
          minimal_response: true,
          no_attributes: true,
        }, { reportError: false });
      } catch {
        payload = null;
      }

      if (payload === null) {
        const normalizedUrl = normalizeHassUrl(haUrl);
        const token = haToken.trim();
        if (normalizedUrl && token) {
          try {
            const endpoint = new URL(`${normalizedUrl}/api/history/period/${encodeURIComponent(startTime.toISOString())}`);
            endpoint.searchParams.set('filter_entity_id', entityId);
            endpoint.searchParams.set('end_time', endTime.toISOString());
            endpoint.searchParams.set('minimal_response', '1');
            endpoint.searchParams.set('no_attributes', '1');
            endpoint.searchParams.set('significant_changes_only', '0');
            const response = await fetch(endpoint.toString(), {
              headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
            });
            if (response.ok) payload = await response.json();
          } catch {
            payload = null;
          }
        }
      }

      if (cancelled) return;
      if (payload === null) {
        setConsumptionHistory(cached
          ? { status: 'available', points: cached.points, isRefreshing: false, isStale: true, updatedAt: cached.updatedAt }
          : { status: 'error', points: [], isRefreshing: false, isStale: false, updatedAt: null });
        return;
      }
      const points = buildIrrigationConsumptionSeries(payload, entityId, consumptionPeriod, multiplier);
      if (points.length) {
        const updatedAt = Date.now();
        const cacheValue = { points, updatedAt };
        consumptionHistoryCacheRef.current.set(cacheKey, cacheValue);
        writeConsumptionHistorySessionCache(cacheKey, cacheValue);
        setConsumptionHistory({ status: 'available', points, isRefreshing: false, isStale: false, updatedAt });
      } else if (cached) {
        setConsumptionHistory({ status: 'available', points: cached.points, isRefreshing: false, isStale: true, updatedAt: cached.updatedAt });
      } else {
        setConsumptionHistory({ status: 'insufficient', points: [], isRefreshing: false, isStale: false, updatedAt: null });
      }
    };

    void loadConsumptionHistory();
    return () => {
      cancelled = true;
    };
  }, [activeWorkspaceSection, configuredConsumptionEntityId, Boolean(configuredConsumptionEntity), configuredConsumptionUnit, consumptionPeriod, currentUserId, haConnected, haToken, haUrl, onCallApi, runtimeMode]);
  const appConfigurationsRepository = React.useMemo(
    () => typeof onCallApi === 'function'
      ? createHaAppConfigurationsRepository({
          callApi: onCallApi,
          isConnected: () => haConnected,
          canManage: () => canConfigureApps,
        })
      : null,
    [canConfigureApps, haConnected, onCallApi],
  );
  const irrigationConfigurationSignature = React.useMemo(
    () => JSON.stringify(normalizeIrrigationConfig(irrigationConfigurationDraft)),
    [irrigationConfigurationDraft],
  );
  const hasUnsavedConfigurationChanges = irrigationConfigurationSignature !== persistedConfigurationSignature;

  React.useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const cacheKey = runtimeMode === 'demo'
      ? IRRIGATION_DEMO_CONFIGURATION_CACHE_KEY
      : IRRIGATION_CONFIGURATION_CACHE_KEY;
    window.localStorage.setItem(cacheKey, JSON.stringify(irrigationConfig));
  }, [irrigationConfig, runtimeMode]);

  React.useEffect(() => {
    if (runtimeMode === 'demo') {
      setIrrigationCoreStatus('demo');
      setConfigurationStatus('ready');
      return undefined;
    }
    if (!haConnected || !appConfigurationsRepository || typeof onCallApi !== 'function') {
      setIrrigationCoreStatus(haConnected ? 'unavailable' : 'offline');
      setConfigurationStatus('offline');
      return undefined;
    }

    let cancelled = false;
    setConfigurationStatus('loading');
    setIrrigationCoreStatus('loading');
    const loadCoreConfiguration = async () => {
      // The settings of an older Domus are imported here, on the page, not by the guided setup.
      let appLegacyFound = false;
      try {
        const coreDocument = await getIrrigationCoreConfig(onCallApi);
        if (!cancelled && canConfigureApps && coreDocument.legacyMigrationProposal) {
          const proposal = coreDocument.legacyMigrationProposal;
          setLegacyImportConfiguration(normalizeIrrigationConfig({ ...proposal.settings, ...proposal.sources,
            zones: proposal.zones, programs: proposal.programs }));
        }
        if (coreDocument.revision === 0 && canConfigureApps) {
          const legacyResult = await appConfigurationsRepository.load();
          const legacyConfig = legacyResult.status === 'found'
            ? legacyResult.document.apps.irrigation
            : null;
          if (legacyConfig && typeof legacyConfig === 'object' && !isUntouchedIrrigationDemoConfig(legacyConfig)) {
            appLegacyFound = true;
            if (!cancelled) setLegacyImportConfiguration(prepareLegacyIrrigationConfigForCore(legacyConfig));
          }
        }
        if (cancelled) return;
        const normalized = normalizeIrrigationConfig(fromIrrigationCoreDocument(coreDocument));
        setIrrigationConfig(normalized);
        setIrrigationConfigurationDraft(normalized);
        setConfigurationRevision(coreDocument.revision);
        synchronizedCoreRevisionRef.current = coreDocument.revision;
        setPersistedConfigurationSignature(JSON.stringify(normalized));
        setMasterControlState(coreDocument.mode === 'enabled' ? 'running' : coreDocument.mode);
        setIrrigationCoreStatus('ready');
        setConfigurationStatus('ready');
        // An Irrigation without zones has no page yet: its guided setup opens over Casa (DESIGN.md §5).
        if (canConfigureApps && !appLegacyFound && !coreDocument.zones.some((zone) => String(zone.entityId ?? '').trim())) {
          navigateRef.current('/casa?configure=irrigation', { replace: true });
        }
      } catch (error) {
        if (cancelled) return;
        console.warn('[Domus Core Irrigation] Backend unavailable', error);
        setIrrigationCoreStatus('unavailable');
        setConfigurationStatus('unsupported');
      }
    };
    void loadCoreConfiguration();
    return () => {
      cancelled = true;
    };
  }, [appConfigurationsRepository, canConfigureApps, haConnected, onCallApi, runtimeMode, coreReload]);

  React.useEffect(() => {
    if (
      runtimeMode === 'demo' ||
      irrigationCoreStatus !== 'ready' ||
      !haConnected ||
      typeof onCallApi !== 'function'
    ) {
      return undefined;
    }
    let cancelled = false;
    let unsubscribe = null;
    const connectState = async () => {
      try {
        if (!cancelled) applyIrrigationCoreState(await getIrrigationCoreState(onCallApi));
        if (typeof onSubscribeApi === 'function') {
          unsubscribe = await onSubscribeApi(
            { type: IRRIGATION_CORE_TYPES.subscribe },
            (state) => {
              if (!cancelled) applyIrrigationCoreState(state);
            },
          );
        }
      } catch (error) {
        if (!cancelled) {
          console.warn('[Domus Core Irrigation] State subscription failed', error);
          setIrrigationCoreStatus('unavailable');
        }
      }
    };
    void connectState();
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [applyIrrigationCoreState, haConnected, irrigationCoreStatus, onCallApi, onSubscribeApi, runtimeMode]);

  React.useEffect(() => {
    const announcedRevision = irrigationCoreState?.revision;
    if (
      runtimeMode === 'demo' ||
      irrigationCoreStatus !== 'ready' ||
      !haConnected ||
      typeof onCallApi !== 'function' ||
      !Number.isInteger(announcedRevision) ||
      announcedRevision <= (synchronizedCoreRevisionRef.current ?? -1)
    ) {
      return undefined;
    }

    let cancelled = false;
    const synchronizeConfiguration = async () => {
      try {
        const document = await getIrrigationCoreConfig(onCallApi);
        if (cancelled || document.revision < announcedRevision) return;
        const confirmed = normalizeIrrigationConfig(fromIrrigationCoreDocument(document));
        const signature = JSON.stringify(confirmed);
        synchronizedCoreRevisionRef.current = document.revision;
        setIrrigationConfig(confirmed);
        setPersistedConfigurationSignature(signature);
        if (!hasUnsavedConfigurationChanges) {
          setIrrigationConfigurationDraft(confirmed);
          setConfigurationRevision(document.revision);
        }
      } catch (error) {
        if (!cancelled) {
          console.warn('[Domus Core Irrigation] Configuration synchronization failed', error);
        }
      }
    };
    void synchronizeConfiguration();
    return () => {
      cancelled = true;
    };
  }, [haConnected, hasUnsavedConfigurationChanges, irrigationCoreState?.revision, irrigationCoreStatus, onCallApi, runtimeMode]);

  React.useEffect(() => {
    if (configurationStatus === 'saved' && hasUnsavedConfigurationChanges) {
      setConfigurationStatus('ready');
    }
  }, [configurationStatus, hasUnsavedConfigurationChanges]);

  React.useEffect(() => {
    setZoneEnabled((current) => {
      const next = {};
      irrigationConfig.zones.forEach((zone) => {
        next[zone.id] = Object.prototype.hasOwnProperty.call(current, zone.id)
          ? Boolean(current[zone.id])
          : Boolean(zone.enabled);
      });
      return next;
    });
  }, [irrigationConfig.zones]);

  React.useEffect(() => {
    const activeZoneIds = new Set(irrigationConfig.zones.map((zone) => zone.id));
    Object.keys(manualZoneTimeoutsRef.current).forEach((zoneId) => {
      if (activeZoneIds.has(zoneId)) {
        return;
      }
      clearTimeout(manualZoneTimeoutsRef.current[zoneId]);
      delete manualZoneTimeoutsRef.current[zoneId];
    });

    setManualZoneSessions((current) => {
      const next = {};
      Object.entries(current).forEach(([zoneId, session]) => {
        if (activeZoneIds.has(zoneId)) {
          next[zoneId] = session;
        }
      });
      return next;
    });
  }, [irrigationConfig.zones]);

  React.useEffect(
    () => () => {
      Object.values(manualZoneTimeoutsRef.current).forEach((timeoutId) => {
        clearTimeout(timeoutId);
      });
      manualZoneTimeoutsRef.current = {};
    },
    [],
  );

  React.useEffect(() => {
    if (Object.keys(manualZoneSessions).length === 0) {
      return;
    }
    const intervalId = window.setInterval(() => {
      setManualNowTs(Date.now());
    }, 1000);
    return () => {
      window.clearInterval(intervalId);
    };
  }, [manualZoneSessions]);

  const sortedEntityIds = React.useMemo(
    () => [...haEntityIds].sort((first, second) => first.localeCompare(second)),
    [haEntityIds],
  );
  const binarySensorOptions = React.useMemo(
    () => sortedEntityIds.filter((entityId) => entityId.startsWith('binary_sensor.')),
    [sortedEntityIds],
  );
  const weatherOptions = React.useMemo(
    () => sortedEntityIds.filter((entityId) => entityId.startsWith('weather.')),
    [sortedEntityIds],
  );
  const sensorOptions = React.useMemo(
    () => sortedEntityIds.filter((entityId) => entityId.startsWith('sensor.')),
    [sortedEntityIds],
  );
  const zoneEntityOptions = React.useMemo(
    () =>
      sortedEntityIds.filter(
        (entityId) =>
          entityId.startsWith('switch.') ||
          entityId.startsWith('valve.') ||
          (runtimeMode === 'demo' && entityId.startsWith('input_boolean.')),
      ),
    [runtimeMode, sortedEntityIds],
  );

  const rainSensorEntityId = normalizeEntityId(irrigationConfig.rainSensorEntityId);
  const rainSensorEnabled = runtimeMode !== 'demo' && typeof irrigationCoreState?.rain?.enabled === 'boolean'
    ? irrigationCoreState.rain.enabled
    : irrigationConfig.rainSensorEnabled !== false;
  const configuredWeatherEntityId = normalizeEntityId(irrigationConfig.weatherEntityId);
  const weatherEntityId = configuredWeatherEntityId || weatherOptions[0] || '';
  const weatherEntity = weatherEntityId ? haStates[weatherEntityId] : null;
  const rainForecastInfo = resolveRainForecastInfo(weatherEntity);
  const rainForecastProbability = rainForecastInfo?.probability;
  const rainSensorEntity = rainSensorEntityId ? haStates[rainSensorEntityId] : null;
  const rainSensorActive = runtimeMode !== 'demo' && irrigationCoreState
    ? irrigationCoreState.rain.active
    : resolveBooleanEntityValue(haStates, rainSensorEntityId, true);
  const rainSensorUnavailable = runtimeMode !== 'demo' && irrigationCoreState
    ? irrigationCoreState.rain.enabled && !irrigationCoreState.rain.available
    : Boolean(rainSensorEntityId && (!rainSensorEntity || isEntityUnavailableState(rainSensorEntity.state)));
  const rainStatusLabel = !rainSensorEnabled
    ? t('irrigation.summary.bypassStatus')
    : !rainSensorEntityId
      ? t('irrigation.summary.sensorMissing')
      : rainSensorUnavailable
        ? t('irrigation.summary.sensorUnavailable')
        : rainSensorActive
          ? t('irrigation.summary.rainDetected')
          : t('irrigation.summary.sensorReady');
  const humidityRaw = resolveOptionalNumericEntityValue(haStates, irrigationConfig.humidityEntityId);
  const humidityValue = runtimeMode === 'demo'
    ? clamp(Math.round(humidityRaw ?? 88), 0, 100)
    : humidityRaw === null ? null : clamp(Math.round(humidityRaw), 0, 100);
  const outdoorTempRaw = resolveOptionalNumericEntityValue(haStates, irrigationConfig.outdoorTempEntityId);
  const outdoorTempValue = runtimeMode === 'demo' ? outdoorTempRaw ?? 18 : outdoorTempRaw;
  const moistureRaw = resolveOptionalNumericEntityValue(haStates, irrigationConfig.soilMoistureEntityId);
  const moisturePct = runtimeMode === 'demo'
    ? clamp(Math.round(moistureRaw ?? 45), 0, 100)
    : moistureRaw === null ? null : clamp(Math.round(moistureRaw), 0, 100);
  const configuredZonesCount = irrigationConfig.zones.filter((zone) => normalizeEntityId(zone.entityId)).length;
  const consumptionTotalLiters = consumptionHistory.status === 'available'
    ? Math.round(consumptionHistory.points.reduce((sum, point) => sum + point.value, 0) * 10) / 10
    : null;
  const consumptionDays = irrigationConsumptionPeriodDays(consumptionPeriod);
  const consumptionDailyAverageLiters = consumptionTotalLiters === null
    ? null
    : Math.round((consumptionTotalLiters / consumptionDays) * 10) / 10;
  const configuredAverageRaw = resolveOptionalNumericEntityValue(haStates, irrigationConfig.waterAverageEntityId);
  const configuredAverageEntity = normalizeEntityId(irrigationConfig.waterAverageEntityId)
    ? haStates[normalizeEntityId(irrigationConfig.waterAverageEntityId)]
    : null;
  const configuredAverageMultiplier = waterUnitMultiplier(
    getEntityAttributes(configuredAverageEntity).unit_of_measurement,
  );
  const consumptionReferenceLiters = runtimeMode === 'demo'
    ? consumptionTotalLiters === null ? null : consumptionTotalLiters / 0.86
    : configuredAverageRaw === null
      ? null
      : configuredAverageRaw * configuredAverageMultiplier * (consumptionDays / 7);
  const consumptionComparisonPct = consumptionTotalLiters === null || consumptionReferenceLiters === null || consumptionReferenceLiters <= 0
    ? null
    : Math.round(((consumptionTotalLiters - consumptionReferenceLiters) / consumptionReferenceLiters) * 100);
  const consumptionSnapshotBars = buildConsumptionSnapshotBars(consumptionHistory.points);
  const hasPositiveConsumptionComparison = consumptionComparisonPct === null || consumptionComparisonPct <= 0;
  const consumptionSnapshotComparisonLabel = consumptionComparisonPct === null ? null : `${consumptionComparisonPct > 0 ? '+' : '-'}${Math.abs(consumptionComparisonPct)}% ${
    hasPositiveConsumptionComparison ? t('irrigation.usage.saving') : t('irrigation.usage.consumption')
  }`;
  const plannedWeeklyMinutes = irrigationConfig.zones.reduce((sum, zone) => {
    const daysCount = Array.isArray(zone.days) ? zone.days.length : 0;
    const startsCount = Array.isArray(zone.startTimes) ? zone.startTimes.length : 0;
    const duration = clamp(Math.round(toNumberOrUndefined(zone.baseDuration) ?? 0), 0, IRRIGATION_ABSOLUTE_MAX_DURATION_MIN);
    return sum + daysCount * startsCount * duration;
  }, 0);
  const consumptionZoneBreakdown = irrigationConfig.zones
    .map((zone, index) => {
      const daysCount = Array.isArray(zone.days) ? zone.days.length : 0;
      const startsCount = Array.isArray(zone.startTimes) ? zone.startTimes.length : 0;
      const duration = clamp(Math.round(toNumberOrUndefined(zone.baseDuration) ?? 0), 0, IRRIGATION_ABSOLUTE_MAX_DURATION_MIN);
      const plannedMinutes = daysCount * startsCount * duration;
      const share = plannedWeeklyMinutes > 0 ? Math.round((plannedMinutes / plannedWeeklyMinutes) * 100) : 0;
      return {
        id: zone.id,
        name: resolveConfiguredZoneName(zone, index),
        plannedMinutes,
        share,
        liters: consumptionTotalLiters === null ? null : Math.round(consumptionTotalLiters * share) / 100,
      };
    })
    .filter((zone) => zone.plannedMinutes > 0)
    .sort((first, second) => second.plannedMinutes - first.plannedMinutes);
  const consumptionDataSourceLabel = runtimeMode === 'demo'
    ? t('irrigation.source.demo')
    : consumptionHistory.isRefreshing
      ? t('irrigation.source.updating')
      : consumptionHistory.isStale
        ? t('irrigation.source.latest')
        : consumptionHistory.status === 'available'
          ? t('irrigation.source.history')
          : t('irrigation.source.unavailable');

  const zones = React.useMemo(
    () =>
      irrigationConfig.zones.map((zone, index) => {
        const entityId = normalizeEntityId(zone.entityId);
        const entity = entityId ? haStates[entityId] : null;
        const hasUnavailableEntity = Boolean(entityId && (!entity || isEntityUnavailableState(entity.state)));
        const liveEnabled = entity ? isEntityOnState(entity.state) : undefined;
        const enabled = liveEnabled ?? zoneEnabled[zone.id] ?? Boolean(zone.enabled);
        let status = zone.status;
        let detail = zone.detail;
        let progress = zone.progress;
        const manualDurationMin = clamp(
          Math.round(toNumberOrUndefined(zone.manualDurationMin) ?? 10),
          1,
          irrigationConfig.maximumManualDurationMin,
        );
        const manualSession = manualZoneSessions[zone.id];
        const manualRemainingSeconds = manualSession
          ? ['paused', 'queued'].includes(manualSession.state)
            ? Math.max(0, Math.ceil(manualSession.remainingSeconds ?? 0))
            : Math.max(0, Math.ceil((manualSession.endAt - manualNowTs) / 1000))
          : 0;
        const nextIrrigationLabel = formatNextIrrigationLabel(zone.days, zone.startTimes, new Date(), locale);

        if (entityId) {
          if (hasUnavailableEntity && haConnected) {
            status = 'alert';
            detail = t('irrigation.summary.entityUnavailable');
            progress = 0;
          } else if (entity) {
            status = enabled ? 'active' : 'idle';
            detail = t('irrigation.summary.state', { state: formatIrrigationEntityStateLabel(entity.stateLabel ?? entity.state ?? 'off', locale) });
            const liveProgress = toNumberOrUndefined(entity.progress);
            if (liveProgress !== undefined) {
              progress = clamp(Math.round(liveProgress), 0, 100);
            }
          }
        }

        if (manualSession) {
          status = ['running', 'opening', 'closing'].includes(manualSession.state) ? 'active' : 'scheduled';
          detail = manualSession.state === 'queued'
            ? t('irrigation.summary.queued')
            : manualSession.state === 'paused'
              ? t('irrigation.summary.paused')
              : t('irrigation.summary.running');
          progress = clamp(Math.round((manualRemainingSeconds / (Math.max(1, manualSession.durationMin ?? manualDurationMin) * 60)) * 100), 0, 100);
        }

        if (status !== 'alert' && !manualSession) {
          detail = enabled ? t('irrigation.summary.running') : t('irrigation.summary.closedNext', { next: nextIrrigationLabel });
        }

        const fallbackName = t('irrigation.summary.zoneNumber', { count: index + 1 });
        const displayName = runtimeMode === 'demo'
          ? resolveConfiguredZoneName(zone, index)
          : zone.name?.trim() || resolveEntityDisplayName(entityId, entity, fallbackName);
        const Icon = IRRIGATION_ZONE_ICON_COMPONENTS[zone.iconKey] ?? Droplets;

        return {
          ...zone,
          name: displayName,
          detail: detail || t('irrigation.summary.closedNext', { next: nextIrrigationLabel }),
          status: status || 'idle',
          progress: clamp(Math.round(progress ?? 0), 0, 100),
          enabled,
          entityId,
          icon: Icon,
          manualDurationMin,
          maximumManualDurationMin: irrigationConfig.maximumManualDurationMin,
          manualRemainingSeconds,
          manualTotalSeconds: manualSession ? Math.max(1, manualSession.durationMin ?? manualDurationMin) * 60 : 0,
          manualSessionDeadlineKnown: Boolean(manualSession?.deadlineKnown),
          isManualActive: Boolean(manualSession),
          manualSessionState: manualSession?.state,
          isCommandPending: Boolean(zoneCommandPending[zone.id]),
        };
      }),
    [haConnected, haStates, irrigationConfig.maximumManualDurationMin, irrigationConfig.zones, locale, manualNowTs, manualZoneSessions, resolveConfiguredZoneName, runtimeMode, zoneCommandPending, zoneEnabled],
  );

  const displayedIrrigationPrograms = React.useMemo(
    () => Array.isArray(irrigationConfig.programs)
      ? irrigationConfig.programs
      : buildLegacyIrrigationProgramPreview(irrigationConfig.zones, irrigationConfig.maximumManualDurationMin),
    [irrigationConfig.programs, irrigationConfig.zones, irrigationConfig.maximumManualDurationMin],
  );

  const irrigationActivityItems = React.useMemo(() => {
    const history = Array.isArray(irrigationCoreState?.history) ? irrigationCoreState.history : [];
    const zoneNames = new Map(irrigationConfig.zones.map((zone, index) => [
      String(zone.id ?? ''),
      resolveConfiguredZoneName(zone, index),
    ]));
    return [...history].reverse().map((entry, index) => {
      const zoneId = String(entry?.zoneId ?? '').trim();
      const timestamp = Date.parse(String(entry?.at ?? ''));
      return {
        id: `${String(entry?.sessionId || zoneId || 'system')}-${String(entry?.at ?? index)}-${index}`,
        zoneName: zoneNames.get(zoneId) ?? (zoneId || t('irrigation.activity.system')),
        state: String(entry?.state ?? 'completed'),
        reason: String(entry?.reason ?? ''),
        source: String(entry?.source ?? 'manual'),
        occurredAt: timestamp,
      };
    });
  }, [irrigationConfig.zones, irrigationCoreState?.history, resolveConfiguredZoneName, t]);









  const appendNewZone = (current) => {
      const nextZoneNumber = current.zones.length + 1;
      const nextId = buildUniqueZoneId(current.zones, `zona-${nextZoneNumber}`);
      const nextZone = normalizeIrrigationZone(
        {
          id: nextId,
          name: `Zona ${nextZoneNumber}`,
          detail: 'Nessun ciclo programmato',
          progress: 0,
          status: 'idle',
          enabled: false,
          iconKey: DEFAULT_NEW_ZONE_ICON_KEY,
          entityId: '',
          manualDurationMin: 10,
          days: [...DEFAULT_ZONE_DAYS],
          startTimes: [...DEFAULT_ZONE_START_TIMES],
          baseDuration: DEFAULT_ZONE_BASE_DURATION,
        },
        current.zones.length,
      );

      return {
        ...current,
        zones: [...current.zones, nextZone],
      };
  };











  const persistIrrigationConfiguration = async (configSnapshot) => {
    const normalized = normalizeIrrigationConfig(configSnapshot);
    if (runtimeMode === 'demo') {
      setIrrigationConfig(normalized);
      setIrrigationConfigurationDraft(normalized);
      setPersistedConfigurationSignature(JSON.stringify(normalized));
      return true;
    }
    if (
      irrigationCoreStatus !== 'ready' ||
      !haConnected ||
      typeof onCallApi !== 'function' ||
      !canConfigureApps
    ) {
      publishIrrigationActionFeedback('error', t('irrigation.notify.saveFailed'));
      return false;
    }
    const runtimeConflict = getIrrigationRuntimeConfigurationConflict(
      irrigationConfig,
      normalized,
      irrigationCoreState?.sessions,
      t,
    );
    if (runtimeConflict) {
      publishIrrigationActionFeedback('warning', runtimeConflict);
      return false;
    }
    try {
      const document = await saveIrrigationCoreConfig(
        onCallApi,
        normalized,
        configurationRevision,
      );
      const confirmed = normalizeIrrigationConfig(fromIrrigationCoreDocument(document));
      setIrrigationConfig(confirmed);
      setIrrigationConfigurationDraft(confirmed);
      setConfigurationRevision(document.revision);
      synchronizedCoreRevisionRef.current = document.revision;
      setPersistedConfigurationSignature(JSON.stringify(confirmed));
      setLegacyImportConfiguration(null);
      return true;
    } catch (error) {
      console.warn('[Domus Core Irrigation] Configuration save failed', error);
      publishIrrigationActionFeedback('error', toErrorMessage(error, t('irrigation.notify.saveFailed')));
      return false;
    }
  };

  const saveIrrigationPrograms = async (programs) => {
    const saved = await persistIrrigationConfiguration({ ...irrigationConfig, programs });
    if (saved && typeof onNotify === 'function') onNotify('success', t('irrigation.notify.saved'));
    return saved;
  };

  const runIrrigationProgramCommand = async (type, payload) => {
    if (programCommandPendingRef.current || !canControlIrrigation || runtimeMode === 'demo' || irrigationCoreStatus !== 'ready' || !haConnected || typeof onCallApi !== 'function') return false;
    programCommandPendingRef.current = true;
    try {
      await callIrrigationCoreCommand(onCallApi, type, payload);
      const state = await getIrrigationCoreState(onCallApi);
      applyIrrigationCoreState(state);
      return true;
    } catch (error) {
      publishIrrigationActionFeedback('error', toErrorMessage(error, t('irrigation.notify.commandRejected')));
      return false;
    } finally {
      programCommandPendingRef.current = false;
    }
  };

  const startIrrigationProgram = async (programId) => runIrrigationProgramCommand(
    IRRIGATION_CORE_TYPES.startProgram,
    { program_id: programId, request_id: globalThis.crypto?.randomUUID?.() ?? `program-${Date.now()}` },
  );
  const skipIrrigationProgram = async (programId) => runIrrigationProgramCommand(IRRIGATION_CORE_TYPES.skipNext, { program_id: programId });
  const cancelIrrigationSkip = async (skipId) => runIrrigationProgramCommand(IRRIGATION_CORE_TYPES.cancelSkip, { skip_id: skipId });



  const setZonePowerState = async (zone, shouldTurnOn, durationMin = zone.manualDurationMin) => {
    const entityId = normalizeEntityId(zone.entityId);
    if (!entityId || !canControlIrrigation) return false;

    if (runtimeMode === 'demo') {
      setZoneEnabled((current) => ({ ...current, [zone.id]: shouldTurnOn }));
      return true;
    }

    if (!haConnected || typeof onCallApi !== 'function' || irrigationCoreStatus !== 'ready') {
      publishIrrigationActionFeedback('error', t('irrigation.notify.offline'));
      return false;
    }

    setZoneCommandPending((current) => ({ ...current, [zone.id]: true }));
    try {
      const requestId = globalThis.crypto?.randomUUID?.() ?? `irrigation-${Date.now()}-${zone.id}`;
      await callIrrigationCoreCommand(
        onCallApi,
        shouldTurnOn ? IRRIGATION_CORE_TYPES.startZone : IRRIGATION_CORE_TYPES.stopZone,
        shouldTurnOn
          ? { zone_id: zone.id, duration_min: durationMin, request_id: requestId }
          : { zone_id: zone.id },
      );
      return true;
    } catch (error) {
      console.warn('[Domus Core Irrigation] Zone command rejected', error);
      publishIrrigationActionFeedback('error', toErrorMessage(error, t('irrigation.notify.commandRejected')));
      return false;
    } finally {
      setZoneCommandPending((current) => ({ ...current, [zone.id]: false }));
    }
  };

  const clearManualSession = (zoneId) => {
    const timeoutId = manualZoneTimeoutsRef.current[zoneId];
    if (timeoutId) {
      clearTimeout(timeoutId);
      delete manualZoneTimeoutsRef.current[zoneId];
    }

    setManualZoneSessions((current) => {
      if (!Object.prototype.hasOwnProperty.call(current, zoneId)) {
        return current;
      }
      const next = { ...current };
      delete next[zoneId];
      return next;
    });
  };

  const stopZoneManualMode = async (zone) => {
    if (runtimeMode === 'demo') clearManualSession(zone.id);
    await setZonePowerState(zone, false);
    setManualNowTs(Date.now());
  };

  const startZoneManualMode = async (zone, selectedDurationMin = zone.manualDurationMin) => {
    if (zone.status === 'alert') {
      return;
    }
    if (!normalizeEntityId(zone.entityId)) {
      publishIrrigationActionFeedback('warning', t('irrigation.notify.incomplete'));
      return;
    }

    if (runtimeMode !== 'demo' && rainSensorEnabled && rainSensorActive) {
      publishIrrigationActionFeedback('warning', t('irrigation.notify.raining'));
      return;
    }
    if (runtimeMode !== 'demo' && rainSensorEnabled && rainSensorUnavailable && irrigationConfig.blockOnRainSensorUnavailable) {
      publishIrrigationActionFeedback('warning', t('irrigation.notify.rainBlocked'));
      return;
    }

    const durationMin = clamp(
      Math.round(toNumberOrUndefined(selectedDurationMin) ?? 10),
      1,
      irrigationConfig.maximumManualDurationMin,
    );
    const durationMs = durationMin * 60 * 1000;
    const startedAt = Date.now();
    const endAt = startedAt + durationMs;

    const started = await setZonePowerState(zone, true, durationMin);
    if (!started) return;
    if (runtimeMode !== 'demo') return;
    clearManualSession(zone.id);

    setManualZoneSessions((current) => ({
      ...current,
      [zone.id]: {
        startedAt,
        endAt,
        deadlineKnown: true,
        durationMin,
        state: 'running',
      },
    }));

    manualZoneTimeoutsRef.current[zone.id] = setTimeout(async () => {
      await setZonePowerState(zone, false);
      setManualZoneSessions((current) => {
        if (!Object.prototype.hasOwnProperty.call(current, zone.id)) {
          return current;
        }
        const next = { ...current };
        delete next[zone.id];
        return next;
      });
      delete manualZoneTimeoutsRef.current[zone.id];
      setManualNowTs(Date.now());
    }, durationMs);

    setManualNowTs(Date.now());
  };

  const masterIsStopped = masterControlState === 'stopped';
  const masterIsRunning = masterControlState === 'running';
  const masterIsPaused = masterControlState === 'paused';
  const masterTitle = masterControlState === 'fault'
    ? t('irrigation.core.faultMode')
    : masterIsRunning
    ? t('irrigation.summary.systemActive')
    : masterIsStopped
      ? t('irrigation.summary.systemStopped')
      : t('irrigation.summary.systemPaused');
  const rainDetected = Boolean(rainSensorEnabled && rainSensorEntityId && !rainSensorUnavailable && rainSensorActive);
  const weatherCondition = String(weatherEntity?.state ?? '').toLowerCase();
  const weatherLabel = rainDetected || ['rainy', 'pouring', 'lightning-rainy'].includes(weatherCondition)
    ? t('irrigation.today.raining')
    : ['sunny', 'clear-night'].includes(weatherCondition) || (rainSensorEntityId && !rainSensorUnavailable && !rainSensorActive)
      ? t('irrigation.today.dry')
      : ['cloudy', 'partlycloudy'].includes(weatherCondition)
        ? t('irrigation.today.cloudy')
        : null;
  const weatherDetail = [
    outdoorTempValue === null ? null : `${Math.round(outdoorTempValue)}°`,
    rainForecastProbability === undefined ? null : t('irrigation.today.rainChance', { probability: rainForecastProbability }),
  ].filter(Boolean).join(' · ') || t('irrigation.today.noForecast');

  // Oggi in the words of the prototype, from what the Core says (irrigationTodayModel). The Demo has no
  // Core: its own sessions and the next start of its programs stand in for it.
  const todayValveOf = (entityId) => {
    if (!entityId) return 'unknown';
    const state = String(haStates[entityId]?.state ?? '').toLowerCase();
    if (state === 'on' || state === 'open') return 'open';
    if (state === 'off' || state === 'closed') return 'closed';
    if (runtimeMode === 'demo') return 'closed';
    return haConnected ? 'unavailable' : 'unknown';
  };
  const todaySessions = runtimeMode === 'demo'
    ? Object.entries(manualZoneSessions).map(([zoneId, session]) => ({
      id: `demo-${zoneId}`, zoneId, entityId: '', state: session.state, source: 'manual', startedAt: null,
      deadline: Number.isFinite(session.endAt) ? new Date(session.endAt).toISOString() : null,
      remainingSeconds: session.remainingSeconds ?? 0, durationMin: session.durationMin ?? 10,
    }))
    : irrigationCoreState?.sessions ?? [];
  const todayNextRuns = runtimeMode === 'demo'
    ? displayedIrrigationPrograms.filter((program) => program.enabled).map((program) => {
      const slot = findNextIrrigationSlot(program.days, [program.startTime]);
      if (!slot) return null;
      const steps = program.zones.map((step) => ({ zoneId: step.zoneId, baseMinutes: step.minutes, minutes: step.minutes }));
      return { programId: program.id, programName: program.name, occurrenceId: `demo-${program.id}`, scheduledAt: slot.date.toISOString(), zones: steps, totalMinutes: steps.reduce((sum, step) => sum + step.minutes, 0) };
    }).filter(Boolean)
    : irrigationCoreState?.nextRuns ?? [];
  const startablePrograms = runtimeMode === 'demo' || !Array.isArray(irrigationConfig.programs)
    ? []
    : irrigationConfig.programs.filter((program) => program.enabled && program.zones.length > 0);
  const today = buildIrrigationToday({
    status: runtimeMode === 'demo' ? 'demo' : !haConnected ? 'offline' : irrigationCoreStatus === 'loading' ? 'loading' : irrigationCoreStatus === 'ready' ? 'ready' : 'unavailable',
    mode: masterControlState === 'running' ? 'enabled' : masterControlState,
    sessions: todaySessions,
    programRuns: irrigationCoreState?.programRuns ?? [],
    nextRuns: todayNextRuns,
    skips: runtimeMode === 'demo' ? [] : irrigationCoreState?.skips ?? [],
    history: irrigationCoreState?.history ?? [],
    rain: {
      raining: rainDetected,
      sensorBlocks: runtimeMode !== 'demo' && Boolean(irrigationCoreState?.rain?.blocked && irrigationCoreState?.rain?.reason === 'rain_sensor_unavailable'),
    },
    zones: zones.map((zone) => ({ id: zone.id, name: zone.name, hasValve: Boolean(zone.entityId), valve: todayValveOf(zone.entityId) })),
    startablePrograms: startablePrograms.length,
    now: Date.now(),
  }, t, locale);
  // The lights of the app take the colour of the photo of Oggi, as Security does (Dynamic background).
  useAmbient(resolveIrrigationAmbient(today.hero.state));
  const zoneIconOf = (zoneId) => zones.find((zone) => zone.id === zoneId)?.icon ?? Droplets;
  const canManagePrograms = canConfigureApps && Array.isArray(irrigationConfig.programs) && (runtimeMode === 'demo' || irrigationCoreStatus === 'ready');
  const todayFacts = [
    weatherLabel ? { id: 'weather', icon: CloudRain, label: t('irrigation.today.weather'), value: weatherLabel, detail: weatherDetail, rain: weatherLabel === t('irrigation.today.raining'), onOpen: canConfigureApps ? () => handleWorkspaceNavigation('configuration') : undefined } : null,
    moisturePct === null ? null : {
      id: 'soil', icon: Sprout, label: t('irrigation.today.soil'), value: `${moisturePct}%`,
      detail: t(moisturePct < 35 ? 'irrigation.today.soilDry' : moisturePct > 70 ? 'irrigation.today.soilWet' : 'irrigation.today.soilIdeal'),
      onOpen: canConfigureApps ? () => handleWorkspaceNavigation('configuration') : undefined,
    },
    consumptionTotalLiters === null ? null : {
      id: 'water', icon: Droplets, label: t('irrigation.today.water'), value: `${new Intl.NumberFormat(locale).format(consumptionTotalLiters)} L`,
      detail: consumptionPeriod === '7d' ? t('irrigation.today.thisWeek') : t(consumptionPeriod === '30d' ? 'irrigation.consumption.period30' : 'irrigation.consumption.period12m'),
      onOpen: () => handleWorkspaceNavigation('usage'),
    },
  ].filter(Boolean);
  // The Repairs of Home Assistant, where a valve that did not close is written.
  const repairsUrl = `${normalizeHassUrl(haUrl) || (typeof window !== 'undefined' ? window.location.origin : '')}/config/repairs`;
  // "Venerdì 20 novembre": only the first letter capital, as the line under every title.
  const todayDate = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  const todayDateLine = todayDate.charAt(0).toLocaleUpperCase() + todayDate.slice(1);
  const notifyDone = (message) => {
    if (typeof onNotify === 'function') onNotify('success', message);
  };
  const handleTodayAction = (action) => {
    switch (action) {
      case 'pause':
      case 'resume':
      case 'enable':
        void handleMasterPrimaryAction();
        break;
      case 'stop':
        void handleMasterStop();
        break;
      case 'skip':
        if (today.hero.skipProgramId) {
          void skipIrrigationProgram(today.hero.skipProgramId).then((done) => { if (done) notifyDone(t('irrigation.today.skipDone')); });
        }
        break;
      case 'cancelSkip':
        if (today.hero.skipId) {
          void cancelIrrigationSkip(today.hero.skipId).then((done) => { if (done) notifyDone(t('irrigation.today.cancelSkipDone')); });
        }
        break;
      case 'run':
        setRunSheetOpen(true);
        break;
      case 'whatToDo': {
        const zone = zones.find((item) => item.id === today.hero.fault?.zoneId);
        if (zone) {
          setSelectedZoneId(zone.id);
          setSelectedZoneDuration(zone.manualDurationMin);
        }
        break;
      }
      case 'repairs':
        window.open(repairsUrl, '_blank', 'noopener,noreferrer');
        break;
      default:
        break;
    }
  };
  const handleMasterPrimaryAction = async () => {
    if (!canControlIrrigation) return;
    if (runtimeMode !== 'demo' && migrationRequired && !masterIsRunning) {
      if (canConfigureApps) void openMigrationPreview();
      return;
    }
    const nextState = masterIsRunning ? 'paused' : 'running';
    if (runtimeMode === 'demo') {
      setMasterControlState(nextState);
      return;
    }
    if (irrigationCoreStatus !== 'ready' || typeof onCallApi !== 'function') return;
    try {
      const result = await callIrrigationCoreCommand(
        onCallApi,
        masterIsRunning ? IRRIGATION_CORE_TYPES.pause : IRRIGATION_CORE_TYPES.resume,
      );
      if (isIrrigationCoreState(result)) {
        applyIrrigationCoreState(result);
      }
    } catch (error) {
      publishIrrigationActionFeedback('error', toErrorMessage(error, t('irrigation.notify.commandRejected')));
    }
  };

  const handleMasterStop = async () => {
    if (!canControlIrrigation) return;
    if (runtimeMode === 'demo') {
      setMasterControlState('stopped');
      return;
    }
    if (irrigationCoreStatus !== 'ready' || typeof onCallApi !== 'function') return;
    try {
      const result = await callIrrigationCoreCommand(onCallApi, IRRIGATION_CORE_TYPES.stopAll);
      if (isIrrigationCoreState(result)) {
        applyIrrigationCoreState(result);
      }
    } catch (error) {
      publishIrrigationActionFeedback('error', toErrorMessage(error, t('irrigation.notify.commandRejected')));
    }
  };

  const openMigrationPreview = async () => {
    if (!canConfigureApps || !haConnected || typeof onCallApi !== 'function' || migrationPendingRef.current) return;
    migrationPendingRef.current = true;
    setMigrationOpen(true);
    setMigrationPreview(null);
    setMigrationError(null);
    setMigrationBusy(true);
    try {
      const preview = await previewIrrigationLegacyMigration(onCallApi,
        legacyImportConfiguration ?? irrigationConfig,
        configurationRevision);
      setMigrationPreview(preview);
    } catch (error) {
      setMigrationError(toErrorMessage(error, t('irrigation.migration.failed')));
    } finally {
      migrationPendingRef.current = false;
      setMigrationBusy(false);
    }
  };
  const confirmMigration = async () => {
    if (!canConfigureApps || !haConnected || !migrationPreview || migrationPendingRef.current) return;
    migrationPendingRef.current = true;
    setMigrationBusy(true);
    try {
      const document = await callIrrigationCoreCommand(onCallApi, IRRIGATION_CORE_TYPES.confirmLegacyMigration,
        { token: migrationPreview.token, confirmed: true });
      if (!isIrrigationCoreDocument(document)) throw new Error(t('irrigation.migration.failed'));
      const normalized = normalizeIrrigationConfig(fromIrrigationCoreDocument(document));
      setIrrigationConfig(normalized);
      setIrrigationConfigurationDraft(normalized);
      setConfigurationRevision(document.revision);
      synchronizedCoreRevisionRef.current = document.revision;
      setPersistedConfigurationSignature(JSON.stringify(normalized));
      setLegacyImportConfiguration(null);
      applyIrrigationCoreState(await getIrrigationCoreState(onCallApi));
      setMigrationOpen(false);
      setMigrationPreview(null);
    } catch (error) {
      setMigrationPreview(null);
      setMigrationError(toErrorMessage(error, t('irrigation.migration.failed')));
    } finally {
      migrationPendingRef.current = false;
      setMigrationBusy(false);
    }
  };

  const handleLegacyRemovalAction = async () => {
    if (irrigationCoreState?.legacyAutomationsManualRecovery?.length) {
      window.open(new URL('/config/entities', window.location.origin).toString(), '_blank', 'noopener,noreferrer');
      return;
    }
    if (irrigationCoreState?.legacyAutomationsReadyForRemoval) {
      window.open(
        new URL('/config/automation/dashboard', window.location.origin).toString(),
        '_blank',
        'noopener,noreferrer',
      );
      return;
    }
    if (legacyRemovalPreparing || typeof onCallApi !== 'function') return;
    setLegacyRemovalPreparing(true);
    try {
      const result = await callIrrigationCoreCommand(
        onCallApi,
        IRRIGATION_CORE_TYPES.prepareLegacyRemoval,
      );
      if (isIrrigationCoreState(result)) {
        applyIrrigationCoreState(result);
        publishIrrigationActionFeedback(
          'success',
          result.legacyAutomationsRequireRestart
            ? t('irrigation.core.guideRestartFeedback')
            : t('irrigation.core.guidePreparedFeedback'),
        );
      }
    } catch (error) {
      publishIrrigationActionFeedback(
        'error',
        toErrorMessage(error, t('irrigation.core.guidePrepareError')),
      );
    } finally {
      setLegacyRemovalPreparing(false);
    }
  };



  const handleWorkspaceNavigation = (sectionId) => {
    if (!Object.prototype.hasOwnProperty.call(IRRIGATION_SECTION_ROUTES, sectionId)) return;
    if (sectionId === 'configuration' && !canConfigureApps) return;
    previousSectionRef.current = activeWorkspaceSection;
    setActiveWorkspaceSection(sectionId);
    onNavigate(IRRIGATION_SECTION_ROUTES[sectionId]);
  };
  const handleBackToOrigin = () => {
    if (originRoute && !originRoute.includes('/irrigation')) {
      onNavigate(originRoute);
      return;
    }
    const entryIndex = entryHistoryIndexRef.current;
    const currentIndex = window.history.state?.idx;
    if (Number.isInteger(entryIndex) && entryIndex > 0 && Number.isInteger(currentIndex)) {
      window.history.go(-(Math.max(0, currentIndex - entryIndex) + 1));
      return;
    }
    onNavigate('/casa');
  };

  // Oggi (docs/design/irrigazione/irrigazione-prototipo.html, pToday): the photo and its small boxes beside
  // "Prossimi", then the zones, in the columns and tiles of pageKit.css.
  const renderOverview = () => (
    <>
      {runtimeMode !== 'demo' && migrationRequired ? <GlassList caption={t('irrigation.migration.title')}>
        <GlassListRow title={t('irrigation.migration.required')} note={t('irrigation.migration.description')}
          icon={<TriangleAlert />} iconShape="square" tone="warning"
          action={canConfigureApps ? { label: t('irrigation.migration.review'), onPress: openMigrationPreview } : undefined} />
      </GlassList> : null}
      <div className="page-columns">
        <div className="page-stack">
          <IrrigationTodayHero
            hero={today.hero}
            commandAvailable={runtimeMode === 'demo' || (irrigationCoreStatus === 'ready' && haConnected)}
            onAction={handleTodayAction}
          />
          <IrrigationTodayFacts facts={todayFacts} />
        </div>
        <IrrigationTodayUpcoming items={today.upcoming} iconOf={zoneIconOf} onOpen={() => handleWorkspaceNavigation('calendar')} />
      </div>
      {runtimeMode !== 'demo' && irrigationCoreState?.legacyAutomations?.length > 0 ? (
        <div className="md:hidden">
          <section className="relative rounded-[1.55rem] border border-sky-500/30 bg-sky-500/[0.09] p-4 text-[color:var(--ui-text-secondary)] shadow-[var(--ui-shadow-card)]">
            <TriangleAlert className="absolute right-4 top-4 h-4 w-4 text-sky-600 dark:text-sky-300" />
            <div className="min-w-0"><p className="pr-7 text-sm font-semibold text-[color:var(--ui-text-primary)]">{t('irrigation.core.legacyTitle')}</p><p className="mt-1 text-[11px] leading-4">{t('irrigation.core.legacyDescription', { count: irrigationCoreState.legacyAutomations.length })}</p><p className="mt-1 truncate text-[10px] font-medium">{irrigationCoreState.legacyAutomations.join(' · ')}</p><button type="button" onClick={() => setLegacyMigrationGuideOpen(true)} className="liquid-glass-control mt-3 min-h-9 rounded-full px-3 text-xs font-semibold">{t('irrigation.core.guideAction')}</button></div>
          </section>
        </div>
      ) : null}
      <IrrigationTodayZones
        zones={zones}
        lines={today.zoneLines}
        onOpenZone={(zone) => {
          setSelectedZoneId(zone.id);
          setSelectedZoneDuration(zone.manualDurationMin);
        }}
      />
    </>
  );

  const renderSection = (displaySection) => (
    <>
      {displaySection === 'configuration' ? (
        <IrrigationSettingsPage
          config={irrigationConfig}
          canConfigure={canConfigureApps}
          available={runtimeMode === 'demo' || (irrigationCoreStatus === 'ready' && haConnected)}
          binarySensorOptions={binarySensorOptions}
          weatherOptions={weatherOptions}
          sensorOptions={sensorOptions}
          zoneEntityOptions={zoneEntityOptions}
          entityStates={haStates}
          iconOptions={IRRIGATION_ZONE_ICON_OPTIONS}
          createZone={(currentZones) => appendNewZone({ ...irrigationConfig, zones: currentZones }).zones.at(-1)}
          onSave={async (next) => {
            const saved = await persistIrrigationConfiguration(next);
            if (saved && typeof onNotify === 'function') onNotify('success', t('irrigation.notify.saved'));
            return saved;
          }}
          openRequest={settingsRequest}
          onRequestHandled={clearSettingsRequest}
          resetSection={runtimeMode !== 'demo' && haConnected && canConfigureApps && typeof onCallApi === 'function' ? (
            <FunctionResetSection fn="irrigation" callApi={onCallApi} onReset={() => { reloadIrrigationCore(); onNavigate('/casa'); }} />
          ) : null}
        />
      ) : displaySection === 'overview' ? (
        renderOverview()
      ) : (
      <>
      <motion.div
        data-testid="irrigation-today-root"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        className="irrigation-subpage-grid relative isolate grid min-h-full content-start grid-cols-1 gap-4 bg-transparent px-0 pb-6"
      >
        <div className="contents">

          {displaySection === 'calendar' ? (
            <motion.section variants={cardVariants} className="xl:col-span-12">
              <IrrigationProgramsPage
                programs={displayedIrrigationPrograms}
                zones={irrigationConfig.zones}
                maximumMinutes={irrigationConfig.maximumManualDurationMin}
                seasonalPercent={irrigationConfig.seasonalPercent ?? 100}
                nextRuns={irrigationCoreState?.nextRuns ?? []}
                skips={irrigationCoreState?.skips ?? []}
                canManage={canManagePrograms}
                canControl={canControlIrrigation && Array.isArray(irrigationConfig.programs) && irrigationCoreStatus === 'ready' && haConnected}
                legacyPreview={runtimeMode !== 'demo' && !Array.isArray(irrigationConfig.programs) && irrigationCoreStatus === 'ready'}
                newRequest={newProgramRequest}
                iconOf={zoneIconOf}
                onSave={saveIrrigationPrograms}
                onCancelSkip={cancelIrrigationSkip}
              />
            </motion.section>
          ) : null}

        {displaySection === 'usage' ? (
<motion.section
          id="irrigation-usage"
          variants={cardVariants}
          className={`scroll-mt-5 ${displaySection !== 'usage' ? 'hidden' : ''} xl:col-span-12`}
        >
          <IrrigationConsumptionPage
            period={consumptionPeriod}
            onPeriodChange={setConsumptionPeriod}
            status={consumptionHistory.status}
            totalLiters={consumptionTotalLiters}
            dailyAverageLiters={consumptionDailyAverageLiters}
            comparisonPct={consumptionComparisonPct}
            points={consumptionHistory.points}
            zones={consumptionZoneBreakdown}
            configuredZones={configuredZonesCount}
            plannedMinutes={plannedWeeklyMinutes}
            dataSourceLabel={consumptionDataSourceLabel}
            isRefreshing={Boolean(consumptionHistory.isRefreshing)}
            isStale={Boolean(consumptionHistory.isStale)}
            updatedAt={consumptionHistory.updatedAt}
            isEstimatedBreakdown={consumptionTotalLiters !== null}
            onOpenSettings={canConfigureApps ? () => handleWorkspaceNavigation('configuration') : undefined}
            onManageZones={canConfigureApps ? () => {
              setSettingsRequest({ kind: 'zones' });
              handleWorkspaceNavigation('configuration');
            } : undefined}
          />
        </motion.section>) : null}

        {displaySection === 'activity' ? (
<motion.section
          id="irrigation-activity"
          variants={cardVariants}
          className={`scroll-mt-5 ${displaySection !== 'activity' ? 'hidden' : ''} xl:col-span-12`}
        >
          <IrrigationActivityPage items={irrigationActivityItems} />
        </motion.section>) : null}
        </div>
      </motion.div>

      </>
      )}
    </>
  );

  const sectionTitle = {
    calendar: t('irrigation.programs.title'),
    usage: t('irrigation.route.usageTitle'),
    activity: t('irrigation.route.activityTitle'),
    configuration: t('irrigation.settings.title'),
  }[activeWorkspaceSection];
  const sectionDetail = {
    calendar: t('irrigation.programs.description'),
    usage: t('irrigation.route.usageDescription'),
    activity: t('irrigation.route.activityDescription'),
  }[activeWorkspaceSection];
  // The tool of a subpage stands in its header, as every tool (REGOLE-app.md §2).
  const sectionTools = !canConfigureApps ? null
    : activeWorkspaceSection === 'calendar' ? (
      // The main action of Programmi, in the colour of the function (prototype pProgs).
      canManagePrograms && irrigationConfig.zones.some((zone) => zone.entityId) ? (
        <PageHeaderChip accent icon={<Plus />} label={t('irrigation.programs.new')} onClick={() => setNewProgramRequest((count) => count + 1)}>
          {t('irrigation.programs.newShort')}
        </PageHeaderChip>
      ) : null
    ) : null;
  const closeSubPage = () => handleWorkspaceNavigation('overview');

  // While the Core is read, the same rings as while the page loads: one wait, not two (REGOLE-app.md §10).
  if (today.hero.state === 'loading' && activeWorkspaceSection === 'overview') {
    return <DeferredGlassLoader fn="irrigation" />;
  }

  return (
    <PageFrame
      fn="irrigation"
      className="irrigation-page"
      subPage={activeWorkspaceSection !== 'overview' ? (
        <SubPage title={sectionTitle} detail={sectionDetail} tools={sectionTools} onClose={closeSubPage}>
          {renderSection(activeWorkspaceSection)}
        </SubPage>
      ) : null}
    >
      <div className="page-wrap">
      <PageHeader
        title={t('irrigation.today.pageTitle')}
        detail={todayDateLine}
        onBack={inNavigationBar ? undefined : handleBackToOrigin}
        tools={canConfigureApps ? <PageHeaderButton label={t('irrigation.nav.settings')} icon={<Settings />} onClick={() => handleWorkspaceNavigation('configuration')} /> : null}
      />
      {renderSection('overview')}
      </div>
      <IrrigationZoneSheet
        zone={zones.find((zone) => zone.id === selectedZoneId) ?? null}
        line={selectedZoneId ? today.zoneLines[selectedZoneId] ?? null : null}
        duration={selectedZoneDuration}
        onDurationChange={setSelectedZoneDuration}
        onClose={() => setSelectedZoneId(null)}
        onStart={(minutes) => {
          const zone = zones.find((item) => item.id === selectedZoneId);
          if (zone) void startZoneManualMode(zone, minutes ?? selectedZoneDuration);
        }}
        onStop={() => {
          const zone = zones.find((item) => item.id === selectedZoneId);
          if (zone) void stopZoneManualMode(zone);
        }}
        programs={displayedIrrigationPrograms
          .filter((program) => program.zones?.some((step) => step.zoneId === selectedZoneId))
          .map((program) => program.name)}
        onOpenPrograms={() => {
          setSelectedZoneId(null);
          handleWorkspaceNavigation('calendar');
        }}
        onEditZone={canConfigureApps ? () => {
          setSettingsRequest({ kind: 'zone', id: selectedZoneId });
          setSelectedZoneId(null);
          handleWorkspaceNavigation('configuration');
        } : undefined}
        commandAvailable={runtimeMode === 'demo' || (irrigationCoreStatus === 'ready' && haConnected && masterControlState !== 'fault')}
        attention={today.hero.fault && today.hero.fault.zoneId === selectedZoneId ? {
          text: t(`irrigation.today.fix.${today.hero.fault.reason}`, { name: today.hero.fault.zoneName ?? '' }),
          repairsUrl,
        } : null}
        rainBlocked={runtimeMode !== 'demo' && rainSensorEnabled && (rainDetected || (rainSensorUnavailable && irrigationConfig.blockOnRainSensorUnavailable))}
        rainBlockMessage={rainSensorUnavailable ? t('irrigation.notify.rainBlocked') : t('irrigation.today.zone.rainWait')}
      />
      <IrrigationRunSheet
        isOpen={runSheetOpen}
        programs={startablePrograms}
        seasonalPercent={irrigationConfig.seasonalPercent ?? 100}
        maximumMinutes={irrigationConfig.maximumManualDurationMin}
        onClose={() => setRunSheetOpen(false)}
        onStart={async (programId) => {
          const started = await startIrrigationProgram(programId);
          if (started) {
            setRunSheetOpen(false);
            notifyDone(t('irrigation.today.runDone'));
          }
        }}
      />
      <IrrigationMigrationSheet isOpen={migrationOpen} preview={migrationPreview} busy={migrationBusy} error={migrationError}
        onClose={() => { if (!migrationPendingRef.current) { setMigrationOpen(false); setMigrationPreview(null); } }}
        onConfirm={confirmMigration} onRefresh={openMigrationPreview} />
      <GlassSheet
        isOpen={legacyMigrationGuideOpen}
        onClose={() => setLegacyMigrationGuideOpen(false)}
        title={t('irrigation.core.guideTitle')}
        detail={t('irrigation.core.guideDescription')}
        footer={<div className="flex w-full gap-2"><button type="button" onClick={() => setLegacyMigrationGuideOpen(false)} className="liquid-glass-control min-h-11 flex-1 rounded-full px-4 text-sm font-semibold">{t('irrigation.core.guideLater')}</button><button type="button" disabled={legacyRemovalPreparing} onClick={handleLegacyRemovalAction} className="min-h-11 flex-1 rounded-full bg-[color:var(--ui-accent)] px-4 text-sm font-semibold text-white disabled:cursor-wait disabled:opacity-60">{legacyRemovalPreparing ? t('irrigation.core.guidePreparing') : irrigationCoreState?.legacyAutomationsManualRecovery?.length ? t('irrigation.core.guideOpenEntities') : irrigationCoreState?.legacyAutomationsReadyForRemoval ? t('irrigation.core.guideOpen') : t('irrigation.core.guidePrepare')}</button></div>}
      >
        <ol className="space-y-3 text-sm text-[color:var(--ui-text-secondary)]">
          {[1, 2, 3].map((step) => <li key={step} className="flex gap-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[color:var(--ui-fill-tertiary)] text-xs font-semibold text-[color:var(--ui-text-primary)]">{step}</span><span>{t(`irrigation.core.guideStep${step}`)}</span></li>)}
        </ol>
        {irrigationCoreState?.legacyAutomations?.length > 0 ? (
          <div className="mt-4 rounded-[1.1rem] bg-[color:var(--ui-fill-tertiary)] p-3.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--ui-text-tertiary)]">{t('irrigation.core.guideDetected')}</p>
            <div className="mt-2 space-y-1.5">
              {irrigationCoreState.legacyAutomations.map((entityId) => <code key={entityId} className="block select-all break-all rounded-lg bg-[color:var(--ui-fill-secondary)] px-2.5 py-2 text-[11px] text-[color:var(--ui-text-primary)]">{entityId}</code>)}
            </div>
          </div>
        ) : null}
      </GlassSheet>
      {irrigationActionFeedback ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+5.75rem)] z-[180] flex justify-center px-3 md:bottom-6">
          <div
            role={irrigationActionFeedback.type === 'error' ? 'alert' : 'status'}
            aria-live={irrigationActionFeedback.type === 'error' ? 'assertive' : 'polite'}
            className={`pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-[1.15rem] border px-4 py-3 text-sm shadow-2xl backdrop-blur-2xl ${irrigationActionFeedback.type === 'error' ? 'border-rose-500/35 bg-rose-950/85 text-rose-50' : 'border-amber-400/35 bg-neutral-950/85 text-white'}`}
          >
            <TriangleAlert className={`h-4 w-4 shrink-0 ${irrigationActionFeedback.type === 'error' ? 'text-rose-300' : 'text-amber-300'}`} />
            <p className="min-w-0 flex-1 font-medium leading-5">{irrigationActionFeedback.message}</p>
            <button
              type="button"
              onClick={() => setIrrigationActionFeedback(null)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-white/75 transition-colors hover:bg-white/15 hover:text-white"
              aria-label={t('irrigation.notify.dismiss')}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}
      {activeWorkspaceSection !== 'overview' && runtimeMode !== 'demo' && irrigationCoreStatus === 'unavailable' ? (
        <div className="mx-3 mt-3 hidden items-start gap-3 rounded-[1.25rem] border border-amber-500/25 bg-amber-500/10 p-4 text-sm text-[color:var(--ui-text-secondary)] md:mx-6 md:flex lg:mx-8 xl:mx-10">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <div><p className="font-semibold text-[color:var(--ui-text-primary)]">{t('irrigation.core.updateTitle')}</p><p className="mt-0.5 text-xs leading-5">{t('irrigation.core.updateDescription')}</p></div>
        </div>
      ) : null}
      {runtimeMode !== 'demo' && irrigationCoreState?.legacyAutomations?.length > 0 ? (
        <div className="mx-3 mt-3 hidden items-start gap-3 rounded-[1.25rem] border border-sky-500/25 bg-sky-500/10 p-4 text-sm text-[color:var(--ui-text-secondary)] md:mx-6 md:flex lg:mx-8 xl:mx-10">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />
          <div className="min-w-0 flex-1"><p className="font-semibold text-[color:var(--ui-text-primary)]">{t('irrigation.core.legacyTitle')}</p><p className="mt-0.5 text-xs leading-5">{t('irrigation.core.legacyDescription', { count: irrigationCoreState.legacyAutomations.length })}</p><p className="mt-1 truncate text-[10px] font-medium">{irrigationCoreState.legacyAutomations.join(' · ')}</p><button type="button" onClick={() => setLegacyMigrationGuideOpen(true)} className="liquid-glass-control mt-3 min-h-9 rounded-full px-3 text-xs font-semibold">{t('irrigation.core.guideAction')}</button></div>
        </div>
      ) : null}
      {activeWorkspaceSection !== 'overview' && runtimeMode !== 'demo' && irrigationCoreState?.mode === 'fault' ? (
        <div role="alert" className="mx-3 mt-3 hidden items-start gap-3 rounded-[1.25rem] border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-[color:var(--ui-text-secondary)] md:mx-6 md:flex lg:mx-8 xl:mx-10">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
          <div><p className="font-semibold text-[color:var(--ui-text-primary)]">{t('irrigation.core.faultTitle')}</p><p className="mt-0.5 text-xs leading-5">{t('irrigation.core.faultDescription')}</p></div>
        </div>
      ) : null}
    </PageFrame>
  );
}

export default IrrigationDashboardView;

import type { HaArea } from '../../../hooks/useHaLiveConnection';
import {
  type Widget,
} from '../../../types/dashboardModels';
import {
  type MockEntityStateMap,
  type MockEntityState,
} from '../../../types/ha';
import {
  type HaEntityRegistryEntry,
  type HaDeviceRegistryEntry,
} from '../../../services/haRegistryPresentation';
import {
  toTrimmedString,
  isRecordObject,
} from './mainBoardValueUtils';
import {
  buildVacuumRelatedEntity,
  parseVacuumMappedAreas,
  type VacuumMappedArea,
  type VacuumRelatedEntityInfo,
  buildVacuumDeviceSnapshot,
  type VacuumDeviceInfo,
} from '../../widgets/vacuumDeviceModel';
import {
  normalizeHassUrl,
} from '../../../services/haLive';
import {
  VACUUM_FEATURE_PAUSE,
  VACUUM_FEATURE_STOP,
  VACUUM_FEATURE_RETURN_HOME,
  VACUUM_FEATURE_FAN_SPEED,
  VACUUM_FEATURE_SEND_COMMAND,
  VACUUM_FEATURE_LOCATE,
  VACUUM_FEATURE_CLEAN_SPOT,
  VACUUM_FEATURE_MAP,
  VACUUM_FEATURE_START,
  VACUUM_FEATURE_CLEAN_AREA,
} from '../../widgets/vacuumCardModel';
import { normalizeVacuumState, translateVacuumState } from './mainBoardVacuumModel';

export const VACUUM_DEMO_FAN_SPEEDS = ['quiet', 'balanced', 'turbo', 'max'] as const;

export const VACUUM_DEMO_SUPPORTED_FEATURES =
  VACUUM_FEATURE_START |
  VACUUM_FEATURE_PAUSE |
  VACUUM_FEATURE_STOP |
  VACUUM_FEATURE_RETURN_HOME |
  VACUUM_FEATURE_FAN_SPEED |
  VACUUM_FEATURE_SEND_COMMAND |
  VACUUM_FEATURE_LOCATE |
  VACUUM_FEATURE_CLEAN_SPOT |
  VACUUM_FEATURE_MAP |
  VACUUM_FEATURE_CLEAN_AREA;

export const VACUUM_DEMO_MAP_URL =
  "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D'http%3A//www.w3.org/2000/svg'%20viewBox%3D'0%200%20800%20520'%3E%3Cdefs%3E%3ClinearGradient%20id%3D'g'%20x1%3D'0'%20x2%3D'1'%20y1%3D'0'%20y2%3D'1'%3E%3Cstop%20offset%3D'0%25'%20stop-color%3D'%23131a24'/%3E%3Cstop%20offset%3D'100%25'%20stop-color%3D'%231f2b3b'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect%20width%3D'800'%20height%3D'520'%20fill%3D'url(%23g)'/%3E%3Cg%20stroke%3D'%236f8fb4'%20stroke-opacity%3D'.45'%20stroke-width%3D'3'%20fill%3D'none'%3E%3Crect%20x%3D'58'%20y%3D'48'%20width%3D'684'%20height%3D'424'%20rx%3D'18'/%3E%3Cpath%20d%3D'M245%2048v202h198V48M466%20250v222M58%20320h187M466%20354h276'%20/%3E%3C/g%3E%3Cg%20fill%3D'%23d1e8ff'%20fill-opacity%3D'.9'%20font-family%3D'SF Pro Text'%20font-size%3D'22'%3E%3Ctext%20x%3D'100'%20y%3D'90'%3ELiving%20Room%3C/text%3E%3Ctext%20x%3D'286'%20y%3D'90'%3EKitchen%3C/text%3E%3Ctext%20x%3D'516'%20y%3D'90'%3EBedroom%3C/text%3E%3Ctext%20x%3D'100'%20y%3D'360'%3EHallway%3C/text%3E%3C/g%3E%3Ccircle%20cx%3D'330'%20cy%3D'314'%20r%3D'14'%20fill%3D'%2338bdf8'%3E%3Canimate%20attributeName%3D'r'%20values%3D'12%3B16%3B12'%20dur%3D'2s'%20repeatCount%3D'indefinite'/%3E%3C/circle%3E%3C/svg%3E";

export function buildFallbackVacuumAttributes(widget: Widget, includeDemoFeatures: boolean) {
  const batteryLevel = typeof widget.value === 'number' ? Math.round(widget.value) : 85;
  const cleanedArea =
    typeof widget.vacuumCleanedArea === 'number' && Number.isFinite(widget.vacuumCleanedArea)
      ? Math.max(0, widget.vacuumCleanedArea)
      : 45;
  const cleaningTime =
    typeof widget.vacuumCleaningMinutes === 'number' && Number.isFinite(widget.vacuumCleaningMinutes)
      ? Math.max(0, Math.round(widget.vacuumCleaningMinutes))
      : 32;
  const fanSpeed = widget.vacuumFanSpeed?.trim() || 'balanced';

  return {
    friendly_name: widget.title,
    status: translateVacuumState(normalizeVacuumState(widget.status)),
    battery_level: batteryLevel,
    fan_speed: fanSpeed,
    fan_speed_list: [...VACUUM_DEMO_FAN_SPEEDS],
    cleaned_area: Math.round(cleanedArea * 10) / 10,
    cleaned_area_unit: 'm2',
    cleaning_time: cleaningTime,
    map_url: widget.vacuumMapUrl ?? (includeDemoFeatures ? VACUUM_DEMO_MAP_URL : undefined),
    supported_features: includeDemoFeatures ? VACUUM_DEMO_SUPPORTED_FEATURES : undefined,
  } as Record<string, unknown>;
}

export function buildVacuumDeviceContext({
  vacuumEntityId,
  haStates,
  entityRegistry,
  deviceRegistry,
  haUrl,
}: {
  vacuumEntityId: string;
  haStates: MockEntityStateMap;
  entityRegistry: HaEntityRegistryEntry[];
  deviceRegistry: HaDeviceRegistryEntry[];
  haUrl: string;
}) {
  const normalizedEntityId = vacuumEntityId.trim();
  const mainEntity = haStates[normalizedEntityId] ?? haStates[normalizedEntityId.toLowerCase()];
  const registryByEntityId = new Map(entityRegistry.map((entry) => [entry.entityId.toLowerCase(), entry]));
  const mainRegistryEntry = registryByEntityId.get(normalizedEntityId.toLowerCase());
  const deviceId = mainRegistryEntry?.deviceId;
  const rawAttributes = mainEntity?.rawAttributes;
  const demoRelatedIds = Array.isArray(rawAttributes?.demo_related_entities)
    ? rawAttributes.demo_related_entities
        .map((entry) => toTrimmedString(entry))
        .filter((entry): entry is string => Boolean(entry))
    : [];
  const relatedRegistryEntries = deviceId
    ? entityRegistry.filter(
        (entry) =>
          entry.deviceId === deviceId &&
          entry.entityId.toLowerCase() !== normalizedEntityId.toLowerCase() &&
          !entry.disabledBy &&
          !entry.hiddenBy,
      )
    : [];
  const relatedIds = relatedRegistryEntries.length > 0
    ? relatedRegistryEntries.map((entry) => entry.entityId)
    : demoRelatedIds;
  const relatedEntities = relatedIds
    .map((entityId) => {
      const entity = haStates[entityId] ?? haStates[entityId.toLowerCase()];
      if (!entity) return null;
      const registryEntry = registryByEntityId.get(entityId.toLowerCase());
      return buildVacuumRelatedEntity(entityId, entity, registryEntry, haUrl);
    })
    .filter((entry): entry is VacuumRelatedEntityInfo => entry !== null);
  const snapshot = buildVacuumDeviceSnapshot({
    vacuumEntity: mainEntity,
    relatedEntities,
    haUrl,
  });
  const rawDemoDeviceInfo = isRecordObject(rawAttributes?.demo_device_info)
    ? rawAttributes.demo_device_info
    : undefined;
  const deviceEntry = deviceId ? deviceRegistry.find((entry) => entry.id === deviceId) : undefined;
  const deviceInfo: VacuumDeviceInfo | undefined = deviceEntry || rawDemoDeviceInfo
    ? {
        id: deviceEntry?.id ?? toTrimmedString(rawDemoDeviceInfo?.id),
        name: deviceEntry?.nameByUser ?? deviceEntry?.name ?? toTrimmedString(rawDemoDeviceInfo?.name),
        manufacturer: deviceEntry?.manufacturer ?? toTrimmedString(rawDemoDeviceInfo?.manufacturer),
        model: deviceEntry?.model ?? toTrimmedString(rawDemoDeviceInfo?.model),
        swVersion: deviceEntry?.swVersion ?? toTrimmedString(rawDemoDeviceInfo?.swVersion),
        hwVersion: deviceEntry?.hwVersion ?? toTrimmedString(rawDemoDeviceInfo?.hwVersion),
        areaId: deviceEntry?.areaId ?? mainRegistryEntry?.areaId ?? toTrimmedString(rawDemoDeviceInfo?.areaId),
        configurationUrl: deviceEntry?.configurationUrl ?? toTrimmedString(rawDemoDeviceInfo?.configurationUrl),
      }
    : undefined;

  return {
    mainEntity,
    snapshot,
    deviceInfo,
    relatedEntities,
    registryOptions: mainRegistryEntry?.options ??
      (isRecordObject(rawAttributes?.demo_registry_options) ? rawAttributes.demo_registry_options : undefined),
  };
}

export function resolveVacuumMapUrl(
  entity: MockEntityState | undefined,
  haUrl: string,
) {
  if (!entity) {
    return undefined;
  }

  if (entity.imageUrl && entity.imageUrl.trim().length > 0) {
    return entity.imageUrl;
  }

  const rawAttributes = entity.rawAttributes;
  const candidates = [
    toTrimmedString(rawAttributes?.entity_picture),
    toTrimmedString(rawAttributes?.map),
    toTrimmedString(rawAttributes?.map_url),
    toTrimmedString(rawAttributes?.map_image),
  ].filter((entry): entry is string => Boolean(entry));
  if (!candidates.length) {
    return undefined;
  }

  const candidate = candidates[0];
  if (/^https?:\/\//i.test(candidate) || candidate.startsWith('data:')) {
    return candidate;
  }
  if (candidate.startsWith('/')) {
    const base = normalizeHassUrl(haUrl);
    return base ? `${base}${candidate}` : candidate;
  }
  return candidate;
}

export function resolveVacuumCapabilities(entity: MockEntityState | undefined) {
  const rawSupported = entity?.rawAttributes?.supported_features;
  const rawFeatures = typeof rawSupported === 'number' ? rawSupported : undefined;
  const supportedFeatures = typeof entity?.supportedFeatures === 'number' ? entity.supportedFeatures : rawFeatures ?? 0;
  return {
    supportedFeatures,
    supportsStart: (supportedFeatures & VACUUM_FEATURE_START) !== 0,
    supportsPause: (supportedFeatures & VACUUM_FEATURE_PAUSE) !== 0,
    supportsStop: (supportedFeatures & VACUUM_FEATURE_STOP) !== 0,
    supportsReturnHome: (supportedFeatures & VACUUM_FEATURE_RETURN_HOME) !== 0,
    supportsLocate: (supportedFeatures & VACUUM_FEATURE_LOCATE) !== 0,
    supportsCleanSpot: (supportedFeatures & VACUUM_FEATURE_CLEAN_SPOT) !== 0,
    supportsFanSpeed: (supportedFeatures & VACUUM_FEATURE_FAN_SPEED) !== 0,
    supportsSendCommand: (supportedFeatures & VACUUM_FEATURE_SEND_COMMAND) !== 0,
    supportsMap: (supportedFeatures & VACUUM_FEATURE_MAP) !== 0,
    supportsCleanArea: (supportedFeatures & VACUUM_FEATURE_CLEAN_AREA) !== 0,
  };
}

export function isDemoVacuumEntity(entityId: string | undefined) {
  const value = (entityId ?? '').trim().toLowerCase();
  return value === 'vacuum.demo_robot' || value.startsWith('vacuum.demo_');
}

/** Projects the selected device into the Dashboard panel's data. */
export function resolveDashboardVacuumPanel({
  activeWidget, haAreas, haDeviceRegistry, haEntityRegistry, haStatesForUi, haUrl,
}: {
  activeWidget: Widget | undefined;
  haAreas: readonly Pick<HaArea, 'area_id' | 'name'>[];
  haDeviceRegistry: HaDeviceRegistryEntry[];
  haEntityRegistry: HaEntityRegistryEntry[];
  haStatesForUi: MockEntityStateMap;
  haUrl: string;
}) {
  if (activeWidget?.kind !== 'vacuum') {
    return {
      name: 'Robot aspirapolvere',
      state: 'unknown',
      status: translateVacuumState('unknown'),
      batteryLevel: undefined as number | undefined,
      cleanedArea: undefined as number | undefined,
      cleanedAreaUnit: undefined as string | undefined,
      cleaningMinutes: undefined as number | undefined,
      fanSpeed: undefined as string | undefined,
      fanSpeedList: [] as string[],
      mapUrl: undefined as string | undefined,
      supportedFeatures: undefined as number | undefined,
      supportsStart: false,
      supportsPause: false,
      supportsStop: false,
      supportsReturnToBase: false,
      supportsLocate: false,
      supportsCleanSpot: false,
      supportsCleanArea: false,
      supportsFanSpeed: false,
      supportsMap: false,
      supportsSendCommand: false,
      deviceInfo: undefined as VacuumDeviceInfo | undefined,
      relatedEntities: [] as VacuumRelatedEntityInfo[],
      areaOptions: [] as VacuumMappedArea[],
      rawAttributes: undefined as Record<string, unknown> | undefined,
    };
  }

  const deviceContext = buildVacuumDeviceContext({
    vacuumEntityId: activeWidget.entityId,
    haStates: haStatesForUi,
    entityRegistry: haEntityRegistry,
    deviceRegistry: haDeviceRegistry,
    haUrl,
  });
  const liveEntity = deviceContext.mainEntity;
  const sourceAttributes = liveEntity?.rawAttributes;
  const normalizedState = normalizeVacuumState(
    toTrimmedString(liveEntity?.state) ??
      toTrimmedString(liveEntity?.stateLabel) ??
      activeWidget.status,
  );
  const statusText = normalizedState === 'error'
    ? toTrimmedString(sourceAttributes?.error_description) ??
      toTrimmedString(sourceAttributes?.error) ??
      translateVacuumState(normalizedState)
    : translateVacuumState(normalizedState);
  const fanSpeed =
    toTrimmedString(sourceAttributes?.fan_speed) ??
    toTrimmedString(sourceAttributes?.fan_mode);
  const fanSpeedListSource =
    Array.isArray(sourceAttributes?.fan_speed_list)
      ? sourceAttributes.fan_speed_list
      : Array.isArray(sourceAttributes?.fan_speeds)
        ? sourceAttributes.fan_speeds
        : Array.isArray(sourceAttributes?.fan_modes)
          ? sourceAttributes.fan_modes
          : [];
  const fanSpeedList = fanSpeedListSource.filter(
    (entry): entry is string => typeof entry === 'string' && entry.trim().length > 0,
  );
  const capabilities = resolveVacuumCapabilities(liveEntity);
  const areaNameMap = new Map(haAreas.map((area) => [area.area_id, area.name]));
  const areaOptions = parseVacuumMappedAreas(deviceContext.registryOptions, areaNameMap);

  return {
    name:
      activeWidget.title ||
      toTrimmedString(sourceAttributes?.friendly_name) ||
      'Robot aspirapolvere',
    state: normalizedState,
    status: statusText,
    batteryLevel: deviceContext.snapshot.batteryLevel,
    cleanedArea: deviceContext.snapshot.cleanedArea,
    cleanedAreaUnit: deviceContext.snapshot.cleanedAreaUnit,
    cleaningMinutes: deviceContext.snapshot.cleaningMinutes,
    fanSpeed,
    fanSpeedList,
    mapUrl: deviceContext.snapshot.mapUrl,
    supportedFeatures: capabilities.supportedFeatures,
    supportsStart: capabilities.supportsStart,
    supportsPause: capabilities.supportsPause,
    supportsStop: capabilities.supportsStop,
    supportsReturnToBase: capabilities.supportsReturnHome,
    supportsLocate: capabilities.supportsLocate,
    supportsCleanSpot: capabilities.supportsCleanSpot,
    supportsCleanArea: capabilities.supportsCleanArea,
    supportsFanSpeed: capabilities.supportsFanSpeed,
    supportsMap: capabilities.supportsMap,
    supportsSendCommand: capabilities.supportsSendCommand,
    deviceInfo: deviceContext.deviceInfo,
    relatedEntities: deviceContext.relatedEntities,
    areaOptions,
    rawAttributes: sourceAttributes,
  };
}

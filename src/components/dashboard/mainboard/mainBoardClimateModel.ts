import type { DashboardStateShape } from '../../../hooks/useDashboardState';
import type { DashboardRuntimeMode } from '../../../security/dashboardAccess';
import type { Widget } from '../../../types/dashboardModels';
import type { MockEntityState } from '../../../types/ha';
import { toFiniteNumber, toTrimmedString } from './mainBoardValueUtils';
import {
  CLIMATE_FEATURE_TARGET_TEMPERATURE,
  CLIMATE_FEATURE_TARGET_TEMPERATURE_RANGE,
  CLIMATE_FEATURE_TARGET_HUMIDITY,
  CLIMATE_FEATURE_FAN_MODE,
  CLIMATE_FEATURE_PRESET_MODE,
  CLIMATE_FEATURE_SWING_MODE,
  CLIMATE_FEATURE_TURN_OFF,
  CLIMATE_FEATURE_TURN_ON,
  CLIMATE_FEATURE_SWING_HORIZONTAL_MODE,
} from '../../widgets/climateCardModel';

function readClimateStringArray(entity: MockEntityState | undefined, directKey: keyof MockEntityState, rawKey: string) {
  const directValue = entity?.[directKey];
  if (Array.isArray(directValue)) {
    return directValue.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0);
  }
  const rawValue = entity?.rawAttributes?.[rawKey];
  if (!Array.isArray(rawValue)) {
    return [];
  }
  return rawValue.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0);
}

function readClimateNumber(entity: MockEntityState | undefined, directKey: keyof MockEntityState, rawKey: string) {
  return toFiniteNumber(entity?.[directKey]) ?? toFiniteNumber(entity?.rawAttributes?.[rawKey]);
}

function readClimateString(entity: MockEntityState | undefined, directKey: keyof MockEntityState, rawKey: string) {
  return toTrimmedString(entity?.[directKey]) ?? toTrimmedString(entity?.rawAttributes?.[rawKey]);
}

export function resolveClimateCapabilities(entity?: MockEntityState) {
  const rawFeatures = toFiniteNumber(entity?.rawAttributes?.supported_features);
  const supportedFeatures =
    typeof entity?.supportedFeatures === 'number' ? entity.supportedFeatures : rawFeatures;
  const features = supportedFeatures ?? 0;
  const hvacModes = readClimateStringArray(entity, 'hvacModes', 'hvac_modes');
  const fanModes = readClimateStringArray(entity, 'fanModes', 'fan_modes');
  const presetModes = readClimateStringArray(entity, 'presetModes', 'preset_modes');
  const swingModes = readClimateStringArray(entity, 'swingModes', 'swing_modes');
  const swingHorizontalModes = readClimateStringArray(entity, 'swingHorizontalModes', 'swing_horizontal_modes');
  const hasFeature = (feature: number) => (features & feature) !== 0;
  const hasAnyTargetTemperatureData =
    readClimateNumber(entity, 'targetValue', 'temperature') !== undefined ||
    readClimateNumber(entity, 'minTemp', 'min_temp') !== undefined ||
    readClimateNumber(entity, 'maxTemp', 'max_temp') !== undefined;
  const hasAnyTargetRangeData =
    readClimateNumber(entity, 'targetTempLow', 'target_temp_low') !== undefined ||
    readClimateNumber(entity, 'targetTempHigh', 'target_temp_high') !== undefined;
  const hasAnyHumidityData =
    readClimateNumber(entity, 'targetHumidity', 'humidity') !== undefined ||
    readClimateNumber(entity, 'currentHumidity', 'current_humidity') !== undefined;
  const supportsTargetTemperature = hasFeature(CLIMATE_FEATURE_TARGET_TEMPERATURE) || hasAnyTargetTemperatureData;
  const supportsTargetTemperatureRange = hasFeature(CLIMATE_FEATURE_TARGET_TEMPERATURE_RANGE) || hasAnyTargetRangeData;
  const supportsTargetHumidity = hasFeature(CLIMATE_FEATURE_TARGET_HUMIDITY) || hasAnyHumidityData;
  const supportsFanMode = hasFeature(CLIMATE_FEATURE_FAN_MODE) || fanModes.length > 0;
  const supportsPresetMode = hasFeature(CLIMATE_FEATURE_PRESET_MODE) || presetModes.length > 0;
  const supportsSwingMode = hasFeature(CLIMATE_FEATURE_SWING_MODE) || swingModes.length > 0;
  const supportsSwingHorizontalMode =
    hasFeature(CLIMATE_FEATURE_SWING_HORIZONTAL_MODE) || swingHorizontalModes.length > 0;
  const supportsTurnOff = hasFeature(CLIMATE_FEATURE_TURN_OFF) || hvacModes.includes('off');
  const supportsTurnOn = hasFeature(CLIMATE_FEATURE_TURN_ON) || hvacModes.some((mode) => mode !== 'off');

  return {
    supportedFeatures,
    supportsTargetTemperature,
    supportsTargetTemperatureRange,
    supportsTargetHumidity,
    supportsFanMode,
    supportsPresetMode,
    supportsSwingMode,
    supportsSwingHorizontalMode,
    supportsTurnOn,
    supportsTurnOff,
    currentHumidity: readClimateNumber(entity, 'currentHumidity', 'current_humidity'),
    targetHumidity: readClimateNumber(entity, 'targetHumidity', 'humidity'),
    minHumidity: readClimateNumber(entity, 'minHumidity', 'min_humidity') ?? 30,
    maxHumidity: readClimateNumber(entity, 'maxHumidity', 'max_humidity') ?? 99,
    targetHumidityStep: readClimateNumber(entity, 'targetHumidityStep', 'target_humidity_step') ?? 1,
    presetMode: readClimateString(entity, 'presetMode', 'preset_mode'),
    presetModes,
    swingMode: readClimateString(entity, 'swingMode', 'swing_mode'),
    swingModes,
    swingHorizontalMode: readClimateString(entity, 'swingHorizontalMode', 'swing_horizontal_mode'),
    swingHorizontalModes,
    precision: readClimateNumber(entity, 'precision', 'precision'),
  };
}

/** Projects the selected device into the Dashboard panel's data. */
export function resolveDashboardClimatePanel(
  activeWidget: Widget | undefined,
  liveEntity: MockEntityState | undefined,
  effectiveRuntimeMode: DashboardRuntimeMode,
  fallback: DashboardStateShape['climate'],
) {
  if (activeWidget?.kind !== 'climate') {
    return fallback;
  }
  if (!liveEntity) {
    if (effectiveRuntimeMode !== 'demo' || activeWidget.dataSource !== 'mock') {
      return {
        ...fallback,
        name: activeWidget.title || 'Clima',
        mode: 'off',
        isOn: false,
        status: 'Non disponibile',
        currentTemp: Number.NaN,
        targetTemp: Number.NaN,
        minTemp: Number.NaN,
        maxTemp: Number.NaN,
        targetTempLow: undefined,
        targetTempHigh: undefined,
        hvacModes: [],
        fanMode: undefined,
        fanModes: [],
        supportedFeatures: 0,
        currentHumidity: undefined,
        targetHumidity: undefined,
        presetMode: undefined,
        presetModes: [],
        swingMode: undefined,
        swingModes: [],
        swingHorizontalMode: undefined,
        swingHorizontalModes: [],
        supportsTargetTemperature: false,
        supportsTargetTemperatureRange: false,
        supportsTargetHumidity: false,
        supportsFanMode: false,
        supportsPresetMode: false,
        supportsSwingMode: false,
        supportsSwingHorizontalMode: false,
        supportsTurnOn: false,
        supportsTurnOff: false,
        temperatureUnit: '',
        rawAttributes: {},
      };
    }
    return {
      ...fallback,
      name: activeWidget.title || fallback.name,
      rawAttributes: {
        ...(fallback.rawAttributes ?? {}),
        friendly_name: activeWidget.title || fallback.name,
      },
    };
  }
  const rawAttributes = liveEntity?.rawAttributes;
  const capabilities = resolveClimateCapabilities(liveEntity);
  const hvacMode =
    toTrimmedString(liveEntity?.hvacMode) ??
    toTrimmedString(rawAttributes?.hvac_mode) ??
    toTrimmedString(liveEntity?.state) ??
    '';
  const hvacAction =
    toTrimmedString(liveEntity?.hvacAction) ??
    toTrimmedString(rawAttributes?.hvac_action) ??
    '';
  const hvacModes =
    Array.isArray(liveEntity?.hvacModes) && liveEntity.hvacModes.length > 0
      ? liveEntity.hvacModes
      : Array.isArray(rawAttributes?.hvac_modes)
        ? rawAttributes.hvac_modes.filter(
            (entry): entry is string => typeof entry === 'string' && entry.trim().length > 0,
          )
        : [];
  const fanMode =
    toTrimmedString(liveEntity?.fanMode) ??
    toTrimmedString(rawAttributes?.fan_mode) ??
    '';
  const fanModes =
    Array.isArray(liveEntity?.fanModes) && liveEntity.fanModes.length > 0
      ? liveEntity.fanModes
      : Array.isArray(rawAttributes?.fan_modes)
        ? rawAttributes.fan_modes.filter(
            (entry): entry is string => typeof entry === 'string' && entry.trim().length > 0,
          )
        : [];
  const presetModes =
    Array.isArray(liveEntity?.presetModes) && liveEntity.presetModes.length > 0
      ? liveEntity.presetModes
      : capabilities.presetModes;
  const swingModes =
    Array.isArray(liveEntity?.swingModes) && liveEntity.swingModes.length > 0
      ? liveEntity.swingModes
      : capabilities.swingModes;
  const swingHorizontalModes =
    Array.isArray(liveEntity?.swingHorizontalModes) && liveEntity.swingHorizontalModes.length > 0
      ? liveEntity.swingHorizontalModes
      : capabilities.swingHorizontalModes;
  const minTemp =
    toFiniteNumber(liveEntity?.minTemp) ??
    toFiniteNumber(rawAttributes?.min_temp) ??
    Number.NaN;
  const maxTemp =
    toFiniteNumber(liveEntity?.maxTemp) ??
    toFiniteNumber(rawAttributes?.max_temp) ??
    Number.NaN;
  const targetTempStep =
    toFiniteNumber(liveEntity?.targetTempStep) ??
    toFiniteNumber(rawAttributes?.target_temp_step);
  const targetTempLow =
    toFiniteNumber(liveEntity?.targetTempLow) ??
    toFiniteNumber(rawAttributes?.target_temp_low);
  const targetTempHigh =
    toFiniteNumber(liveEntity?.targetTempHigh) ??
    toFiniteNumber(rawAttributes?.target_temp_high);
  const currentTempFromAttributes =
    toFiniteNumber(rawAttributes?.current_temperature) ?? toFiniteNumber(rawAttributes?.temperature);
  const currentTemp =
    typeof liveEntity?.currentValue === 'number'
      ? liveEntity.currentValue
      : currentTempFromAttributes ?? Number.NaN;
  const targetTemp =
    typeof liveEntity?.targetValue === 'number'
      ? liveEntity.targetValue
      : toFiniteNumber(rawAttributes?.temperature) ?? Number.NaN;
  const isOn =
    hvacMode !== undefined
      ? hvacMode.toLowerCase() !== 'off'
      : typeof liveEntity?.state === 'string'
        ? liveEntity.state !== 'off'
        : false;
  return {
    name:
      activeWidget.title ||
      toTrimmedString(rawAttributes?.friendly_name) ||
      fallback.name,
    mode: hvacMode,
    isOn,
    status: hvacAction || liveEntity?.stateLabel || liveEntity?.state || '',
    currentTemp,
    targetTemp,
    minTemp,
    maxTemp,
    targetTempLow,
    targetTempHigh,
    targetTempStep,
    hvacModes,
    hvacAction,
    fanMode,
    fanModes,
    supportedFeatures: capabilities.supportedFeatures,
    precision: capabilities.precision,
    currentHumidity: capabilities.currentHumidity,
    targetHumidity: capabilities.targetHumidity,
    minHumidity: capabilities.minHumidity,
    maxHumidity: capabilities.maxHumidity,
    targetHumidityStep: capabilities.targetHumidityStep,
    presetMode: capabilities.presetMode,
    presetModes,
    swingMode: capabilities.swingMode,
    swingModes,
    swingHorizontalMode: capabilities.swingHorizontalMode,
    swingHorizontalModes,
    supportsTargetTemperature: capabilities.supportsTargetTemperature,
    supportsTargetTemperatureRange: capabilities.supportsTargetTemperatureRange,
    supportsTargetHumidity: capabilities.supportsTargetHumidity,
    supportsFanMode: capabilities.supportsFanMode,
    supportsPresetMode: capabilities.supportsPresetMode,
    supportsSwingMode: capabilities.supportsSwingMode,
    supportsSwingHorizontalMode: capabilities.supportsSwingHorizontalMode,
    supportsTurnOn: capabilities.supportsTurnOn,
    supportsTurnOff: capabilities.supportsTurnOff,
    temperatureUnit:
      toTrimmedString(liveEntity?.unit) ??
      toTrimmedString(rawAttributes?.temperature_unit) ??
      '',
    rawAttributes,
  };
}

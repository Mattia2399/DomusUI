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

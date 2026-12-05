import type { DashboardStateShape } from '../../hooks/useDashboardState';
import type {
  DashboardSection,
  SceneActionConfig,
  SceneIconKey,
  SceneKey,
  WeatherSecondaryInfo,
} from '../../types/dashboardModels';
import { SCENES_CATALOG } from '../widgets/ScenesCard';

/*
 * What the panel of a section reads and writes (dashboard-modifica.html). Moved unchanged from
 * RightSidebarManager on 03/12/2026: the same fields of the section, the same rules.
 */

export const SCENE_ACTION_SERVICE_SUGGESTIONS = [
  'script.turn_on',
  'scene.turn_on',
  'light.turn_on',
  'light.turn_off',
  'media_player.media_play_pause',
  'vacuum.start',
];

export function isValidSceneServiceId(serviceId: string) {
  const trimmed = serviceId.trim();
  const dotIndex = trimmed.indexOf('.');
  return dotIndex > 0 && dotIndex < trimmed.length - 1;
}

export function isValidScenePayloadJson(payloadJson: string | undefined) {
  const trimmed = payloadJson?.trim() ?? '';
  if (!trimmed) {
    return true;
  }
  try {
    const parsed = JSON.parse(trimmed);
    return Boolean(parsed) && typeof parsed === 'object' && !Array.isArray(parsed);
  } catch {
    return false;
  }
}

/** The scenes in view, in their order; a section without the list shows the first four. */
export function scenesInView(section: DashboardSection): SceneKey[] {
  return section.scenes ?? SCENES_CATALOG.slice(0, 4).map((scene) => scene.id);
}

export function resolveSceneAction(section: DashboardSection, sceneId: SceneKey): SceneActionConfig {
  const configured = section.sceneActions?.[sceneId];
  if (configured) {
    return configured;
  }
  const legacyScript = section.sceneScripts?.[sceneId];
  if (legacyScript?.trim().length) {
    return {
      type: 'script',
      scriptEntityId: legacyScript,
    };
  }
  return {
    type: 'script',
  };
}

export function resolveSceneLabel(section: DashboardSection, sceneId: SceneKey, fallback: string) {
  const customLabel = section.sceneLabels?.[sceneId]?.trim();
  return customLabel && customLabel.length > 0 ? customLabel : fallback;
}

export function resolveSceneIconKey(section: DashboardSection, sceneId: SceneKey, fallback: SceneIconKey): SceneIconKey {
  return section.sceneIcons?.[sceneId] ?? fallback;
}

/** What a scene still misses to run: the same checks as before, as a word for the line under its name. */
export type SceneActionStatus = 'hidden' | 'missingService' | 'invalidJson' | 'service' | 'script' | 'missingScript';

export function resolveSceneActionStatus(section: DashboardSection, sceneId: SceneKey, isActive: boolean): SceneActionStatus {
  if (!isActive) return 'hidden';
  const actionConfig = resolveSceneAction(section, sceneId);
  if (actionConfig.type === 'service') {
    if (!isValidSceneServiceId(actionConfig.service ?? '')) return 'missingService';
    if (!isValidScenePayloadJson(actionConfig.payloadJson)) return 'invalidJson';
    return 'service';
  }
  const configuredScript = actionConfig.scriptEntityId?.trim() ?? section.sceneScripts?.[sceneId]?.trim() ?? '';
  return configuredScript ? 'script' : 'missingScript';
}

export function upsertSceneLabel(section: DashboardSection, sceneId: SceneKey, nextLabel: string): DashboardSection {
  const nextSceneLabels: Partial<Record<SceneKey, string>> = {
    ...(section.sceneLabels ?? {}),
  };
  if (nextLabel.trim().length === 0) {
    delete nextSceneLabels[sceneId];
  } else {
    nextSceneLabels[sceneId] = nextLabel;
  }
  return {
    ...section,
    sceneLabels: Object.keys(nextSceneLabels).length ? nextSceneLabels : undefined,
  };
}

export function upsertSceneIcon(section: DashboardSection, sceneId: SceneKey, nextIconKey: SceneIconKey | ''): DashboardSection {
  const nextSceneIcons: Partial<Record<SceneKey, SceneIconKey>> = {
    ...(section.sceneIcons ?? {}),
  };
  if (!nextIconKey) {
    delete nextSceneIcons[sceneId];
  } else {
    nextSceneIcons[sceneId] = nextIconKey;
  }
  return {
    ...section,
    sceneIcons: Object.keys(nextSceneIcons).length ? nextSceneIcons : undefined,
  };
}

export function upsertSceneAction(
  section: DashboardSection,
  sceneId: SceneKey,
  updater: (current: SceneActionConfig) => SceneActionConfig,
): DashboardSection {
  const nextSceneActions: Partial<Record<SceneKey, SceneActionConfig>> = {
    ...(section.sceneActions ?? {}),
  };
  const currentAction =
    nextSceneActions[sceneId] ??
    (section.sceneScripts?.[sceneId]?.trim().length
      ? {
          type: 'script' as const,
          scriptEntityId: section.sceneScripts?.[sceneId],
        }
      : {
          type: 'script' as const,
        });
  const nextAction = updater(currentAction);
  const hasMeaningfulValue =
    Boolean(nextAction.type) ||
    (nextAction.scriptEntityId?.trim().length ?? 0) > 0 ||
    (nextAction.service?.trim().length ?? 0) > 0 ||
    (nextAction.entityId?.trim().length ?? 0) > 0 ||
    (nextAction.payloadJson?.trim().length ?? 0) > 0;

  if (hasMeaningfulValue) {
    nextSceneActions[sceneId] = nextAction;
  } else {
    delete nextSceneActions[sceneId];
  }

  return {
    ...section,
    sceneActions: Object.keys(nextSceneActions).length ? nextSceneActions : undefined,
  };
}

/** A scene shown or hidden: shown ones go to the end of the list, as before. */
export function toggleSceneInView(section: DashboardSection, sceneId: SceneKey): DashboardSection {
  const current = scenesInView(section);
  return {
    ...section,
    scenes: current.includes(sceneId) ? current.filter((item) => item !== sceneId) : [...current, sceneId],
  };
}

/** The new order of the scenes in view, from the list of their ids. */
export function reorderScenes(section: DashboardSection, ids: readonly string[]): DashboardSection {
  const current = scenesInView(section);
  const ordered = ids.filter((id): id is SceneKey => current.includes(id as SceneKey));
  return { ...section, scenes: [...ordered, ...current.filter((id) => !ordered.includes(id))] };
}

function toFiniteNumber(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function hasNumericAttribute(attributes: Record<string, unknown> | undefined, keys: string[]) {
  if (!attributes) {
    return false;
  }
  return keys.some((key) => toFiniteNumber(attributes[key]) !== undefined);
}

/** The second pieces of information the weather of the house really has (only those are offered). */
export function resolveWeatherSecondaryInfoOptions(weather: DashboardStateShape['weather']): WeatherSecondaryInfo[] {
  const attrs = weather.rawAttributes;
  const firstForecast = weather.forecast[0];
  const hasPrecipitation =
    hasNumericAttribute(attrs, ['precipitation_probability', 'rain_probability', 'precipitation']) ||
    toFiniteNumber(firstForecast?.precipitationProbability) !== undefined ||
    toFiniteNumber(firstForecast?.precipitationAmount) !== undefined ||
    toFiniteNumber(firstForecast?.precipitation) !== undefined ||
    (toFiniteNumber(weather.precipitation) ?? 0) > 0 ||
    (toFiniteNumber(weather.precipitationAmount) ?? 0) > 0;
  const hasWind =
    hasNumericAttribute(attrs, ['wind_speed', 'native_wind_speed', 'wind_gust_speed']) ||
    toFiniteNumber(firstForecast?.windSpeed) !== undefined ||
    toFiniteNumber(firstForecast?.windGustSpeed) !== undefined ||
    (toFiniteNumber(weather.windSpeed) ?? 0) > 0;
  const hasHumidity =
    hasNumericAttribute(attrs, ['humidity', 'relative_humidity']) ||
    toFiniteNumber(firstForecast?.humidity) !== undefined ||
    toFiniteNumber(weather.humidity) !== undefined;
  const hasPressure =
    hasNumericAttribute(attrs, ['pressure']) ||
    toFiniteNumber(firstForecast?.pressure) !== undefined ||
    toFiniteNumber(weather.pressure) !== undefined;
  const hasVisibility =
    hasNumericAttribute(attrs, ['visibility']) ||
    toFiniteNumber(weather.visibility) !== undefined;
  const hasUv =
    hasNumericAttribute(attrs, ['uv_index']) ||
    toFiniteNumber(firstForecast?.uvIndex) !== undefined ||
    toFiniteNumber(weather.uvIndex) !== undefined;
  const hasCloudCoverage =
    hasNumericAttribute(attrs, ['cloud_coverage']) ||
    toFiniteNumber(firstForecast?.cloudCoverage) !== undefined ||
    toFiniteNumber(weather.cloudCoverage) !== undefined;
  const hasDewPoint =
    hasNumericAttribute(attrs, ['dew_point', 'native_dew_point']) ||
    toFiniteNumber(firstForecast?.dewPoint) !== undefined ||
    toFiniteNumber(weather.dewPoint) !== undefined;

  const options: WeatherSecondaryInfo[] = ['auto'];
  if (hasPrecipitation) options.push('precipitation');
  if (hasWind) options.push('wind');
  if (hasHumidity) options.push('humidity');
  if (hasPressure) options.push('pressure');
  if (hasVisibility) options.push('visibility');
  if (hasUv) options.push('uv_index');
  if (hasCloudCoverage) options.push('cloud_coverage');
  if (hasDewPoint) options.push('dew_point');
  options.push('condition', 'range');
  return options;
}

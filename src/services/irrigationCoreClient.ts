import type { IrrigationConfigurationModel } from '../components/apps/irrigation/irrigationConfigurationModel';

export const IRRIGATION_CORE_TYPES = {
  getConfig: 'domusos/irrigation/get_config',
  saveConfig: 'domusos/irrigation/save_config',
  getState: 'domusos/irrigation/get_state',
  subscribe: 'domusos/irrigation/subscribe',
  startZone: 'domusos/irrigation/start_zone',
  startProgram: 'domusos/irrigation/start_program',
  skipNext: 'domusos/irrigation/skip_next',
  cancelSkip: 'domusos/irrigation/cancel_skip',
  stopZone: 'domusos/irrigation/stop_zone',
  pause: 'domusos/irrigation/pause',
  resume: 'domusos/irrigation/resume',
  stopAll: 'domusos/irrigation/stop_all',
  prepareLegacyRemoval: 'domusos/irrigation/prepare_legacy_removal',
  previewLegacyMigration: 'domusos/irrigation/preview_legacy_migration',
  confirmLegacyMigration: 'domusos/irrigation/confirm_legacy_migration',
} as const;

export type IrrigationCoreMode = 'enabled' | 'paused' | 'stopped' | 'fault';

export type IrrigationMigrationPreview = {
  token: string;
  revision: number;
  automations: { entityId: string; name: string; state: string | null; disabledBy: string | null }[];
  blockingActuators: string[];
  unverifiableAutomations?: string[];
  activeSessions: boolean;
};

export async function previewIrrigationLegacyMigration(callApi: IrrigationCallApi, config: IrrigationConfigurationModel, revision: number) {
  const result = await callApi<IrrigationMigrationPreview>({
    type: IRRIGATION_CORE_TYPES.previewLegacyMigration,
    config: toIrrigationCoreConfiguration(config),
    expected_revision: revision,
  }, { reportError: false, throwOnError: true });
  if (!result || !/^[a-f0-9]{32}$/.test(result.token) || !Array.isArray(result.automations) || !Array.isArray(result.blockingActuators)) {
    throw new Error('Anteprima migrazione non disponibile. Aggiorna Domus UI e l’integrazione.');
  }
  return result;
}

export type IrrigationCoreSession = {
  id: string;
  zoneId: string;
  entityId: string;
  state: 'queued' | 'opening' | 'running' | 'closing' | 'paused';
  source: 'manual' | 'program' | 'schedule' | 'service' | 'resume';
  startedAt: string | null;
  deadline: string | null;
  remainingSeconds: number;
  durationMin: number;
  baseDurationMin?: number;
  programRunId?: string;
  programId?: string;
  programName?: string;
  programZoneIndex?: number;
  programZoneCount?: number;
  reason?: string | null;
};

export type IrrigationCoreHistoryEntry = {
  sessionId?: string | null;
  zoneId?: string | null;
  source?: 'manual' | 'schedule' | 'service' | 'resume' | string | null;
  state?: 'completed' | 'interrupted' | 'failed' | 'skipped' | string | null;
  reason?: string | null;
  at?: string | null;
};

export type IrrigationCoreState = {
  available: true;
  revision: number;
  mode: IrrigationCoreMode;
  rain: { enabled: boolean; active: boolean; available: boolean; blocked: boolean; reason: string | null };
  sessions: IrrigationCoreSession[];
  programRuns?: { id: string; programId: string; programName: string; state: string; zoneIndex: number; zones: { zoneId: string; baseMinutes: number; minutes: number }[] }[];
  nextRuns?: { programId: string; programName: string; occurrenceId: string; scheduledAt: string; zones: { zoneId: string; baseMinutes: number; minutes: number }[]; totalMinutes: number }[];
  skips?: { id: string; programId: string; programName: string; occurrenceId: string; scheduledAt: string }[];
  history: IrrigationCoreHistoryEntry[];
  serverTime: string;
  legacyAutomations: string[];
  legacyAutomationsReadyForRemoval?: boolean;
  legacyAutomationsRequireRestart?: boolean;
  legacyMigrationRequired?: boolean;
  legacyMigrationStatus?: 'pending' | 'failed' | 'verified' | null;
  legacyAutomationsManualRecovery?: string[];
};

export type IrrigationCoreDocument = {
  schema: 'domusos-irrigation';
  version: 1 | 2;
  revision: number;
  mode: IrrigationCoreMode;
  legacyMigrationProposal?: ReturnType<typeof toIrrigationCoreConfiguration>;
  settings: {
    maximumManualDurationMin: number;
    maxConcurrentZones: number;
    parallelSafetyAcknowledged: boolean;
    rainSensorEnabled: boolean;
    rainSensorEntityId: string;
    blockOnRainSensorUnavailable: boolean;
    rainDuringCycle: 'stop_immediately' | 'finish_active';
    seasonalPercent?: number;
  };
  sources: {
    weatherEntityId: string;
    humidityEntityId: string;
    outdoorTempEntityId: string;
    soilMoistureEntityId: string;
    waterUsageEntityId: string;
    waterAverageEntityId: string;
  };
  zones: IrrigationConfigurationModel['zones'];
  programs?: NonNullable<IrrigationConfigurationModel['programs']>;
  legacyAutomations: string[];
};

export type IrrigationCallApi = <T = unknown>(
  message: Record<string, unknown>,
  options?: { reportError?: boolean; throwOnError?: boolean },
) => Promise<T | null>;

export type IrrigationSubscribeApi = <T = unknown>(
  message: Record<string, unknown>,
  callback: (event: T) => void,
) => Promise<() => void>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function isIrrigationCoreDocument(value: unknown): value is IrrigationCoreDocument {
  return isRecord(value) && value.schema === 'domusos-irrigation' && [1, 2].includes(Number(value.version)) &&
    Number.isInteger(value.revision) && isRecord(value.settings) && isRecord(value.sources) &&
    Array.isArray(value.zones);
}

export function isIrrigationCoreState(value: unknown): value is IrrigationCoreState {
  return isRecord(value) && value.available === true && Number.isInteger(value.revision) &&
    ['enabled', 'paused', 'stopped', 'fault'].includes(String(value.mode)) && Array.isArray(value.sessions);
}

export function fromIrrigationCoreDocument(document: IrrigationCoreDocument): IrrigationConfigurationModel {
  return {
    ...document.settings,
    ...document.sources,
    zones: document.zones.map((zone) => ({ ...zone })),
    programs: document.programs?.map((program) => ({ ...program, days: [...program.days], zones: program.zones.map((step) => ({ ...step })) })),
  };
}

export function toIrrigationCoreConfiguration(config: IrrigationConfigurationModel) {
  return {
    settings: {
      maximumManualDurationMin: config.maximumManualDurationMin,
      maxConcurrentZones: config.maxConcurrentZones,
      parallelSafetyAcknowledged: config.parallelSafetyAcknowledged,
      rainSensorEnabled: config.rainSensorEnabled,
      rainSensorEntityId: config.rainSensorEntityId,
      blockOnRainSensorUnavailable: config.blockOnRainSensorUnavailable,
      rainDuringCycle: config.rainDuringCycle,
      seasonalPercent: config.seasonalPercent ?? 100,
    },
    sources: {
      weatherEntityId: config.weatherEntityId,
      humidityEntityId: config.humidityEntityId,
      outdoorTempEntityId: config.outdoorTempEntityId,
      soilMoistureEntityId: config.soilMoistureEntityId,
      waterUsageEntityId: config.waterUsageEntityId,
      waterAverageEntityId: config.waterAverageEntityId,
    },
    zones: config.zones.map((zone) => ({ ...zone })),
    ...(config.programs ? { programs: config.programs.map((program) => ({ ...program, days: [...program.days], zones: program.zones.map((step) => ({ ...step })) })) } : {}),
  };
}

export async function getIrrigationCoreConfig(callApi: IrrigationCallApi) {
  const result = await callApi<IrrigationCoreDocument>(
    { type: IRRIGATION_CORE_TYPES.getConfig },
    { reportError: false, throwOnError: true },
  );
  if (!isIrrigationCoreDocument(result)) throw new Error('Risposta Domus Core non valida.');
  return result;
}

export async function getIrrigationCoreState(callApi: IrrigationCallApi) {
  const result = await callApi<IrrigationCoreState>(
    { type: IRRIGATION_CORE_TYPES.getState },
    { reportError: false, throwOnError: true },
  );
  if (!isIrrigationCoreState(result)) throw new Error('Stato Domus Core non valido.');
  return result;
}

export async function saveIrrigationCoreConfig(
  callApi: IrrigationCallApi,
  config: IrrigationConfigurationModel,
  expectedRevision: number | null,
  migrateLegacy = false,
) {
  const result = await callApi<IrrigationCoreDocument>(
    {
      type: IRRIGATION_CORE_TYPES.saveConfig,
      config: toIrrigationCoreConfiguration(config),
      expected_revision: expectedRevision,
      migrate_legacy: migrateLegacy,
    },
    { reportError: false, throwOnError: true },
  );
  if (!isIrrigationCoreDocument(result)) throw new Error('Salvataggio Domus Core non confermato.');
  return result;
}

export async function callIrrigationCoreCommand<T = IrrigationCoreState>(
  callApi: IrrigationCallApi,
  type: string,
  payload: Record<string, unknown> = {},
) {
  return callApi<T>({ type, ...payload }, { reportError: false, throwOnError: true });
}

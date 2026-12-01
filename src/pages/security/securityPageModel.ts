/*
 * What the Security page (/security, docs/design/app/sicurezza.html) reads from Home Assistant: the
 * central and its modes, the shield in its states, the doors and windows, the locks, the cameras and
 * the activity of the day. Only what the entities expose: no mode the central does not support, no
 * exit time Home Assistant does not give, no camera or lock that does not exist.
 */
import type { MockEntityState, MockEntityStateMap } from '../../types/ha';
import type { TranslationKey } from '../../i18n/translations';
import {
  ALARM_FEATURE_ARM_AWAY,
  ALARM_FEATURE_ARM_CUSTOM_BYPASS,
  ALARM_FEATURE_ARM_HOME,
  ALARM_FEATURE_ARM_NIGHT,
  ALARM_FEATURE_ARM_VACATION,
  ALARM_FEATURE_TRIGGER,
  alarmSupportsFeature,
  normalizeAlarmState,
  resolveAlarmSupportedFeatures,
} from '../../utils/alarmUtils';
import {
  SECURITY_CENTER_STORAGE_KEYS,
  readSecurityCenterSelection,
  securityCameraCandidates,
  securitySensorCandidates,
} from '../../services/securityCenterSelection';
import { parseStateHistory, securityKindOf, toSecurityModel, type SecurityModel } from '../../components/devices/model/security';

export type SecurityMode = 'armed_away' | 'armed_home' | 'armed_night' | 'armed_vacation' | 'armed_custom_bypass';

type ModeDefinition = { state: SecurityMode; feature: number; label: TranslationKey; note: TranslationKey };

/** The modes in the order of the sheet, with the bit of supported_features that allows each. */
export const SECURITY_MODES: readonly ModeDefinition[] = [
  { state: 'armed_away', feature: ALARM_FEATURE_ARM_AWAY, label: 'securityPage.mode.away', note: 'securityPage.modeNote.away' },
  { state: 'armed_home', feature: ALARM_FEATURE_ARM_HOME, label: 'securityPage.mode.home', note: 'securityPage.modeNote.home' },
  { state: 'armed_night', feature: ALARM_FEATURE_ARM_NIGHT, label: 'securityPage.mode.night', note: 'securityPage.modeNote.night' },
  { state: 'armed_vacation', feature: ALARM_FEATURE_ARM_VACATION, label: 'securityPage.mode.vacation', note: 'securityPage.modeNote.vacation' },
  { state: 'armed_custom_bypass', feature: ALARM_FEATURE_ARM_CUSTOM_BYPASS, label: 'securityPage.mode.custom', note: 'securityPage.modeNote.custom' },
];

export function modeDefinition(state: string): ModeDefinition | undefined {
  return SECURITY_MODES.find((mode) => mode.state === state);
}

/** The modes of the central: those in supported_features; without the attribute, only Fuori casa (decided in phase 0). */
export function supportedModes(entity: MockEntityState | undefined): ModeDefinition[] {
  if (!entity) return [];
  const features = resolveAlarmSupportedFeatures(entity);
  if (typeof features !== 'number' || !Number.isFinite(features)) return SECURITY_MODES.filter((mode) => mode.state === 'armed_away');
  return SECURITY_MODES.filter((mode) => alarmSupportsFeature(features, mode.feature));
}

/** The central can be set off by hand (the SOS row). */
export function supportsTrigger(entity: MockEntityState | undefined): boolean {
  const features = resolveAlarmSupportedFeatures(entity);
  return typeof features === 'number' && Number.isFinite(features) && alarmSupportsFeature(features, ALARM_FEATURE_TRIGGER);
}

/** The central shown: the one chosen on this device, or the first Home Assistant has. */
export function resolveSecurityAlarmId(states: MockEntityStateMap, chosen: string): string | null {
  if (chosen && states[chosen]) return chosen;
  return (
    Object.keys(states)
      .filter((entityId) => entityId.startsWith('alarm_control_panel.'))
      .sort()[0] ?? null
  );
}

function readTime(raw: unknown): number | null {
  const time = typeof raw === 'number' ? (raw < 1e12 ? raw * 1000 : raw) : typeof raw === 'string' ? Date.parse(raw) : Number.NaN;
  return Number.isFinite(time) ? time : null;
}

/** When the state of an entity last changed, in ms (last_changed); null when Home Assistant does not say. */
export function entityChangedTime(entity: MockEntityState | undefined): number | null {
  return readTime(entity?.rawAttributes?.__last_changed ?? entity?.rawAttributes?.last_changed);
}

/** When Home Assistant last heard from an entity (last_updated, else last_changed). */
export function entityUpdatedTime(entity: MockEntityState | undefined): number | null {
  return readTime(entity?.rawAttributes?.__last_updated ?? entity?.rawAttributes?.last_updated) ?? entityChangedTime(entity);
}

/* ---------- The shield ---------- */

export type ShieldKind = 'none' | 'disarmed' | 'arming' | 'armed' | 'entry' | 'disarming' | 'triggered' | 'unavailable';

export type ShieldView = {
  kind: ShieldKind;
  /** The seconds left, only when Home Assistant gives the time. */
  seconds: number | null;
  /** The mode in use, when armed. */
  mode: SecurityMode | null;
};

/**
 * The state the shield draws, from the state of Home Assistant (normalised) and the countdown of the
 * alarm flow (useAlarmCommand): HA `arming` is the time to leave, `pending` the time to disarm after
 * someone came in.
 */
export function resolveShieldView({
  hasAlarm,
  liveState,
  shieldState,
  countdownSeconds,
}: {
  hasAlarm: boolean;
  liveState: string;
  /** resolvedShieldState of useAlarmCommand. */
  shieldState: string;
  /** delayRemainingSeconds while a countdown runs, else null. */
  countdownSeconds: number | null;
}): ShieldView {
  const none = { seconds: null, mode: null };
  if (!hasAlarm) return { kind: 'none', ...none };
  if (shieldState === 'unavailable') return { kind: 'unavailable', ...none };
  const live = normalizeAlarmState(liveState);
  if (live === 'triggered') return { kind: 'triggered', ...none };
  if (live === 'pending') return { kind: 'entry', seconds: countdownSeconds, mode: null };
  if (live === 'arming') return { kind: 'arming', seconds: countdownSeconds, mode: null };
  if (live === 'disarming') return { kind: 'disarming', ...none };
  if (modeDefinition(live)) return { kind: 'armed', seconds: null, mode: live as SecurityMode };
  if (shieldState === 'pending' && countdownSeconds !== null) return { kind: 'arming', seconds: countdownSeconds, mode: null };
  return { kind: 'disarmed', ...none };
}

/* ---------- Doors and windows, locks, cameras ---------- */

export type OpeningItem = { entityId: string; name: string; open: boolean; available: boolean };

/** The protected sensors of this device: the ones picked in the settings, or every security sensor. */
export function protectedSensorIds(states: MockEntityStateMap, locale: string): string[] {
  const candidates = securitySensorCandidates(states, locale);
  const picked = readSecurityCenterSelection(SECURITY_CENTER_STORAGE_KEYS.visibleSensorEntityIds);
  if (picked === null) return candidates;
  const known = new Set(candidates);
  return picked.filter((entityId) => known.has(entityId));
}

/**
 * The order of the prototype (docs/design/app/sicurezza.html): doors, then windows, then movement,
 * then the rest (vibration, water, others).
 */
export function sensorRank(entityId: string, states: MockEntityStateMap, kind: SensorKind): number {
  if (kind === 'contact') {
    const deviceClass = `${states[entityId]?.rawAttributes?.device_class ?? ''}`.trim().toLowerCase();
    return deviceClass === 'window' ? 1 : 0;
  }
  return kind === 'motion' ? 2 : kind === 'vibration' ? 3 : kind === 'leak' ? 4 : 5;
}

/** The doors and windows among the protected sensors: the open ones first, then doors before windows. */
export function openingsOf(states: MockEntityStateMap, sensorIds: readonly string[], locale: string): OpeningItem[] {
  return sensorIds
    .filter((entityId) => securityKindOf(entityId, states[entityId]) === 'contact')
    .map((entityId) => {
      const model = toSecurityModel(entityId, states[entityId]) as SecurityModel;
      return { entityId, name: model.name, open: model.available && model.active, available: model.available };
    })
    .sort(
      (left, right) =>
        Number(right.open) - Number(left.open) ||
        sensorRank(left.entityId, states, 'contact') - sensorRank(right.entityId, states, 'contact') ||
        left.name.localeCompare(right.name, locale),
    );
}

export type SensorKind = 'contact' | 'motion' | 'vibration' | 'leak' | 'other';
export type SensorItem = { entityId: string; name: string; kind: SensorKind; active: boolean; available: boolean };

/** Every protected sensor, for the subpage Sensori: doors and windows, then movement and the rest; those that are on first in each. */
export function sensorsOf(states: MockEntityStateMap, sensorIds: readonly string[], locale: string): SensorItem[] {
  return sensorIds
    .map((entityId) => {
      const entity = states[entityId];
      const model = toSecurityModel(entityId, entity);
      const kind: SensorKind = model && model.kind !== 'lock' && model.kind !== 'camera' ? model.kind : 'other';
      const state = `${entity?.state ?? ''}`.trim().toLowerCase();
      const available = Boolean(entity) && state !== '' && state !== 'unavailable' && state !== 'unknown';
      const friendly = entity?.rawAttributes?.friendly_name;
      const name = model?.name ?? (typeof friendly === 'string' && friendly.trim() ? friendly.trim() : entityId.split('.')[1] ?? entityId);
      return { entityId, name, kind, active: available && state === 'on', available };
    })
    .sort(
      (left, right) =>
        sensorRank(left.entityId, states, left.kind) - sensorRank(right.entityId, states, right.kind) ||
        Number(right.active) - Number(left.active) ||
        left.name.localeCompare(right.name, locale),
    );
}

/** What a sensor says now, as an i18n key: "Aperta", "Movimento", "Non disponibile"… */
export function sensorStateKey(item: SensorItem): TranslationKey {
  if (!item.available) return 'securityPage.locks.unavailable';
  if (item.kind === 'contact') return item.active ? 'securityPage.openings.open' : 'securityPage.openings.closed';
  if (item.kind === 'motion') return item.active ? 'securityPage.sensors.motion' : 'securityPage.sensors.still';
  if (item.kind === 'leak') return item.active ? 'securityPage.sensors.wet' : 'securityPage.sensors.dry';
  return item.active ? 'securityPage.sensors.active' : 'securityPage.sensors.idle';
}

export function locksOf(states: MockEntityStateMap, locale: string): SecurityModel[] {
  return Object.keys(states)
    .filter((entityId) => entityId.startsWith('lock.'))
    .map((entityId) => toSecurityModel(entityId, states[entityId]) as SecurityModel)
    .sort((left, right) => left.name.localeCompare(right.name, locale));
}

/** The cameras of this device: the ones picked in the settings, or all. */
export function cameraIdsOf(states: MockEntityStateMap, locale: string): string[] {
  const candidates = securityCameraCandidates(states, locale);
  const picked = readSecurityCenterSelection(SECURITY_CENTER_STORAGE_KEYS.visibleCameraEntityIds);
  if (picked === null) return candidates;
  const known = new Set(candidates);
  return picked.filter((entityId) => known.has(entityId));
}

/* ---------- Activity ---------- */

export const ACTIVITY_WINDOW_MS = 24 * 3_600_000;

export type ActivityEvent = {
  id: string;
  at: number;
  entityId: string;
  /** `sensor`: a protected sensor that is not a door or a window; read only to say why the alarm went off. */
  kind: 'alarm' | 'lock' | 'opening' | 'sensor';
  state: string;
  name: string;
};

/**
 * The changes of the day of the alarm, the locks and the doors and windows, newest first, from the
 * answer of history/history_during_period. The state each one had when the day began is not a change.
 */
export function activityFromHistory(payload: unknown, entities: ReadonlyArray<{ entityId: string; kind: ActivityEvent['kind']; name: string }>, from: number): ActivityEvent[] {
  const events: ActivityEvent[] = [];
  entities.forEach(({ entityId, kind, name }) => {
    parseStateHistory(payload, entityId).forEach((change, index) => {
      if (index === 0 && change.t <= from + 1000) return;
      if (change.t < from) return;
      const state = kind === 'alarm' ? normalizeAlarmState(change.state) : change.state;
      if (!activityCounts(kind, state)) return;
      events.push({ id: `${entityId}-${change.t}`, at: change.t, entityId, kind, state, name });
    });
  });
  return events.sort((left, right) => right.at - left.at);
}

/** Only the changes that say something: armed, disarmed, set off; locked, unlocked; opened, closed. */
function activityCounts(kind: ActivityEvent['kind'], state: string) {
  if (kind === 'alarm') return state === 'disarmed' || state === 'triggered' || Boolean(modeDefinition(state));
  if (kind === 'lock') return state === 'locked' || state === 'unlocked' || state === 'open' || state === 'jammed';
  return state === 'on' || state === 'off';
}

/** The events the Activity lists: the alarm, the locks, the doors and windows (decided in phase 0). */
export function listedActivity(events: readonly ActivityEvent[]): ActivityEvent[] {
  return events.filter((event) => event.kind !== 'sensor');
}

/** How long before the alarm went off a sensor can be its cause: the entry time of a central is shorter. */
export const TRIGGER_CAUSE_WINDOW_MS = 10 * 60_000;

/**
 * Why the alarm went off: the last protected sensor that turned on in the minutes before it did.
 * Null when the history does not say (Home Assistant does not give the cause of a trigger).
 */
export function triggerCause(events: readonly ActivityEvent[], triggeredAt: number | null): ActivityEvent | null {
  if (triggeredAt === null) return null;
  return (
    events.find(
      (event) =>
        (event.kind === 'opening' || event.kind === 'sensor') &&
        event.state === 'on' &&
        event.at <= triggeredAt + 5_000 &&
        event.at >= triggeredAt - TRIGGER_CAUSE_WINDOW_MS,
    ) ?? null
  );
}

/* ---------- Time ---------- */

/** HH:MM today; the short day and the time on other days. */
export function formatClock(time: number, locale: string, now = Date.now()): string {
  const date = new Date(time);
  const sameDay = new Date(now).toDateString() === date.toDateString();
  return new Intl.DateTimeFormat(locale, sameDay ? { hour: '2-digit', minute: '2-digit' } : { weekday: 'short', hour: '2-digit', minute: '2-digit' }).format(date);
}

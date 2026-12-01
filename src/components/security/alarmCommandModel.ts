/*
 * The pure parts of the alarm command flow of /security, moved unchanged from SecurityDashboard.jsx
 * into one place for useAlarmCommand (passo 4, phase 2): what each state asks of Home Assistant,
 * when a code is needed, how a code is cleaned, and how the state of Home Assistant reads on the shield.
 */
import type { TranslationKey } from '../../i18n/translations';

export type AlarmTargetState =
  | 'disarmed'
  | 'armed_home'
  | 'armed_away'
  | 'armed_night'
  | 'armed_vacation'
  | 'armed_custom_bypass'
  | 'triggered';

export type AlarmCodeFormat = 'number' | 'text' | null;

export const ALARM_SERVICE_BY_STATE: Record<string, string> = {
  disarmed: 'alarm_disarm',
  armed_home: 'alarm_arm_home',
  armed_away: 'alarm_arm_away',
  armed_night: 'alarm_arm_night',
  armed_vacation: 'alarm_arm_vacation',
  armed_custom_bypass: 'alarm_arm_custom_bypass',
  triggered: 'alarm_trigger',
};

export const ALARM_ACTION_BY_STATE = {
  disarmed: 'disarm',
  armed_home: 'arm_home',
  armed_away: 'arm_away',
  armed_night: 'arm_night',
  armed_vacation: 'arm_vacation',
  armed_custom_bypass: 'arm_custom_bypass',
  triggered: 'trigger',
} as const;

export const ALARM_STATE_TRANSLATION_KEYS: Record<string, TranslationKey> = {
  disarmed: 'security.state.disarmed',
  armed_home: 'security.state.home',
  armed_away: 'security.state.away',
  armed_night: 'security.state.night',
  armed_vacation: 'security.state.vacation',
  armed_custom_bypass: 'security.state.bypass',
  pending: 'security.state.pending',
  arming: 'security.state.arming',
  disarming: 'security.state.disarming',
  triggered: 'security.state.triggered',
  unavailable: 'security.state.unavailable',
  unknown: 'security.state.unknown',
};

/** The states the shield draws (ALARM_VISUALS of the page). */
const SHIELD_STATES = new Set([
  'disarmed',
  'armed_home',
  'armed_away',
  'armed_night',
  'armed_vacation',
  'armed_custom_bypass',
  'triggered',
  'pending',
  'unavailable',
]);

export function mapAlarmStateForShield(normalizedState: string, fallbackState: string) {
  if (normalizedState === 'pending' || normalizedState === 'arming' || normalizedState === 'disarming') return 'pending';
  if (SHIELD_STATES.has(normalizedState)) return normalizedState;
  if (normalizedState === 'unknown' || normalizedState === 'unavailable') return 'unavailable';
  return fallbackState;
}

function toPositiveNumber(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
  if (typeof value === 'string') {
    const parsed = Number.parseFloat(value.trim().replace(',', '.'));
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return null;
}

/** The exit time Home Assistant exposes, in seconds, or null. */
export function resolveAlarmExitDelaySeconds(rawAttributes: Record<string, unknown> | null | undefined) {
  if (!rawAttributes || typeof rawAttributes !== 'object') return null;
  for (const key of ['delay_time', 'arming_time', 'exit_delay', 'pending_time', 'delay']) {
    const parsed = toPositiveNumber(rawAttributes[key]);
    if (parsed !== null) return Math.round(parsed);
  }
  return null;
}

// FeatureDetector (logica capability invariata)
export function resolveAlarmCodeFormat(rawAttributes: Record<string, unknown> | null | undefined): AlarmCodeFormat {
  const raw = `${rawAttributes?.code_format ?? ''}`.trim().toLowerCase();
  if (raw === 'number' || raw === 'numeric') return 'number';
  if (raw === 'text' || raw === 'string') return 'text';
  return null;
}

export function sanitizeAlarmCode(value: unknown, codeFormat: AlarmCodeFormat) {
  const raw = `${value ?? ''}`;
  if (codeFormat === 'number') return raw.replace(/[^\d]/g, '').slice(0, 16);
  return raw.trim().slice(0, 48);
}

export function isAlarmCodeRequiredForState(nextState: string, rawAttributes: Record<string, unknown> | null | undefined) {
  const codeFormat = resolveAlarmCodeFormat(rawAttributes);
  const codeArmRequired = rawAttributes?.code_arm_required === true;
  const hasCodeCapability = Boolean(codeFormat) || codeArmRequired;
  if (!hasCodeCapability) return false;
  if (nextState === 'disarmed' || nextState === 'triggered') return true;
  return codeArmRequired;
}

export function resolveAlarmActionKind(nextState: string) {
  return ALARM_ACTION_BY_STATE[nextState as keyof typeof ALARM_ACTION_BY_STATE] ?? 'arm_away';
}

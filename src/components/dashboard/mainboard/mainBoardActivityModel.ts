import {
  toFiniteNumber,
  toTrimmedString,
  normalizeLower,
  toTimestampMs,
} from './mainBoardValueUtils';
import {
  type HaLogbookEvent,
} from '../../../services/haIdentityPresentation';
import {
  normalizeLockState,
} from './mainBoardLockModel';
import {
  type LockActivityKind,
  type LockActivityEntry,
} from '../../settings/lockPanelTypes';
import {
  normalizeAlarmState,
} from '../../../utils/alarmUtils';

export const DEFAULT_ACTIVITY_WINDOW_HOURS = 24;

export const DEFAULT_ACTIVITY_MAX_ENTRIES = 6;

export const MIN_ACTIVITY_WINDOW_HOURS = 1;

export const MAX_ACTIVITY_WINDOW_HOURS = 168;

export const MIN_ACTIVITY_MAX_ENTRIES = 1;

export const MAX_ACTIVITY_MAX_ENTRIES = 30;

export type ActivityTimelineEntry = {
  id: string;
  text: string;
  timestampMs: number;
  actor: string;
  entityId: string | undefined;
} & Partial<Pick<LockActivityEntry, 'kind' | 'userActor' | 'source'>>;

export type ActivityTimelineStatus = 'idle' | 'loading' | 'available' | 'empty' | 'unavailable' | 'offline';

export function resolveActivityWindowHours(value: unknown) {
  const parsed = toFiniteNumber(value);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_ACTIVITY_WINDOW_HOURS;
  }
  return Math.max(MIN_ACTIVITY_WINDOW_HOURS, Math.min(MAX_ACTIVITY_WINDOW_HOURS, Math.round(parsed as number)));
}

export function resolveActivityMaxEntries(value: unknown) {
  const parsed = toFiniteNumber(value);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_ACTIVITY_MAX_ENTRIES;
  }
  return Math.max(MIN_ACTIVITY_MAX_ENTRIES, Math.min(MAX_ACTIVITY_MAX_ENTRIES, Math.round(parsed as number)));
}

export function formatActivityTimeLabel(timestampMs: number) {
  return new Date(timestampMs).toLocaleTimeString('it-IT', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function resolveActivityActor(
  event: HaLogbookEvent,
  userNamesById: Record<string, string>,
  fallbackActor?: string,
) {
  const directUserName =
    toTrimmedString(event.context_user_name) ??
    toTrimmedString(event.user_name) ??
    toTrimmedString(event.context?.user_name);
  if (directUserName) {
    return directUserName;
  }
  const contextUserId =
    toTrimmedString(event.context_user_id) ??
    toTrimmedString(event.user_id) ??
    toTrimmedString(event.context?.user_id);
  if (contextUserId && userNamesById[contextUserId]) {
    return userNamesById[contextUserId];
  }
  return fallbackActor?.trim() || '';
}

export function resolveLockActivityVerb(event: HaLogbookEvent) {
  const normalizedState = normalizeLockState(toTrimmedString(event.state));
  const message = normalizeLower(toTrimmedString(event.message));
  if (
    normalizedState === 'unlocked' ||
    normalizedState === 'unlocking' ||
    message.includes('unlock') ||
    message.includes('sblocc')
  ) {
    return 'ha sbloccato';
  }
  if (
    normalizedState === 'locked' ||
    normalizedState === 'locking' ||
    message.includes(' locked') ||
    message.startsWith('locked') ||
    message.includes(' blocc')
  ) {
    return 'ha bloccato';
  }
  if (normalizedState === 'open' || message.includes(' open')) {
    return 'ha aperto';
  }
  if (normalizedState === 'unavailable' || message.includes('non disponibile') || message.includes('unavailable')) {
    return 'ha reso non disponibile';
  }
  return 'ha aggiornato la serratura';
}

export function resolveLockActivityKind(event: HaLogbookEvent): LockActivityKind {
  const normalizedState = normalizeLockState(toTrimmedString(event.state));
  const message = normalizeLower(toTrimmedString(event.message));
  if (normalizedState === 'jammed' || message.includes('jam') || message.includes('incepp')) return 'jam';
  if (normalizedState === 'open' || normalizedState === 'opening') return 'open';
  if (normalizedState === 'unlocked' || normalizedState === 'unlocking' || message.includes('unlock') || message.includes('sblocc')) {
    return 'unlock';
  }
  if (normalizedState === 'locked' || normalizedState === 'locking' || message.includes('locked') || message.includes('blocc')) {
    return 'lock';
  }
  return 'other';
}

export function resolveLockActivitySource(event: HaLogbookEvent, userActor: string | undefined): LockActivityEntry['source'] {
  const contextDomain = normalizeLower(toTrimmedString(event.context_domain));
  const contextEntityId = normalizeLower(toTrimmedString(event.context_entity_id));
  if (contextDomain === 'automation' || contextDomain === 'script' || contextEntityId.startsWith('automation.') || contextEntityId.startsWith('script.')) {
    const name = toTrimmedString(event.context_name) ?? toTrimmedString(event.context_entity_id_name);
    return name ? { kind: 'automation', name } : undefined;
  }
  if (!userActor && !toTrimmedString(event.context_event_type) && !contextDomain) {
    return { kind: 'lock' };
  }
  return undefined;
}

export function resolveAlarmActivityVerb(event: HaLogbookEvent) {
  const normalizedState = normalizeAlarmState(toTrimmedString(event.state));
  const message = normalizeLower(toTrimmedString(event.message));
  if (normalizedState === 'disarmed' || message.includes('disarm') || message.includes('disinser')) {
    return 'ha disinserito';
  }
  if (normalizedState === 'armed_home' || message.includes('armed_home') || message.includes('arm home')) {
    return 'ha inserito Casa';
  }
  if (normalizedState === 'armed_away' || message.includes('armed_away') || message.includes('arm away')) {
    return 'ha inserito Fuori';
  }
  if (normalizedState === 'armed_night' || message.includes('armed_night') || message.includes('arm night')) {
    return 'ha inserito Notte';
  }
  if (normalizedState === 'armed_vacation' || message.includes('armed_vacation') || message.includes('vacation')) {
    return 'ha inserito Vacanza';
  }
  if (
    normalizedState === 'armed_custom_bypass' ||
    message.includes('custom_bypass') ||
    message.includes('bypass')
  ) {
    return 'ha inserito Bypass';
  }
  if (normalizedState === 'triggered' || message.includes('trigger')) {
    return 'ha attivato il trigger';
  }
  if (normalizedState === 'arming' || normalizedState === 'pending') {
    return 'ha avviato inserimento';
  }
  if (normalizedState === 'disarming') {
    return 'ha avviato disinserimento';
  }
  return "ha aggiornato l'allarme";
}

export function resolveLockLogbookText(actor: string, verb: string, entityName: string, timestampMs: number) {
  return `${actor} ${verb} ${entityName} ${formatActivityTimeLabel(timestampMs)}`;
}

export function resolveAlarmLogbookText(actor: string, verb: string, entityName: string, timestampMs: number) {
  return `${actor} ${verb} ${entityName} ${formatActivityTimeLabel(timestampMs)}`;
}

export function buildTimelineEntries(
  events: HaLogbookEvent[],
  actorResolver: (event: HaLogbookEvent) => string,
  verbResolver: (event: HaLogbookEvent) => string,
  maxEntries: number,
  textResolver?: (event: HaLogbookEvent, timestampMs: number, actor: string, verb: string) => string,
  detailResolver?: (event: HaLogbookEvent) => Partial<Pick<ActivityTimelineEntry, 'kind' | 'userActor' | 'source'>>,
) {
  return events
    .map((event, index) => {
      const timestampMs = toTimestampMs(event.when);
      if (!timestampMs) {
        return null;
      }
      const entityId = toTrimmedString(event.entity_id);
      const actor = actorResolver(event);
      const verb = verbResolver(event);
      return {
        id: `${entityId ?? 'event'}-${timestampMs}-${index}`,
        entityId,
        timestampMs,
        actor,
        text: textResolver?.(event, timestampMs, actor, verb) ?? `${actor} ${verb} ${formatActivityTimeLabel(timestampMs)}`,
        ...detailResolver?.(event),
      } satisfies ActivityTimelineEntry;
    })
    .filter((entry): entry is ActivityTimelineEntry => entry !== null)
    .sort((left, right) => right.timestampMs - left.timestampMs)
    .slice(0, maxEntries);
}

export const HA_ACTIVITY_REFRESH_MS = 30000;

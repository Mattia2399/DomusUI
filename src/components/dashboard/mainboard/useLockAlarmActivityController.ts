import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';
import type { useI18n } from '../../../i18n/I18nProvider';
import type { PanelApiCall } from '../../devices/panels/panelServicesContext';
import { parseHaLogbookEvents } from '../../../services/haIdentityPresentation';
import { normalizeLower, toTrimmedString } from './mainBoardValueUtils';
import {
  resolveActivityActor,
  resolveLockActivityVerb,
  resolveLockActivityKind,
  resolveLockActivitySource,
  resolveAlarmActivityVerb,
  resolveLockLogbookText,
  resolveAlarmLogbookText,
  buildTimelineEntries,
  DEFAULT_ACTIVITY_WINDOW_HOURS, DEFAULT_ACTIVITY_MAX_ENTRIES, HA_ACTIVITY_REFRESH_MS,
  type ActivityTimelineEntry, type ActivityTimelineStatus,
} from './mainBoardActivityModel';

export type LockAlarmActivityTarget = {
  kind: 'lock' | 'alarm';
  entityId: string;
  entityName: string;
  activityWindowHours: number;
  activityMaxEntries: number;
  fallbackActor?: string;
  refreshKey: string;
};

export type LockAlarmActivityControllerOptions = {
  activeActivityTarget: LockAlarmActivityTarget | null;
  activeActivityUsesMockAlarm: boolean;
  isHaConnected: boolean;
  callHaApi: PanelApiCall;
  haUserNamesById: Record<string, string>;
  currentUserName?: string;
  t: ReturnType<typeof useI18n>['t'];
};

const clearTimeoutArrayForEntity = (
    timeoutRef: React.MutableRefObject<Record<string, number[]>>,
    entityId: string,
  ) => {
    const timeoutIds = timeoutRef.current[entityId];
    if (!timeoutIds) {
      return;
    }
    timeoutIds.forEach((timeoutId) => window.clearTimeout(timeoutId));
    delete timeoutRef.current[entityId];
  };

const clearTimeoutArrayRegistry = (timeoutRef: React.MutableRefObject<Record<string, number[]>>) => {
    Object.values(timeoutRef.current).forEach((timeoutIds) => {
      timeoutIds.forEach((timeoutId) => window.clearTimeout(timeoutId));
    });
    timeoutRef.current = {};
  };

/** Owns logbook reads, activity maps and retry timers; callers retain target selection and access gates. */
export function useLockAlarmActivityController({ activeActivityTarget, activeActivityUsesMockAlarm, isHaConnected, callHaApi, haUserNamesById, currentUserName, t }: LockAlarmActivityControllerOptions) {
  const [lockTimelineByEntity, setLockTimelineByEntity] = useState<Record<string, ActivityTimelineEntry[]>>({});
  const [lockActivityStatusByEntity, setLockActivityStatusByEntity] = useState<Record<string, ActivityTimelineStatus>>({});
  const [alarmTimelineByEntity, setAlarmTimelineByEntity] = useState<Record<string, ActivityTimelineEntry[]>>({});
  const [alarmActivityStatusByEntity, setAlarmActivityStatusByEntity] = useState<Record<string, ActivityTimelineStatus>>({});
  const [activityRefreshNonce, setActivityRefreshNonce] = useState(0);
  const lockActivityRefreshTimeoutRef = useRef<Record<string, number[]>>({});
  const alarmActivityRefreshTimeoutRef = useRef<Record<string, number[]>>({});
  const activityFetchSeqRef = useRef(0);

  const scheduleLockActivityRefresh = useCallback((entityId: string) => {
    const normalizedEntityId = entityId.trim();
    if (!normalizedEntityId) {
      return;
    }
    clearTimeoutArrayForEntity(lockActivityRefreshTimeoutRef, normalizedEntityId);
    setLockTimelineByEntity((current) => ({
      ...current,
      [normalizedEntityId]: [],
    }));
    setLockActivityStatusByEntity((current) => ({
      ...current,
      [normalizedEntityId]: 'loading',
    }));
    setActivityRefreshNonce((current) => current + 1);
    lockActivityRefreshTimeoutRef.current[normalizedEntityId] = [900, 2600, 5200].map((delayMs) =>
      window.setTimeout(() => {
        setActivityRefreshNonce((current) => current + 1);
      }, delayMs),
    );
  }, []);

  const scheduleAlarmActivityRefresh = useCallback((entityId: string) => {
    const normalizedEntityId = entityId.trim();
    if (!normalizedEntityId) {
      return;
    }
    clearTimeoutArrayForEntity(alarmActivityRefreshTimeoutRef, normalizedEntityId);
    setAlarmTimelineByEntity((current) => ({
      ...current,
      [normalizedEntityId]: [],
    }));
    setAlarmActivityStatusByEntity((current) => ({
      ...current,
      [normalizedEntityId]: 'loading',
    }));
    setActivityRefreshNonce((current) => current + 1);
    alarmActivityRefreshTimeoutRef.current[normalizedEntityId] = [900, 2600, 5200].map((delayMs) =>
      window.setTimeout(() => {
        setActivityRefreshNonce((current) => current + 1);
      }, delayMs),
    );
  }, []);

  useEffect(() => () => {
    clearTimeoutArrayRegistry(lockActivityRefreshTimeoutRef);
    clearTimeoutArrayRegistry(alarmActivityRefreshTimeoutRef);
  }, []);

  useEffect(() => {
    if (isHaConnected) return;
    clearTimeoutArrayRegistry(lockActivityRefreshTimeoutRef);
    clearTimeoutArrayRegistry(alarmActivityRefreshTimeoutRef);
    setLockActivityStatusByEntity({});
    setLockTimelineByEntity({});
    setAlarmTimelineByEntity({});
    setAlarmActivityStatusByEntity({});
  }, [isHaConnected]);

  const activeActivityKind = activeActivityTarget?.kind;
  const activeActivityEntityId = activeActivityTarget?.entityId;
  const activeActivityEntityName = activeActivityTarget?.entityName ?? activeActivityEntityId ?? t('home.lock');
  const activeActivityWindowHours = activeActivityTarget?.activityWindowHours ?? DEFAULT_ACTIVITY_WINDOW_HOURS;
  const activeActivityMaxEntries = activeActivityTarget?.activityMaxEntries ?? DEFAULT_ACTIVITY_MAX_ENTRIES;
  const activeActivityFallbackActor = activeActivityTarget?.fallbackActor;
  const activeActivityRefreshKey = activeActivityTarget?.refreshKey;

  useEffect(() => {
    if (!isHaConnected || !activeActivityKind || !activeActivityEntityId || activeActivityUsesMockAlarm) {
      return;
    }

    let cancelled = false;
    const fetchSeq = ++activityFetchSeqRef.current;
    if (activeActivityKind === 'lock') {
      setLockActivityStatusByEntity((current) => ({
        ...current,
        [activeActivityEntityId]: current[activeActivityEntityId] === 'available' ? 'available' : 'loading',
      }));
    } else if (activeActivityKind === 'alarm') {
      setAlarmActivityStatusByEntity((current) => ({
        ...current,
        [activeActivityEntityId]: current[activeActivityEntityId] === 'available' ? 'available' : 'loading',
      }));
    }

    const loadTimeline = async () => {
      const endMs = Date.now() + 2 * 60 * 1000;
      const startMs = endMs - activeActivityWindowHours * 60 * 60 * 1000;
      const payloadWithEntityIds = await callHaApi<unknown>(
        {
          type: 'logbook/get_events',
          start_time: new Date(startMs).toISOString(),
          end_time: new Date(endMs).toISOString(),
          entity_ids: [activeActivityEntityId],
        },
        { reportError: false },
      );
      const payload =
        payloadWithEntityIds ??
        (await callHaApi<unknown>(
          {
            type: 'logbook/get_events',
            start_time: new Date(startMs).toISOString(),
            end_time: new Date(endMs).toISOString(),
            entity_id: activeActivityEntityId,
          },
          { reportError: false },
        ));

      if (cancelled || fetchSeq !== activityFetchSeqRef.current) {
        return;
      }

      if (payload === null) {
        if (activeActivityKind === 'lock') {
          setLockTimelineByEntity((current) => ({
            ...current,
            [activeActivityEntityId]: [],
          }));
          setLockActivityStatusByEntity((current) => ({
            ...current,
            [activeActivityEntityId]: 'unavailable',
          }));
        } else if (activeActivityKind === 'alarm') {
          setAlarmTimelineByEntity((current) => ({
            ...current,
            [activeActivityEntityId]: [],
          }));
          setAlarmActivityStatusByEntity((current) => ({
            ...current,
            [activeActivityEntityId]: 'unavailable',
          }));
        }
        return;
      }

      const events = parseHaLogbookEvents(payload);
      const filteredEvents = events.filter((event) => {
        const eventEntityId = normalizeLower(toTrimmedString(event.entity_id));
        return eventEntityId === normalizeLower(activeActivityEntityId);
      });
      const entries = buildTimelineEntries(
        filteredEvents,
        (event) =>
          resolveActivityActor(
            event,
            haUserNamesById,
            activeActivityKind === 'lock' || activeActivityKind === 'alarm'
              ? t('home.system')
              : activeActivityFallbackActor ?? currentUserName ?? t('home.system'),
          ),
        activeActivityKind === 'lock' ? resolveLockActivityVerb : resolveAlarmActivityVerb,
        activeActivityMaxEntries,
        activeActivityKind === 'lock'
          ? (event, timestampMs, actor, verb) =>
              resolveLockLogbookText(actor, verb, toTrimmedString(event.name) ?? activeActivityEntityName, timestampMs)
          : activeActivityKind === 'alarm'
            ? (event, timestampMs, actor, verb) =>
                resolveAlarmLogbookText(actor, verb, toTrimmedString(event.name) ?? activeActivityEntityName, timestampMs)
          : undefined,
        activeActivityKind === 'lock'
          ? (event) => {
              const userActor = resolveActivityActor(event, haUserNamesById) || undefined;
              return {
                kind: resolveLockActivityKind(event),
                userActor,
                source: resolveLockActivitySource(event, userActor),
              };
            }
          : undefined,
      );

      if (cancelled || fetchSeq !== activityFetchSeqRef.current) {
        return;
      }

      if (activeActivityKind === 'lock') {
        setLockTimelineByEntity((current) => {
          return {
            ...current,
            [activeActivityEntityId]: entries,
          };
        });
        setLockActivityStatusByEntity((current) => ({
          ...current,
          [activeActivityEntityId]: entries.length > 0 ? 'available' : 'empty',
        }));
        return;
      }

      setAlarmTimelineByEntity((current) => ({
        ...current,
        [activeActivityEntityId]: entries,
      }));
      setAlarmActivityStatusByEntity((current) => ({
        ...current,
        [activeActivityEntityId]: entries.length > 0 ? 'available' : 'empty',
      }));
    };

    void loadTimeline();
    const intervalId = window.setInterval(() => {
      void loadTimeline();
    }, HA_ACTIVITY_REFRESH_MS);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [
    activeActivityEntityId,
    activeActivityEntityName,
    activeActivityFallbackActor,
    activeActivityKind,
    activeActivityMaxEntries,
    activeActivityRefreshKey,
    activeActivityWindowHours,
    activeActivityUsesMockAlarm,
    activityRefreshNonce,
    callHaApi,
    currentUserName,
    haUserNamesById,
    isHaConnected,
    t,
  ]);

  return { lockTimelineByEntity, lockActivityStatusByEntity, alarmTimelineByEntity, alarmActivityStatusByEntity, scheduleLockActivityRefresh, scheduleAlarmActivityRefresh };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import type { MockEntityStateMap } from '../../../types/ha';
import { normalizeAlarmState, type AlarmServiceName } from '../../../utils/alarmUtils';
import { resolveAlarmPendingState, type AlarmPendingState } from './mainBoardAlarmModel';
import { normalizeLockState, resolveLockPendingTargetState, type LockPendingAction, type LockPendingState } from './mainBoardLockModel';
import { toTrimmedString } from './mainBoardValueUtils';
import { clearTimeoutRegistry, clearTimeoutForEntity, removePendingEntities, setEntityPendingWithExpiry } from './mainBoardPendingState';

export const LOCK_PENDING_TTL_MS = 7000;
export const ALARM_PENDING_TTL_MS = 10000;

/** Owns optimistic lock/alarm state and timers; authorization and commands stay with their callers. */
export function useLockAlarmPendingController({ haStates, isHaConnected }: { haStates: MockEntityStateMap; isHaConnected: boolean }) {
  const [lockPendingByEntity, setLockPendingByEntity] = useState<Record<string, LockPendingState>>({});
  const [alarmPendingByEntity, setAlarmPendingByEntity] = useState<Record<string, AlarmPendingState>>({});
  const lockPendingTimeoutRef = useRef<Record<string, number>>({});
  const alarmPendingTimeoutRef = useRef<Record<string, number>>({});

  const clearLockPending = useCallback((entityId: string) => {
    removePendingEntities(setLockPendingByEntity, [entityId]);
    clearTimeoutForEntity(lockPendingTimeoutRef, entityId);
  }, []);

  const clearAlarmPending = useCallback((entityId: string) => {
    removePendingEntities(setAlarmPendingByEntity, [entityId]);
    clearTimeoutForEntity(alarmPendingTimeoutRef, entityId);
  }, []);

  const setLockPending = useCallback((entityId: string, action: LockPendingAction) => {
    const expiresAt = Date.now() + LOCK_PENDING_TTL_MS;
    const targetState = resolveLockPendingTargetState(action);
    setEntityPendingWithExpiry(
      entityId,
      { action, targetState, expiresAt },
      LOCK_PENDING_TTL_MS,
      lockPendingTimeoutRef,
      setLockPendingByEntity,
    );
  }, []);

  const setAlarmPending = useCallback((entityId: string, service: AlarmServiceName) => {
    const expiresAt = Date.now() + ALARM_PENDING_TTL_MS;
    const pendingState = resolveAlarmPendingState(service);
    setEntityPendingWithExpiry(
      entityId,
      { service, ...pendingState, expiresAt },
      ALARM_PENDING_TTL_MS,
      alarmPendingTimeoutRef,
      setAlarmPendingByEntity,
    );
  }, []);

  useEffect(() => () => {
    clearTimeoutRegistry(lockPendingTimeoutRef);
    clearTimeoutRegistry(alarmPendingTimeoutRef);
  }, []);

  useEffect(() => {
    if (isHaConnected) return;
    clearTimeoutRegistry(lockPendingTimeoutRef);
    clearTimeoutRegistry(alarmPendingTimeoutRef);
    setLockPendingByEntity({});
    setAlarmPendingByEntity({});
  }, [isHaConnected]);

  useEffect(() => {
    if (!isHaConnected || Object.keys(lockPendingByEntity).length === 0) {
      return;
    }

    const resolvedEntityIds = Object.entries(lockPendingByEntity)
      .filter(([entityId, pending]) => {
        const liveEntity = haStates[entityId];
        if (!liveEntity) {
          return false;
        }

        const liveState = normalizeLockState(
          toTrimmedString(liveEntity.state) ??
            toTrimmedString(liveEntity.stateLabel),
        );
        if (pending.targetState === 'locked') {
          return liveState === 'locked';
        }
        if (pending.targetState === 'open') {
          return liveState === 'open' || liveState === 'unlocked';
        }
        return liveState === 'unlocked' || liveState === 'open';
      })
      .map(([entityId]) => entityId);

    if (!resolvedEntityIds.length) {
      return;
    }

    removePendingEntities(setLockPendingByEntity, resolvedEntityIds);
    resolvedEntityIds.forEach((entityId) => clearTimeoutForEntity(lockPendingTimeoutRef, entityId));
  }, [haStates, isHaConnected, lockPendingByEntity]);

  useEffect(() => {
    if (!isHaConnected || Object.keys(alarmPendingByEntity).length === 0) {
      return;
    }

    const resolvedEntityIds = Object.entries(alarmPendingByEntity)
      .filter(([entityId, pending]) => {
        const liveEntity = haStates[entityId];
        if (!liveEntity) {
          return false;
        }

        const liveState = normalizeAlarmState(
          toTrimmedString(liveEntity.state) ??
            toTrimmedString(liveEntity.stateLabel),
        );
        return liveState === pending.targetState;
      })
      .map(([entityId]) => entityId);

    if (!resolvedEntityIds.length) {
      return;
    }

    removePendingEntities(setAlarmPendingByEntity, resolvedEntityIds);
    resolvedEntityIds.forEach((entityId) => clearTimeoutForEntity(alarmPendingTimeoutRef, entityId));
  }, [alarmPendingByEntity, haStates, isHaConnected]);

  return { lockPendingByEntity, alarmPendingByEntity, setLockPending, setAlarmPending, clearLockPending, clearAlarmPending };
}

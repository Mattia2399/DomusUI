import type React from 'react';
import type { Widget } from '../../../types/dashboardModels';
import type { MockEntityState, MockEntityStateMap } from '../../../types/ha';
import type { DashboardRuntimeMode } from '../../../security/dashboardAccess';
import type { useDeviceCommandCoordinator } from '../../../hooks/useDeviceCommandCoordinator';
import type { PanelServices } from '../../devices/panels/panelServicesContext';
import { HOME_ALARM_MOCK_ENTITY_ID } from '../../widgets/alarmMock';
import { isAlarmArmedState, normalizeAlarmState, resolveAlarmNextState, type AlarmServiceName } from '../../../utils/alarmUtils';
import { isLockLockedState, normalizeLockState } from './mainBoardLockModel';
import { toTrimmedString } from './mainBoardValueUtils';
import { LOCK_PENDING_TTL_MS, ALARM_PENDING_TTL_MS, type useLockAlarmPendingController } from './useLockAlarmPendingController';
import type { useLockAlarmActivityController } from './useLockAlarmActivityController';

export type LockAlarmCommandsOptions = {
  activeWidget: Widget | null;
  effectiveRuntimeMode: DashboardRuntimeMode;
  isHaConnected: boolean;
  haStates: MockEntityStateMap;
  haStatesForUi: MockEntityStateMap;
  setHomeAlarmMock: React.Dispatch<React.SetStateAction<MockEntityState>>;
  updateWidget: (id: string, updater: (widget: Widget) => Widget) => void;
  commandCoordinator: Pick<ReturnType<typeof useDeviceCommandCoordinator>, 'run'>;
  callHaService: PanelServices['callService'];
  pending: Pick<ReturnType<typeof useLockAlarmPendingController>, 'setLockPending' | 'setAlarmPending' | 'clearLockPending' | 'clearAlarmPending'>;
  activity: Pick<ReturnType<typeof useLockAlarmActivityController>, 'scheduleLockActivityRefresh' | 'scheduleAlarmActivityRefresh'>;
  addNotification: (type: 'alert', message: string) => unknown;
};

/** Executes through the existing guarded service caller/coordinator; authorization stays with callers. */
export function useLockAlarmCommands({ activeWidget, effectiveRuntimeMode, isHaConnected, haStates, haStatesForUi, setHomeAlarmMock, updateWidget, commandCoordinator, callHaService, pending, activity, addNotification }: LockAlarmCommandsOptions) {
  const { setLockPending, setAlarmPending, clearLockPending, clearAlarmPending } = pending;
  const { scheduleLockActivityRefresh, scheduleAlarmActivityRefresh } = activity;

  const updateHomeAlarmMock = (nextState: string) => {
    setHomeAlarmMock((current) => ({
      ...current,
      state: nextState,
      stateLabel: nextState,
      toggleOn: isAlarmArmedState(nextState),
      rawAttributes: {
        ...(current.rawAttributes ?? {}),
        changed_by: 'Dashboard Demo',
      },
    }));
  };

  const isHomeAlarmMock = (widget: Widget | undefined) =>
    effectiveRuntimeMode === 'demo' &&
    widget?.dataSource === 'mock' &&
    widget?.entityId === HOME_ALARM_MOCK_ENTITY_ID &&
    (!isHaConnected || !haStates[HOME_ALARM_MOCK_ENTITY_ID]);

  const resolveAlarmTargetContext = (widget?: Widget) => {
    const targetWidget = widget?.kind === 'alarm' ? widget : activeWidget?.kind === 'alarm' ? activeWidget : undefined;
    const entityId = targetWidget?.entityId;
    return {
      targetWidget,
      entityId,
    };
  };

  const callAlarmAction = async (service: AlarmServiceName, code?: string, widget?: Widget) => {
    const { targetWidget, entityId } = resolveAlarmTargetContext(widget);
    const actionCode = code?.trim();
    if (isHomeAlarmMock(targetWidget)) {
      updateHomeAlarmMock(resolveAlarmNextState(service));
      return true;
    }
    if (isHaConnected && entityId) {
      const payload: Record<string, unknown> = { entity_id: entityId };
      if (actionCode) {
        payload.code = actionCode;
      }
      const targetState = normalizeAlarmState(resolveAlarmNextState(service));
      return commandCoordinator.run({
        key: `alarm:${entityId}`,
        entityId,
        domain: 'alarm_control_panel',
        service,
        timeoutMs: ALARM_PENDING_TTL_MS,
        onOptimistic: () => setAlarmPending(entityId, service),
        send: () => callHaService('alarm_control_panel', service, payload),
        confirm: (entity) => {
          const liveState = normalizeAlarmState(
            toTrimmedString(entity?.state) ?? toTrimmedString(entity?.stateLabel),
          );
          return liveState === targetState;
        },
        onAwaitingConfirmation: () => scheduleAlarmActivityRefresh(entityId),
        onConfirmed: () => {
          clearAlarmPending(entityId);
        },
        onRollback: (reason) => {
          clearAlarmPending(entityId);
          if (reason !== 'superseded' && reason !== 'cancelled' && reason !== 'connection_lost') {
            addNotification('alert', 'Home Assistant non ha confermato il nuovo stato dell’allarme.');
          }
        },
      });
    }
    if (targetWidget?.kind === 'alarm') {
      const nextState = resolveAlarmNextState(service);
      updateWidget(targetWidget.id, (current) => ({
        ...current,
        status: nextState,
        isOn: isAlarmArmedState(nextState),
      }));
    }
    return true;
  };

  const resolveLockTargetContext = (widget?: Widget) => {
    const targetWidget = widget?.kind === 'lock' ? widget : activeWidget?.kind === 'lock' ? activeWidget : undefined;
    const entityId = targetWidget?.entityId;
    const liveEntity = entityId && isHaConnected ? haStatesForUi[entityId] : undefined;
    const rawAttributes = liveEntity?.rawAttributes;
    const stateValue = normalizeLockState(
      toTrimmedString(liveEntity?.state) ??
        toTrimmedString(liveEntity?.stateLabel) ??
        targetWidget?.status,
    );
    return {
      targetWidget,
      entityId,
      liveEntity,
      rawAttributes,
      stateValue,
    };
  };

  const callLockAction = async (service: 'lock' | 'unlock' | 'open', code?: string, widget?: Widget) => {
    const { targetWidget, entityId } = resolveLockTargetContext(widget);
    const actionCode = code?.trim();
    const nextState = service === 'lock' ? 'locked' : service === 'open' ? 'open' : 'unlocked';

    if (isHaConnected && entityId) {
      const payload: Record<string, unknown> = { entity_id: entityId };
      if (actionCode) {
        payload.code = actionCode;
      }
      return commandCoordinator.run({
        key: `lock:${entityId}`,
        entityId,
        domain: 'lock',
        service,
        timeoutMs: LOCK_PENDING_TTL_MS,
        onOptimistic: () => {
          setLockPending(entityId, service);
          if (targetWidget) {
            updateWidget(targetWidget.id, (current) => ({
              ...current,
              status: nextState,
              isOn: isLockLockedState(nextState),
            }));
          }
        },
        send: () => callHaService('lock', service, payload),
        confirm: (entity) => {
          const liveState = normalizeLockState(
            toTrimmedString(entity?.state) ?? toTrimmedString(entity?.stateLabel),
          );
          if (service === 'lock') return liveState === 'locked';
          if (service === 'open') return liveState === 'open' || liveState === 'unlocked';
          return liveState === 'unlocked' || liveState === 'open';
        },
        onAwaitingConfirmation: () => scheduleLockActivityRefresh(entityId),
        onConfirmed: () => {
          clearLockPending(entityId);
        },
        onRollback: (reason, entity) => {
          clearLockPending(entityId);
          const confirmedState = normalizeLockState(
            toTrimmedString(entity?.state) ?? toTrimmedString(entity?.stateLabel),
          );
          if (targetWidget && confirmedState !== 'unknown') {
            updateWidget(targetWidget.id, (current) => ({
              ...current,
              status: confirmedState,
              isOn: isLockLockedState(confirmedState),
            }));
          }
          if (reason !== 'superseded' && reason !== 'cancelled' && reason !== 'connection_lost') {
            addNotification('alert', 'Home Assistant non ha confermato il comando della serratura.');
          }
        },
      });
    }

    if (!targetWidget) {
      return;
    }

    updateWidget(targetWidget.id, (current) => ({
      ...current,
      status: nextState,
      isOn: isLockLockedState(nextState),
    }));
    return true;
  };

  const lockDoor = (code?: string, widget?: Widget) => {
    void callLockAction('lock', code, widget);
  };

  const unlockDoor = (code?: string, widget?: Widget) => {
    void callLockAction('unlock', code, widget);
  };

  const openDoor = (code?: string, widget?: Widget) => {
    void callLockAction('open', code, widget);
  };

  return { callAlarmAction, resolveLockTargetContext, lockDoor, unlockDoor, openDoor };
}

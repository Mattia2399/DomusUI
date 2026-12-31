import { useState } from 'react';
import type React from 'react';
import type { Widget } from '../../../types/dashboardModels';
import type { MockEntityState, MockEntityStateMap } from '../../../types/ha';
import type { DashboardRuntimeMode } from '../../../security/dashboardAccess';
import type { useDashboardState } from '../../../hooks/useDashboardState';
import type { useDeviceCommandCoordinator, DeviceCommandRollbackReason } from '../../../hooks/useDeviceCommandCoordinator';
import type { useI18n } from '../../../i18n/I18nProvider';
import { createLivingRoomClimateMock, CLIMATE_LIVING_ROOM_MOCK_ENTITY_ID, resolveMockClimateAction } from './mainBoardClimateMock';
import { resolveClimateCapabilities } from './mainBoardClimateModel';
import { normalizeLower, toFiniteNumber, toTrimmedString } from './mainBoardValueUtils';
import { CLIMATE_PENDING_TTL_MS } from './useClimateCoverPendingController';
import type { useClimateCoverPendingController } from './useClimateCoverPendingController';
import type { useClimateCoverCommandTransport } from './useClimateCoverCommandTransport';

/** Owns the existing Demo state at the same initialization point. */
export function useClimateControllerState() {
  const [livingRoomClimateMock, setLivingRoomClimateMock] = useState<MockEntityState>(createLivingRoomClimateMock);
  return { livingRoomClimateMock, setLivingRoomClimateMock };
}

type ClimateCommandsOptions = {
  activeWidget: Widget | undefined;
  effectiveRuntimeMode: DashboardRuntimeMode;
  isHaConnected: boolean;
  haStates: MockEntityStateMap;
  haStatesForUi: MockEntityStateMap;
  setLivingRoomClimateMock: React.Dispatch<React.SetStateAction<MockEntityState>>;
  updateWidget: (id: string, updater: (widget: Widget) => Widget) => void;
  commandCoordinator: Pick<ReturnType<typeof useDeviceCommandCoordinator>, 'run'>;
  callHaService: (domain: string, service: string, payload: Record<string, unknown>) => Promise<boolean>;
  upsertClimatePending: ReturnType<typeof useClimateCoverPendingController>['upsertClimatePending'];
  queueClimateCommandDispatch: ReturnType<typeof useClimateCoverCommandTransport>['queueClimateCommandDispatch'];
  reportUnconfirmedCommand: (reason: DeviceCommandRollbackReason, message: string) => void;
  t: ReturnType<typeof useI18n>['t'];
  actions: Pick<ReturnType<typeof useDashboardState>['actions'], 'setClimateMode' | 'nudgeClimateCurrent' | 'setClimateFanMode' | 'setClimateTargetHumidity' | 'setClimatePresetMode' | 'setClimateSwingMode' | 'setClimateSwingHorizontalMode' | 'toggleClimatePower' | 'setClimateTarget' | 'setClimateTargetRange' | 'increaseClimateTarget' | 'decreaseClimateTarget' | 'autoAdjustClimate'>;
  state: { climate: { currentTemp: number } };
};

/** Keeps the current command bodies, queue, pending and permission-guarded service caller. */
export function useClimateCommands({ activeWidget, effectiveRuntimeMode, isHaConnected, haStates, haStatesForUi, setLivingRoomClimateMock, updateWidget, commandCoordinator, callHaService, upsertClimatePending, queueClimateCommandDispatch, reportUnconfirmedCommand, t, actions, state }: ClimateCommandsOptions) {
  const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

  const resolvePreferredHvacMode = (entity?: { hvacModes?: string[]; hvacMode?: string; state?: string }) => {
    const modes = entity?.hvacModes ?? [];
    const preferredOrder = ['cool', 'auto', 'heat', 'heat_cool', 'fan_only', 'dry'];
    const preferred = preferredOrder.find((mode) => modes.includes(mode));
    if (preferred) {
      return preferred;
    }
    if (entity?.hvacMode && entity.hvacMode !== 'off') {
      return entity.hvacMode;
    }
    if (entity?.state && entity.state !== 'off') {
      return entity.state;
    }
    return modes[0] ?? 'cool';
  };

  const updateLivingRoomClimateMock = (
    patch: Partial<MockEntityState>,
    rawPatch: Record<string, unknown> = {},
  ) => {
    setLivingRoomClimateMock((current) => ({
      ...current,
      ...patch,
      rawAttributes: {
        ...(current.rawAttributes ?? {}),
        ...rawPatch,
      },
    }));
  };

  const isLivingRoomClimateMock = (widget: Widget | undefined) =>
    effectiveRuntimeMode === 'demo' &&
    widget?.dataSource === 'mock' &&
    widget?.entityId === CLIMATE_LIVING_ROOM_MOCK_ENTITY_ID &&
    !haStates[CLIMATE_LIVING_ROOM_MOCK_ENTITY_ID];

  const resolveClimateTargetContext = (widget?: Widget) => {
    const targetWidget = widget?.kind === 'climate' ? widget : activeWidget?.kind === 'climate' ? activeWidget : undefined;
    const entityId = targetWidget?.entityId;
    const liveEntity = entityId ? haStatesForUi[entityId] : undefined;
    const rawAttributes = liveEntity?.rawAttributes;
    const minTemp =
      toFiniteNumber(liveEntity?.minTemp) ??
      toFiniteNumber(rawAttributes?.min_temp);
    const maxTemp =
      toFiniteNumber(liveEntity?.maxTemp) ??
      toFiniteNumber(rawAttributes?.max_temp);
    const step =
      toFiniteNumber(liveEntity?.targetTempStep) ??
      toFiniteNumber(rawAttributes?.target_temp_step) ??
      0.5;
    const hvacMode =
      toTrimmedString(liveEntity?.hvacMode) ??
      toTrimmedString(rawAttributes?.hvac_mode) ??
      toTrimmedString(liveEntity?.state) ??
      '';
    const isOn = hvacMode ? hvacMode.toLowerCase() !== 'off' : false;
    const targetTemp =
      toFiniteNumber(liveEntity?.targetValue) ??
      toFiniteNumber(rawAttributes?.temperature);
    const currentTemp =
      toFiniteNumber(liveEntity?.currentValue) ??
      toFiniteNumber(rawAttributes?.current_temperature);
    return {
      targetWidget,
      entityId,
      liveEntity,
      minTemp,
      maxTemp,
      step,
      hvacMode,
      isOn,
      targetTemp,
      currentTemp,
    };
  };

  const setClimateMode = (nextMode: string, widget?: Widget) => {
    const { targetWidget, entityId, liveEntity } = resolveClimateTargetContext(widget);
    const normalizedMode = nextMode.trim().toLowerCase();
    if (!normalizedMode) {
      return;
    }

    if (isHaConnected && entityId && !isLivingRoomClimateMock(targetWidget)) {
      void commandCoordinator.run({
        key: `climate-mode:${entityId}`,
        entityId,
        domain: 'climate',
        service: 'set_hvac_mode',
        timeoutMs: CLIMATE_PENDING_TTL_MS,
        send: () => callHaService('climate', 'set_hvac_mode', {
          entity_id: entityId,
          hvac_mode: normalizedMode,
        }),
        confirm: (entity) => normalizeLower(
          toTrimmedString(entity?.hvacMode) ??
            toTrimmedString(entity?.rawAttributes?.hvac_mode) ??
            toTrimmedString(entity?.state),
        ) === normalizedMode,
        onRollback: (reason) => reportUnconfirmedCommand(
          reason,
          t('home.command.climateUnconfirmed'),
        ),
      });
      return;
    }

    if (isLivingRoomClimateMock(targetWidget)) {
      const hvacAction = resolveMockClimateAction(normalizedMode);
      const usesRange = normalizedMode === 'heat_cool' || normalizedMode === 'auto';
      updateLivingRoomClimateMock(
        {
          state: normalizedMode,
          stateLabel: hvacAction,
          toggleOn: normalizedMode !== 'off',
          hvacMode: normalizedMode,
          hvacAction,
          targetTempLow: usesRange ? liveEntity?.targetTempLow ?? 20 : undefined,
          targetTempHigh: usesRange ? liveEntity?.targetTempHigh ?? 24 : undefined,
        },
        {
          hvac_mode: normalizedMode,
          hvac_action: hvacAction,
          target_temp_low: usesRange ? liveEntity?.targetTempLow ?? 20 : undefined,
          target_temp_high: usesRange ? liveEntity?.targetTempHigh ?? 24 : undefined,
        },
      );
      return;
    }

    if (targetWidget?.kind === 'climate' && targetWidget.id !== 'climate.air_conditioner') {
      updateWidget(targetWidget.id, (current) => ({
        ...current,
        isOn: normalizedMode !== 'off',
        status: normalizedMode,
      }));
      return;
    }

    if (!liveEntity) {
      actions.setClimateMode(normalizedMode);
      return;
    }
    actions.nudgeClimateCurrent();
  };

  const setClimateFanMode = (nextFanMode: string, widget?: Widget) => {
    const { targetWidget, entityId } = resolveClimateTargetContext(widget);
    const normalizedFan = nextFanMode.trim().toLowerCase();
    if (!normalizedFan) {
      return;
    }
    if (isHaConnected && entityId && !isLivingRoomClimateMock(targetWidget)) {
      upsertClimatePending(entityId, { fanMode: normalizedFan });
      queueClimateCommandDispatch(entityId, { fanMode: normalizedFan });
      return;
    }
    if (isLivingRoomClimateMock(targetWidget)) {
      updateLivingRoomClimateMock({ fanMode: normalizedFan }, { fan_mode: normalizedFan });
      return;
    }
    if (targetWidget?.kind === 'climate' && targetWidget.id !== 'climate.air_conditioner') {
      updateWidget(targetWidget.id, (current) => ({
        ...current,
        status: normalizedFan,
      }));
      return;
    }
    actions.setClimateFanMode(normalizedFan);
  };

  const setClimateTargetHumidity = (nextValue: number, widget?: Widget) => {
    const { targetWidget, entityId, liveEntity } = resolveClimateTargetContext(widget);
    const capabilities = resolveClimateCapabilities(liveEntity);
    const safeStep = capabilities.targetHumidityStep > 0 ? capabilities.targetHumidityStep : 1;
    const safeMin = capabilities.minHumidity;
    const safeMax = capabilities.maxHumidity;
    const safeHumidity = clamp(Math.round(nextValue / safeStep) * safeStep, safeMin, safeMax);

    if (isHaConnected && entityId && !isLivingRoomClimateMock(targetWidget)) {
      upsertClimatePending(entityId, { targetHumidity: safeHumidity });
      queueClimateCommandDispatch(entityId, { targetHumidity: safeHumidity });
      return;
    }
    if (isLivingRoomClimateMock(targetWidget)) {
      updateLivingRoomClimateMock(
        { targetHumidity: safeHumidity },
        { humidity: safeHumidity },
      );
      return;
    }
    if (targetWidget?.kind === 'climate' && targetWidget.id !== 'climate.air_conditioner') {
      updateWidget(targetWidget.id, (current) => ({
        ...current,
        status: `${safeHumidity}% humidity`,
      }));
      return;
    }
    actions.setClimateTargetHumidity(safeHumidity);
  };

  const setClimatePresetMode = (nextPresetMode: string, widget?: Widget) => {
    const { targetWidget, entityId } = resolveClimateTargetContext(widget);
    const normalizedPreset = nextPresetMode.trim().toLowerCase();
    if (!normalizedPreset) {
      return;
    }
    if (isHaConnected && entityId && !isLivingRoomClimateMock(targetWidget)) {
      upsertClimatePending(entityId, { presetMode: normalizedPreset });
      queueClimateCommandDispatch(entityId, { presetMode: normalizedPreset });
      return;
    }
    if (isLivingRoomClimateMock(targetWidget)) {
      updateLivingRoomClimateMock({ presetMode: normalizedPreset }, { preset_mode: normalizedPreset });
      return;
    }
    if (targetWidget?.kind === 'climate' && targetWidget.id !== 'climate.air_conditioner') {
      updateWidget(targetWidget.id, (current) => ({
        ...current,
        status: normalizedPreset,
      }));
      return;
    }
    actions.setClimatePresetMode(normalizedPreset);
  };

  const setClimateSwingMode = (nextSwingMode: string, widget?: Widget) => {
    const { targetWidget, entityId } = resolveClimateTargetContext(widget);
    const normalizedSwing = nextSwingMode.trim().toLowerCase();
    if (!normalizedSwing) {
      return;
    }
    if (isHaConnected && entityId && !isLivingRoomClimateMock(targetWidget)) {
      upsertClimatePending(entityId, { swingMode: normalizedSwing });
      queueClimateCommandDispatch(entityId, { swingMode: normalizedSwing });
      return;
    }
    if (isLivingRoomClimateMock(targetWidget)) {
      updateLivingRoomClimateMock({ swingMode: normalizedSwing }, { swing_mode: normalizedSwing });
      return;
    }
    if (targetWidget?.kind === 'climate' && targetWidget.id !== 'climate.air_conditioner') {
      updateWidget(targetWidget.id, (current) => ({
        ...current,
        status: normalizedSwing,
      }));
      return;
    }
    actions.setClimateSwingMode(normalizedSwing);
  };

  const setClimateSwingHorizontalMode = (nextSwingHorizontalMode: string, widget?: Widget) => {
    const { targetWidget, entityId } = resolveClimateTargetContext(widget);
    const normalizedSwingHorizontal = nextSwingHorizontalMode.trim().toLowerCase();
    if (!normalizedSwingHorizontal) {
      return;
    }
    if (isHaConnected && entityId && !isLivingRoomClimateMock(targetWidget)) {
      upsertClimatePending(entityId, { swingHorizontalMode: normalizedSwingHorizontal });
      queueClimateCommandDispatch(entityId, { swingHorizontalMode: normalizedSwingHorizontal });
      return;
    }
    if (isLivingRoomClimateMock(targetWidget)) {
      updateLivingRoomClimateMock(
        { swingHorizontalMode: normalizedSwingHorizontal },
        { swing_horizontal_mode: normalizedSwingHorizontal },
      );
      return;
    }
    if (targetWidget?.kind === 'climate' && targetWidget.id !== 'climate.air_conditioner') {
      updateWidget(targetWidget.id, (current) => ({
        ...current,
        status: normalizedSwingHorizontal,
      }));
      return;
    }
    actions.setClimateSwingHorizontalMode(normalizedSwingHorizontal);
  };

  const toggleClimatePower = (widget?: Widget) => {
    const { targetWidget, entityId, liveEntity, isOn } = resolveClimateTargetContext(widget);
    if (isHaConnected && entityId && !isLivingRoomClimateMock(targetWidget)) {
      const capabilities = resolveClimateCapabilities(liveEntity);
      let service: 'turn_off' | 'turn_on' | 'set_hvac_mode';
      let payload: Record<string, unknown> = { entity_id: entityId };
      let expectedMode: string | undefined;
      if (isOn && capabilities.supportsTurnOff) {
        service = 'turn_off';
        expectedMode = 'off';
      } else if (!isOn && capabilities.supportsTurnOn) {
        service = 'turn_on';
      } else {
        expectedMode = isOn ? 'off' : resolvePreferredHvacMode(liveEntity);
        service = 'set_hvac_mode';
        payload = { ...payload, hvac_mode: expectedMode };
      }
      void commandCoordinator.run({
        key: `climate-power:${entityId}`,
        entityId,
        domain: 'climate',
        service,
        timeoutMs: CLIMATE_PENDING_TTL_MS,
        send: () => callHaService('climate', service, payload),
        confirm: (entity) => {
          const mode = normalizeLower(
            toTrimmedString(entity?.hvacMode) ??
              toTrimmedString(entity?.rawAttributes?.hvac_mode) ??
              toTrimmedString(entity?.state),
          );
          return expectedMode ? mode === expectedMode : mode.length > 0 && mode !== 'off';
        },
        onRollback: (reason) => reportUnconfirmedCommand(
          reason,
          'Il climatizzatore non ha confermato il nuovo stato.',
        ),
      });
      return;
    }
    if (isLivingRoomClimateMock(targetWidget)) {
      const nextMode = isOn ? 'off' : resolvePreferredHvacMode(liveEntity);
      const hvacAction = resolveMockClimateAction(nextMode);
      updateLivingRoomClimateMock(
        {
          state: nextMode,
          stateLabel: hvacAction,
          toggleOn: nextMode !== 'off',
          hvacMode: nextMode,
          hvacAction,
        },
        { hvac_mode: nextMode, hvac_action: hvacAction },
      );
      return;
    }
    if (targetWidget?.kind === 'climate' && targetWidget.id !== 'climate.air_conditioner') {
      updateWidget(targetWidget.id, (current) => ({
        ...current,
        isOn: !current.isOn,
        status: current.isOn ? 'off' : 'auto',
      }));
      return;
    }
    actions.toggleClimatePower();
  };

  const setClimateTargetTemp = (nextValue: number, widget?: Widget) => {
    const { targetWidget, entityId, minTemp, maxTemp, step } = resolveClimateTargetContext(widget);
    const safeStep = step > 0 ? step : 0.5;
    const safeMin = minTemp ?? Number.NEGATIVE_INFINITY;
    const safeMax = maxTemp ?? Number.POSITIVE_INFINITY;
    const safeTarget = clamp(Math.round(nextValue / safeStep) * safeStep, safeMin, safeMax);

    if (isHaConnected && entityId && !isLivingRoomClimateMock(targetWidget)) {
      upsertClimatePending(entityId, {
        targetTemp: safeTarget,
        targetTempLow: undefined,
        targetTempHigh: undefined,
      });
      queueClimateCommandDispatch(entityId, {
        targetTemp: safeTarget,
        targetTempLow: undefined,
        targetTempHigh: undefined,
      });
      return;
    }
    if (isLivingRoomClimateMock(targetWidget)) {
      updateLivingRoomClimateMock(
        {
          targetValue: safeTarget,
          targetTempLow: undefined,
          targetTempHigh: undefined,
        },
        {
          temperature: safeTarget,
          target_temp_low: undefined,
          target_temp_high: undefined,
        },
      );
      return;
    }
    if (targetWidget?.kind === 'climate' && targetWidget.id !== 'climate.air_conditioner') {
      updateWidget(targetWidget.id, (current) => ({
        ...current,
        value: safeTarget,
      }));
      return;
    }
    actions.setClimateTarget(safeTarget);
  };

  const setClimateTargetRange = (nextLow: number, nextHigh: number, widget?: Widget) => {
    const { targetWidget, entityId, minTemp, maxTemp, step } = resolveClimateTargetContext(widget);
    const safeStep = step > 0 ? step : 0.5;
    const safeMin = minTemp ?? Number.NEGATIVE_INFINITY;
    const safeMax = maxTemp ?? Number.POSITIVE_INFINITY;
    const safeLow = clamp(Math.round(nextLow / safeStep) * safeStep, safeMin, safeMax);
    const safeHigh = clamp(Math.round(nextHigh / safeStep) * safeStep, safeMin, safeMax);
    const low = Math.min(safeLow, safeHigh);
    const high = Math.max(safeLow, safeHigh);

    if (isHaConnected && entityId && !isLivingRoomClimateMock(targetWidget)) {
      upsertClimatePending(entityId, {
        targetTemp: Math.round(((low + high) / 2) * 10) / 10,
        targetTempLow: low,
        targetTempHigh: high,
      });
      queueClimateCommandDispatch(entityId, {
        targetTemp: Math.round(((low + high) / 2) * 10) / 10,
        targetTempLow: low,
        targetTempHigh: high,
      });
      return;
    }
    if (isLivingRoomClimateMock(targetWidget)) {
      const midpoint = Math.round(((low + high) / 2) * 10) / 10;
      updateLivingRoomClimateMock(
        {
          targetValue: midpoint,
          targetTempLow: low,
          targetTempHigh: high,
        },
        {
          temperature: midpoint,
          target_temp_low: low,
          target_temp_high: high,
        },
      );
      return;
    }
    if (targetWidget?.kind === 'climate' && targetWidget.id !== 'climate.air_conditioner') {
      updateWidget(targetWidget.id, (current) => ({
        ...current,
        value: Math.round(((low + high) / 2) * 10) / 10,
      }));
      return;
    }
    actions.setClimateTargetRange(low, high);
  };

  const increaseClimateTarget = () => {
    if (!isHaConnected && activeWidget?.kind !== 'climate') {
      actions.increaseClimateTarget();
      return;
    }
    const { currentTemp, targetTemp } = resolveClimateTargetContext();
    const currentTarget = Number.isFinite(targetTemp) ? targetTemp : currentTemp;
    setClimateTargetTemp(currentTarget + 0.5);
  };

  const decreaseClimateTarget = () => {
    if (!isHaConnected && activeWidget?.kind !== 'climate') {
      actions.decreaseClimateTarget();
      return;
    }
    const { currentTemp, targetTemp } = resolveClimateTargetContext();
    const currentTarget = Number.isFinite(targetTemp) ? targetTemp : currentTemp;
    setClimateTargetTemp(currentTarget - 0.5);
  };

  const autoAdjustClimate = () => {
    if (!isHaConnected && activeWidget?.kind !== 'climate') {
      actions.autoAdjustClimate();
      return;
    }
    const { currentTemp } = resolveClimateTargetContext();
    const currentValue = Number.isFinite(currentTemp) ? currentTemp : state.climate.currentTemp;
    setClimateTargetTemp(currentValue);
  };

  return { setClimateMode, setClimateFanMode, setClimateTargetHumidity, setClimatePresetMode, setClimateSwingMode, setClimateSwingHorizontalMode, toggleClimatePower, setClimateTargetTemp, setClimateTargetRange, increaseClimateTarget, decreaseClimateTarget, autoAdjustClimate };
}

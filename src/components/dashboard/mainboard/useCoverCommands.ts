import { useState } from 'react';
import type React from 'react';
import type { Widget } from '../../../types/dashboardModels';
import type { MockEntityStateMap } from '../../../types/ha';
import { createCoverStateMocks } from '../../widgets/coverMock';
import { clampPercent, normalizeCoverState, resolveCoverPosition, resolveCoverPositionAttribute, resolveCoverSupportedFeatures, resolveCoverTiltAttribute, resolveCoverTiltPosition } from '../../../utils/coverUtils';
import { almostEqual, toFiniteNumber, toTrimmedString } from './mainBoardValueUtils';
import type { CoverCommandRequest } from './useClimateCoverCommandTransport';

/** Owns the existing Demo state; pending and deadlines remain in their shared controller. */
export function useCoverControllerState() {
  const [coverStateMocks, setCoverStateMocks] = useState<MockEntityStateMap>(createCoverStateMocks);
  return { coverStateMocks, setCoverStateMocks };
}

type CoverCommandsOptions = {
  activeWidget: Widget | undefined;
  isHaConnected: boolean;
  haStates: MockEntityStateMap;
  haStatesForUi: MockEntityStateMap;
  setCoverStateMocks: React.Dispatch<React.SetStateAction<MockEntityStateMap>>;
  updateWidget: (id: string, updater: (widget: Widget) => Widget) => void;
  runCoverCommand: (request: CoverCommandRequest) => void;
};

/** Preserves the existing command bodies and their guarded HA transport. */
export function useCoverCommands({ activeWidget, isHaConnected, haStates, haStatesForUi, setCoverStateMocks, updateWidget, runCoverCommand }: CoverCommandsOptions) {
  const resolveCoverTargetContext = (widget?: Widget) => {
    const targetWidget = widget?.kind === 'cover' ? widget : activeWidget?.kind === 'cover' ? activeWidget : undefined;
    const entityId = targetWidget?.entityId;
    const liveEntity = entityId ? haStatesForUi[entityId] : undefined;
    const rawAttributes = liveEntity?.rawAttributes;
    const stateValue = normalizeCoverState(
      toTrimmedString(liveEntity?.state) ??
        toTrimmedString(liveEntity?.stateLabel) ??
        targetWidget?.status,
    );
    const position = resolveCoverPosition(
      stateValue,
      resolveCoverPositionAttribute(rawAttributes) ?? targetWidget?.value,
      typeof targetWidget?.value === 'number' ? targetWidget.value : 70,
    );
    const tiltPosition = resolveCoverTiltPosition(
      resolveCoverTiltAttribute(rawAttributes) ?? targetWidget?.coverTiltPosition,
      typeof targetWidget?.coverTiltPosition === 'number' ? targetWidget.coverTiltPosition : 50,
    );
    const supportedFeatures = resolveCoverSupportedFeatures(liveEntity);
    return {
      targetWidget,
      entityId,
      stateValue,
      position,
      tiltPosition,
      supportedFeatures,
    };
  };

  const canCallCoverService = (entityId: string | undefined): entityId is string =>
    Boolean(isHaConnected && entityId && haStates[entityId]);

  const patchLocalCoverEntity = (
    entityId: string | undefined,
    patch: {
      state?: string;
      position?: number;
      tiltPosition?: number;
    },
  ) => {
    if (!entityId) {
      return;
    }
    setCoverStateMocks((current) => {
      const entity = current[entityId];
      if (!entity) {
        return current;
      }
      const rawAttributes = { ...(entity.rawAttributes ?? {}) };
      const nextState = patch.state ? normalizeCoverState(patch.state) : normalizeCoverState(entity.stateLabel ?? entity.state);
      const currentPosition = resolveCoverPosition(
        nextState,
        resolveCoverPositionAttribute(rawAttributes) ?? entity.numericValue,
        typeof entity.numericValue === 'number' ? entity.numericValue : 70,
      );
      const nextPosition = Number.isFinite(patch.position) ? clampPercent(patch.position ?? currentPosition) : currentPosition;
      const currentTiltPosition = resolveCoverTiltPosition(resolveCoverTiltAttribute(rawAttributes), 50);
      const nextTiltPosition = Number.isFinite(patch.tiltPosition)
        ? clampPercent(patch.tiltPosition ?? currentTiltPosition)
        : currentTiltPosition;

      rawAttributes.current_position = nextPosition;
      rawAttributes.current_cover_position = nextPosition;
      rawAttributes.position = nextPosition;
      rawAttributes.current_tilt_position = nextTiltPosition;
      rawAttributes.current_cover_tilt_position = nextTiltPosition;
      rawAttributes.tilt_position = nextTiltPosition;

      return {
        ...current,
        [entityId]: {
          ...entity,
          state: nextState,
          stateLabel: nextState,
          numericValue: nextPosition,
          toggleOn: nextState !== 'closed' && nextState !== 'unavailable' && nextState !== 'unknown' && nextPosition > 0,
          rawAttributes,
        },
      };
    });
  };

  const openCover = (widget?: Widget) => {
    const { targetWidget, entityId } = resolveCoverTargetContext(widget);
    if (canCallCoverService(entityId)) {
      runCoverCommand({
        entityId,
        key: 'cover-motion',
        service: 'open_cover',
        pending: { state: 'opening', position: 100 },
        fields: ['state', 'position'],
        confirm: (entity) => {
          const state = normalizeCoverState(toTrimmedString(entity?.state) ?? toTrimmedString(entity?.stateLabel));
          const position = toFiniteNumber(resolveCoverPositionAttribute(entity?.rawAttributes));
          return state === 'open' || almostEqual(position, 100, 1);
        },
      });
      return;
    }
    if (!targetWidget) {
      return;
    }
    updateWidget(targetWidget.id, (current) => ({
      ...current,
      status: 'open',
      value: 100,
      isOn: true,
    }));
    patchLocalCoverEntity(entityId, { state: 'open', position: 100 });
  };

  const closeCover = (widget?: Widget) => {
    const { targetWidget, entityId } = resolveCoverTargetContext(widget);
    if (canCallCoverService(entityId)) {
      runCoverCommand({
        entityId,
        key: 'cover-motion',
        service: 'close_cover',
        pending: { state: 'closing', position: 0 },
        fields: ['state', 'position'],
        confirm: (entity) => {
          const state = normalizeCoverState(toTrimmedString(entity?.state) ?? toTrimmedString(entity?.stateLabel));
          const position = toFiniteNumber(resolveCoverPositionAttribute(entity?.rawAttributes));
          return state === 'closed' || almostEqual(position, 0, 1);
        },
      });
      return;
    }
    if (!targetWidget) {
      return;
    }
    updateWidget(targetWidget.id, (current) => ({
      ...current,
      status: 'closed',
      value: 0,
      isOn: false,
    }));
    patchLocalCoverEntity(entityId, { state: 'closed', position: 0 });
  };

  const stopCover = (widget?: Widget) => {
    const { targetWidget, entityId, position } = resolveCoverTargetContext(widget);
    if (canCallCoverService(entityId)) {
      const previousUpdated = toTrimmedString(haStates[entityId]?.rawAttributes?.__last_updated);
      runCoverCommand({
        entityId,
        key: 'cover-motion',
        service: 'stop_cover',
        pending: { state: 'stopped', position },
        fields: ['state', 'position'],
        confirm: (entity) => {
          const state = normalizeCoverState(toTrimmedString(entity?.state) ?? toTrimmedString(entity?.stateLabel));
          const updated = toTrimmedString(entity?.rawAttributes?.__last_updated);
          return (
            state !== 'opening' &&
            state !== 'closing' &&
            (!previousUpdated || !updated || updated !== previousUpdated)
          );
        },
      });
      return;
    }
    if (!targetWidget) {
      return;
    }
    updateWidget(targetWidget.id, (current) => ({
      ...current,
      status: 'stopped',
      value: position,
      isOn: position > 0,
    }));
    patchLocalCoverEntity(entityId, { state: 'stopped', position });
  };

  const setCoverPosition = (position: number, widget?: Widget) => {
    const { targetWidget, entityId, position: currentPosition } = resolveCoverTargetContext(widget);
    const safePosition = clampPercent(position);
    if (canCallCoverService(entityId)) {
      const pendingState =
        safePosition > currentPosition
          ? 'opening'
          : safePosition < currentPosition
            ? 'closing'
            : 'stopped';
      runCoverCommand({
        entityId,
        key: 'cover-motion',
        service: 'set_cover_position',
        payload: { position: safePosition },
        pending: { state: pendingState, position: safePosition },
        fields: ['state', 'position'],
        confirm: (entity) => almostEqual(
          toFiniteNumber(resolveCoverPositionAttribute(entity?.rawAttributes)),
          safePosition,
          1,
        ),
      });
      return;
    }
    if (!targetWidget) {
      return;
    }
    updateWidget(targetWidget.id, (current) => ({
      ...current,
      status: safePosition <= 0 ? 'closed' : 'open',
      value: safePosition,
      isOn: safePosition > 0,
    }));
    patchLocalCoverEntity(entityId, {
      state: safePosition <= 0 ? 'closed' : 'open',
      position: safePosition,
    });
  };

  const openCoverTilt = (widget?: Widget) => {
    const { targetWidget, entityId } = resolveCoverTargetContext(widget);
    if (canCallCoverService(entityId)) {
      runCoverCommand({
        entityId,
        key: 'cover-tilt',
        service: 'open_cover_tilt',
        pending: { tiltPosition: 100 },
        fields: ['tiltPosition'],
        confirm: (entity) => almostEqual(toFiniteNumber(resolveCoverTiltAttribute(entity?.rawAttributes)), 100, 1),
      });
      return;
    }
    if (!targetWidget) {
      return;
    }
    updateWidget(targetWidget.id, (current) => ({
      ...current,
      coverTiltPosition: 100,
    }));
    patchLocalCoverEntity(entityId, { tiltPosition: 100 });
  };

  const closeCoverTilt = (widget?: Widget) => {
    const { targetWidget, entityId } = resolveCoverTargetContext(widget);
    if (canCallCoverService(entityId)) {
      runCoverCommand({
        entityId,
        key: 'cover-tilt',
        service: 'close_cover_tilt',
        pending: { tiltPosition: 0 },
        fields: ['tiltPosition'],
        confirm: (entity) => almostEqual(toFiniteNumber(resolveCoverTiltAttribute(entity?.rawAttributes)), 0, 1),
      });
      return;
    }
    if (!targetWidget) {
      return;
    }
    updateWidget(targetWidget.id, (current) => ({
      ...current,
      coverTiltPosition: 0,
    }));
    patchLocalCoverEntity(entityId, { tiltPosition: 0 });
  };

  const stopCoverTilt = (widget?: Widget) => {
    const { targetWidget, entityId, tiltPosition } = resolveCoverTargetContext(widget);
    if (canCallCoverService(entityId)) {
      const previousUpdated = toTrimmedString(haStates[entityId]?.rawAttributes?.__last_updated);
      runCoverCommand({
        entityId,
        key: 'cover-tilt',
        service: 'stop_cover_tilt',
        pending: { tiltPosition },
        fields: ['tiltPosition'],
        confirm: (entity) => {
          const updated = toTrimmedString(entity?.rawAttributes?.__last_updated);
          return Boolean(updated && updated !== previousUpdated);
        },
      });
      return;
    }
    if (!targetWidget) {
      return;
    }
    updateWidget(targetWidget.id, (current) => ({
      ...current,
      coverTiltPosition: tiltPosition,
    }));
    patchLocalCoverEntity(entityId, { tiltPosition });
  };

  const setCoverTiltPosition = (position: number, widget?: Widget) => {
    const { targetWidget, entityId } = resolveCoverTargetContext(widget);
    const safePosition = clampPercent(position);
    if (canCallCoverService(entityId)) {
      runCoverCommand({
        entityId,
        key: 'cover-tilt',
        service: 'set_cover_tilt_position',
        payload: { tilt_position: safePosition },
        pending: { tiltPosition: safePosition },
        fields: ['tiltPosition'],
        confirm: (entity) => almostEqual(
          toFiniteNumber(resolveCoverTiltAttribute(entity?.rawAttributes)),
          safePosition,
          1,
        ),
      });
      return;
    }
    if (!targetWidget) {
      return;
    }
    updateWidget(targetWidget.id, (current) => ({
      ...current,
      coverTiltPosition: safePosition,
    }));
    patchLocalCoverEntity(entityId, { tiltPosition: safePosition });
  };

  return { openCover, closeCover, stopCover, setCoverPosition, openCoverTilt, closeCoverTilt, stopCoverTilt, setCoverTiltPosition };
}

import { useRef, useState } from 'react';
import type React from 'react';
import type { Widget } from '../../../types/dashboardModels';
import type { MockEntityState, MockEntityStateMap } from '../../../types/ha';
import type { DashboardRuntimeMode } from '../../../security/dashboardAccess';
import type { useDeviceCommandCoordinator, DeviceCommandRollbackReason } from '../../../hooks/useDeviceCommandCoordinator';
import type { CameraPtzDirection, CameraRelatedEntityActionRequest } from '../../settings/deviceContextTypes';
import { createCameraStateMocks, CAMERA_MAX_COMPAT_MOCK_ENTITY_ID } from '../../widgets/cameraMock';
import { CAMERA_PTZ_DIRECTION_VECTORS, CAMERA_PTZ_SERVICE_CANDIDATES, hasAnyCameraPtzButton, resolveCameraPtzButtonPressSequence, resolveCameraPtzButtons, resolveCameraSupportsPtz, type CameraPtzServiceTarget, type HaServiceRegistry } from './mainBoardCameraModel';
import { almostEqual, normalizeLower, toBoolean, toFiniteNumber, toTrimmedString } from './mainBoardValueUtils';
import { MEDIA_COMMAND_TTL_MS } from './mainBoardMediaModel';

/** Owns the existing local camera controls, with the original Demo factory. */
export function useCameraControllerState() {
  const [cameraStateMocks, setCameraStateMocks] = useState<MockEntityStateMap>(createCameraStateMocks);
  return { cameraStateMocks, setCameraStateMocks };
}

type CoordinatedRequest = {
  key: string;
  entityId: string;
  domain: string;
  service: string;
  payload?: Record<string, unknown>;
  timeoutMs: number;
  confirmation?: 'entity_state' | 'service_response';
  confirm?: (entity: MockEntityState | undefined) => boolean;
  errorMessage: string;
};
type CameraCommandsOptions = {
  activeWidget: Widget | undefined;
  effectiveRuntimeMode: DashboardRuntimeMode;
  isHaConnected: boolean;
  haStates: MockEntityStateMap;
  haStatesForUi: MockEntityStateMap;
  cameraStateMocks: MockEntityStateMap;
  setCameraStateMocks: React.Dispatch<React.SetStateAction<MockEntityStateMap>>;
  contextCamera: { entityId?: string };
  cameraPtzServiceTarget: CameraPtzServiceTarget | null;
  haServiceRegistry: HaServiceRegistry | null;
  commandCoordinator: Pick<ReturnType<typeof useDeviceCommandCoordinator>, 'run'>;
  callHaService: (domain: string, service: string, payload: Record<string, unknown>) => Promise<boolean>;
  runHaCoordinatedCommand: (request: CoordinatedRequest) => Promise<boolean>;
  reportUnconfirmedCommand: (reason: DeviceCommandRollbackReason, message: string) => void;
};

/** Preserves PTZ and related-entity commands; media and authenticated transport stay with their existing owners. */
export function useCameraCommands({ activeWidget, effectiveRuntimeMode, isHaConnected, haStates, haStatesForUi, cameraStateMocks, setCameraStateMocks, contextCamera, cameraPtzServiceTarget, haServiceRegistry, commandCoordinator, callHaService, runHaCoordinatedCommand, reportUnconfirmedCommand }: CameraCommandsOptions) {
  const cameraPtzControlModeRef = useRef<'button' | 'service' | null>(null);

  const buildCameraPtzMovePayloads = (
    entityId: string,
    direction: CameraPtzDirection,
    serviceTarget: CameraPtzServiceTarget,
  ) => {
    const vector = CAMERA_PTZ_DIRECTION_VECTORS[direction];
    const hasField = (field: string) => serviceTarget.fields.has(field);
    const payloads: Array<Record<string, unknown>> = [];
    const basePayload: Record<string, unknown> = { entity_id: entityId };

    if (hasField('movement')) {
      payloads.push({ ...basePayload, movement: vector.movement });
      payloads.push({ ...basePayload, movement: vector.movement.toUpperCase() });
      payloads.push({ ...basePayload, movement: vector.movement.replace('_', '-') });
    }

    const panField = hasField('pan_velocity') ? 'pan_velocity' : hasField('pan') ? 'pan' : undefined;
    const tiltField = hasField('tilt_velocity') ? 'tilt_velocity' : hasField('tilt') ? 'tilt' : undefined;
    const zoomField = hasField('zoom_velocity') ? 'zoom_velocity' : hasField('zoom') ? 'zoom' : undefined;
    const dynamicPayload: Record<string, unknown> = { ...basePayload };

    if (panField) {
      dynamicPayload[panField] = vector.pan;
    }
    if (tiltField) {
      dynamicPayload[tiltField] = vector.tilt;
    }
    if (zoomField) {
      dynamicPayload[zoomField] = 0;
    }
    if (hasField('distance')) {
      dynamicPayload.distance = 0.15;
    }
    if (hasField('speed')) {
      dynamicPayload.speed = 0.5;
    }
    if (hasField('move_mode')) {
      dynamicPayload.move_mode = 'ContinuousMove';
    }
    if (hasField('continuous_duration')) {
      dynamicPayload.continuous_duration = 0.5;
    }
    if (Object.keys(dynamicPayload).length > 1) {
      payloads.push(dynamicPayload);
    }

    payloads.push({
      ...basePayload,
      pan: vector.pan,
      tilt: vector.tilt,
      zoom: 0,
      speed: 0.5,
      move_mode: 'ContinuousMove',
    });

    const seen = new Set<string>();
    return payloads.filter((payload) => {
      const key = JSON.stringify(payload);
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
  };

  const buildCameraPtzStopPayloads = (
    entityId: string,
    serviceTarget: CameraPtzServiceTarget,
  ) => {
    const hasField = (field: string) => serviceTarget.fields.has(field);
    const payloads: Array<Record<string, unknown>> = [];
    const basePayload: Record<string, unknown> = { entity_id: entityId };

    if (hasField('movement')) {
      payloads.push({ ...basePayload, movement: 'stop' });
      payloads.push({ ...basePayload, movement: 'STOP' });
    }

    const panField = hasField('pan_velocity') ? 'pan_velocity' : hasField('pan') ? 'pan' : undefined;
    const tiltField = hasField('tilt_velocity') ? 'tilt_velocity' : hasField('tilt') ? 'tilt' : undefined;
    const zoomField = hasField('zoom_velocity') ? 'zoom_velocity' : hasField('zoom') ? 'zoom' : undefined;
    const dynamicPayload: Record<string, unknown> = { ...basePayload };

    if (panField) {
      dynamicPayload[panField] = 0;
    }
    if (tiltField) {
      dynamicPayload[tiltField] = 0;
    }
    if (zoomField) {
      dynamicPayload[zoomField] = 0;
    }
    if (hasField('move_mode')) {
      dynamicPayload.move_mode = 'Stop';
    }
    if (Object.keys(dynamicPayload).length > 1) {
      payloads.push(dynamicPayload);
    }

    payloads.push({ ...basePayload, move_mode: 'Stop' });
    payloads.push({ ...basePayload, movement: 'stop' });

    const seen = new Set<string>();
    return payloads.filter((payload) => {
      const key = JSON.stringify(payload);
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
  };

  const runCameraPtzPayloads = async (
    serviceTarget: CameraPtzServiceTarget,
    payloads: Array<Record<string, unknown>>,
  ) => {
    for (const payload of payloads) {
      const success = await callHaService(serviceTarget.domain, serviceTarget.service, payload);
      if (success) {
        return true;
      }
    }
    return false;
  };

  const runCameraPtzButtonPresses = async (entityIds: string[]) => {
    let success = false;
    for (const buttonEntityId of entityIds) {
      const pressed = await callHaService('button', 'press', {
        entity_id: buttonEntityId,
      });
      if (pressed) {
        success = true;
      }
    }
    return success;
  };

  const resolveCameraPtzTargets = () => {
    if (cameraPtzServiceTarget) {
      return [cameraPtzServiceTarget];
    }
    return CAMERA_PTZ_SERVICE_CANDIDATES.map((candidate) => ({
      domain: candidate.domain,
      service: candidate.service,
      fields: new Set<string>(),
    }));
  };

  const moveCameraPtz = (direction: CameraPtzDirection, requestedEntityId?: string) => {
    if (!isHaConnected) {
      return;
    }
    const targetWidget = activeWidget?.kind === 'camera' ? activeWidget : undefined;
    const entityId = (requestedEntityId ?? contextCamera.entityId ?? targetWidget?.entityId ?? '').trim();
    const liveEntity = haStatesForUi[entityId];
    const rawAttributes = liveEntity?.rawAttributes;
    const cameraEntityId =
      toTrimmedString(rawAttributes?.camera_entity_id) ??
      toTrimmedString(rawAttributes?.entity_id) ??
      entityId;
    const cameraFriendlyName =
      toTrimmedString(rawAttributes?.friendly_name) ??
      targetWidget?.title ??
      entityId;
    const targetPtzButtons = resolveCameraPtzButtons(cameraEntityId, cameraFriendlyName, haStatesForUi);
    const targetHasPtzButtons = hasAnyCameraPtzButton(targetPtzButtons);
    const targetSupportsPtz = targetHasPtzButtons || resolveCameraSupportsPtz(cameraEntityId, rawAttributes, haServiceRegistry);
    if (!entityId || !targetSupportsPtz) {
      return;
    }

    const buttonSequence = resolveCameraPtzButtonPressSequence(direction, targetPtzButtons);
    if (buttonSequence.length > 0) {
      cameraPtzControlModeRef.current = 'button';
      void commandCoordinator.run({
        key: `camera-ptz:${entityId}`,
        entityId,
        domain: 'camera',
        service: 'ptz',
        confirmation: 'service_response',
        send: () => runCameraPtzButtonPresses(buttonSequence),
        onRollback: (reason) => reportUnconfirmedCommand(reason, 'La videocamera non ha accettato il movimento PTZ.'),
      });
      return;
    }
    if (targetHasPtzButtons && !cameraPtzServiceTarget) {
      return;
    }

    cameraPtzControlModeRef.current = 'service';
    const serviceTargets = resolveCameraPtzTargets();
    void commandCoordinator.run({
      key: `camera-ptz:${entityId}`,
      entityId,
      domain: 'camera',
      service: 'ptz',
      confirmation: 'service_response',
      send: async () => {
        for (const serviceTarget of serviceTargets) {
          const payloads = buildCameraPtzMovePayloads(entityId, direction, serviceTarget);
          if (await runCameraPtzPayloads(serviceTarget, payloads)) return true;
        }
        return false;
      },
      onRollback: (reason) => reportUnconfirmedCommand(reason, 'La videocamera non ha accettato il movimento PTZ.'),
    });
  };

  const stopCameraPtz = (requestedEntityId?: string) => {
    if (!isHaConnected) {
      return;
    }
    const controlMode = cameraPtzControlModeRef.current;
    if (controlMode === 'button') {
      cameraPtzControlModeRef.current = null;
      return;
    }
    const targetWidget = activeWidget?.kind === 'camera' ? activeWidget : undefined;
    const entityId = (requestedEntityId ?? contextCamera.entityId ?? targetWidget?.entityId ?? '').trim();
    const liveEntity = haStatesForUi[entityId];
    const rawAttributes = liveEntity?.rawAttributes;
    const cameraEntityId =
      toTrimmedString(rawAttributes?.camera_entity_id) ??
      toTrimmedString(rawAttributes?.entity_id) ??
      entityId;
    const cameraFriendlyName =
      toTrimmedString(rawAttributes?.friendly_name) ??
      targetWidget?.title ??
      entityId;
    const targetPtzButtons = resolveCameraPtzButtons(cameraEntityId, cameraFriendlyName, haStatesForUi);
    const targetHasPtzButtons = hasAnyCameraPtzButton(targetPtzButtons);
    const targetSupportsPtz = targetHasPtzButtons || resolveCameraSupportsPtz(cameraEntityId, rawAttributes, haServiceRegistry);
    if (!entityId || !targetSupportsPtz) {
      cameraPtzControlModeRef.current = null;
      return;
    }
    if (targetHasPtzButtons && !cameraPtzServiceTarget) {
      cameraPtzControlModeRef.current = null;
      return;
    }
    const serviceTargets = resolveCameraPtzTargets();
    void commandCoordinator.run({
      key: `camera-ptz:${entityId}`,
      entityId,
      domain: 'camera',
      service: 'ptz_stop',
      confirmation: 'service_response',
      send: async () => {
        for (const serviceTarget of serviceTargets) {
          const payloads = buildCameraPtzStopPayloads(entityId, serviceTarget);
          if (await runCameraPtzPayloads(serviceTarget, payloads)) return true;
        }
        return false;
      },
      onConfirmed: () => {
        cameraPtzControlModeRef.current = null;
      },
      onRollback: (reason) => {
        cameraPtzControlModeRef.current = null;
        reportUnconfirmedCommand(reason, 'La videocamera non ha accettato l’arresto PTZ.');
      },
    });
  };

  const runCameraRelatedEntityAction = async (request: CameraRelatedEntityActionRequest) => {
    const entityId = request.entity.entityId.trim();
    const domain = entityId.split('.')[0]?.trim();
    if (!entityId || !domain) {
      return false;
    }

    const isLocalCameraMock =
      effectiveRuntimeMode === 'demo' &&
      activeWidget?.dataSource === 'mock' &&
      Boolean(cameraStateMocks[entityId]) &&
      !haStates[entityId];
    if (isLocalCameraMock) {
      const current = cameraStateMocks[entityId];
      if (!current) return false;
      if (request.action === 'toggle') {
        const nextOn = !Boolean(current.toggleOn ?? toBoolean(current.state));
        setCameraStateMocks((states) => ({
          ...states,
          [entityId]: {
            ...states[entityId],
            state: nextOn ? 'on' : 'off',
            stateLabel: nextOn ? 'Attivo' : 'Disattivato',
            toggleOn: nextOn,
          },
        }));
        return true;
      }
      if (request.action === 'select' && typeof request.value === 'string') {
        setCameraStateMocks((states) => ({
          ...states,
          [entityId]: { ...states[entityId], state: request.value as string, stateLabel: request.value as string },
        }));
        return true;
      }
      if (request.action === 'set_value') {
        const value = toFiniteNumber(request.value);
        if (value === undefined) return false;
        setCameraStateMocks((states) => ({
          ...states,
          [entityId]: { ...states[entityId], state: `${value}`, stateLabel: `${value}`, numericValue: value },
        }));
        return true;
      }
      if (request.action === 'press') {
        const timestamp = new Date().toISOString();
        setCameraStateMocks((states) => {
          const camera = states[CAMERA_MAX_COMPAT_MOCK_ENTITY_ID];
          const cameraAttributes = { ...(camera?.rawAttributes ?? {}) };
          const previousEvents = Array.isArray(cameraAttributes.event_log) ? cameraAttributes.event_log : [];
          cameraAttributes.event_log = [
            {
              title: 'Istantanea acquisita',
              type: 'motion',
              timestamp,
              thumbnail_url: camera?.imageUrl,
            },
            ...previousEvents,
          ].slice(0, 20);
          return {
            ...states,
            [entityId]: { ...states[entityId], state: timestamp, stateLabel: 'Eseguito' },
            [CAMERA_MAX_COMPAT_MOCK_ENTITY_ID]: { ...camera, rawAttributes: cameraAttributes },
          };
        });
        return true;
      }
      return false;
    }

    if (!isHaConnected) {
      return false;
    }

    if (request.action === 'press') {
      if (domain !== 'button' && domain !== 'input_button') {
        return false;
      }
      return runHaCoordinatedCommand({
        key: 'camera-related-press',
        entityId,
        domain,
        service: 'press',
        timeoutMs: MEDIA_COMMAND_TTL_MS,
        confirmation: 'service_response',
        errorMessage: 'Il controllo della videocamera non ha accettato il comando.',
      });
    }

    if (request.action === 'select') {
      const option = toTrimmedString(request.value);
      if (!option || (domain !== 'select' && domain !== 'input_select')) {
        return false;
      }
      return runHaCoordinatedCommand({
        key: 'camera-related-select',
        entityId,
        domain,
        service: 'select_option',
        payload: { option },
        timeoutMs: MEDIA_COMMAND_TTL_MS,
        confirm: (entity) => normalizeLower(toTrimmedString(entity?.state)) === normalizeLower(option),
        errorMessage: 'Il controllo della videocamera non ha confermato la selezione.',
      });
    }

    if (request.action === 'set_value') {
      const value = toFiniteNumber(request.value);
      if (value === undefined || (domain !== 'number' && domain !== 'input_number')) {
        return false;
      }
      return runHaCoordinatedCommand({
        key: 'camera-related-value',
        entityId,
        domain,
        service: 'set_value',
        payload: { value },
        timeoutMs: MEDIA_COMMAND_TTL_MS,
        confirm: (entity) => almostEqual(
          toFiniteNumber(entity?.numericValue) ?? toFiniteNumber(entity?.state),
          value,
        ),
        errorMessage: 'Il controllo della videocamera non ha confermato il valore.',
      });
    }

    if (request.action === 'toggle') {
      const liveEntity = haStatesForUi[entityId] ?? haStatesForUi[entityId.toLowerCase()];
      const rawState = toTrimmedString(liveEntity?.state) ?? request.entity.state;
      const normalizedState = normalizeLower(rawState);
      const currentIsOn =
        toBoolean(rawState) ??
        ['open', 'opening', 'playing', 'recording', 'detected', 'active', 'home'].includes(normalizedState);
      const nextService = currentIsOn ? 'turn_off' : 'turn_on';
      const serviceDomain = domain === 'switch' || domain === 'input_boolean' || domain === 'light' || domain === 'fan' || domain === 'siren'
        ? domain
        : 'homeassistant';
      const service = serviceDomain === 'homeassistant' ? 'toggle' : nextService;
      return commandCoordinator.run({
        key: `camera-related-toggle:${entityId}`,
        entityId,
        domain: serviceDomain,
        service,
        timeoutMs: MEDIA_COMMAND_TTL_MS,
        send: () => callHaService(serviceDomain, service, { entity_id: entityId }),
        confirm: (entity) => {
          const state = normalizeLower(toTrimmedString(entity?.state));
          const nextIsOn = typeof entity?.toggleOn === 'boolean'
            ? entity.toggleOn
            : ['on', 'open', 'playing', 'recording', 'detected', 'active', 'home'].includes(state);
          return nextIsOn === !currentIsOn;
        },
        onRollback: (reason) => reportUnconfirmedCommand(reason, 'Il controllo della videocamera non ha confermato il nuovo stato.'),
      });
    }

    return false;
  };

  return { moveCameraPtz, stopCameraPtz, runCameraRelatedEntityAction };
}

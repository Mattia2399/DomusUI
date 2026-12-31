import {
  type Widget,
} from '../../../types/dashboardModels';
import {
  normalizeCoverState,
  resolveCoverPosition,
  resolveCoverPositionAttribute,
  resolveCoverTiltAttribute,
  translateCoverState,
  resolveCoverTiltPosition,
  COVER_FEATURE_OPEN,
  COVER_FEATURE_CLOSE,
  COVER_FEATURE_STOP,
  COVER_FEATURE_SET_POSITION,
  COVER_FEATURE_OPEN_TILT,
  COVER_FEATURE_CLOSE_TILT,
  COVER_FEATURE_STOP_TILT,
  COVER_FEATURE_SET_TILT_POSITION,
  resolveCoverSupportedFeatures,
  coverSupportsOpen,
  coverSupportsClose,
  coverSupportsStop,
  coverSupportsSetPosition,
  coverSupportsOpenTilt,
  coverSupportsCloseTilt,
  coverSupportsSetTiltPosition,
  coverSupportsTilt,
  coverSupportsStopTilt,
} from '../../../utils/coverUtils';
import {
  type MockEntityState,
} from '../../../types/ha';
import {
  toFiniteNumber,
  toTrimmedString,
} from './mainBoardValueUtils';

export function buildFallbackCoverAttributes(widget: Widget) {
  const normalizedState = normalizeCoverState(widget.status);
  const currentPosition = resolveCoverPosition(normalizedState, widget.value, 70);
  const tiltPosition = resolveCoverTiltPosition(widget.coverTiltPosition, 50);
  return {
    friendly_name: widget.title,
    current_position: currentPosition,
    current_cover_position: currentPosition,
    current_tilt_position: tiltPosition,
    current_cover_tilt_position: tiltPosition,
    position: currentPosition,
    tilt_position: tiltPosition,
    device_class: 'shutter',
    supported_features:
      COVER_FEATURE_OPEN |
      COVER_FEATURE_CLOSE |
      COVER_FEATURE_STOP |
      COVER_FEATURE_SET_POSITION |
      COVER_FEATURE_OPEN_TILT |
      COVER_FEATURE_CLOSE_TILT |
      COVER_FEATURE_STOP_TILT |
      COVER_FEATURE_SET_TILT_POSITION,
  } as Record<string, unknown>;
}

export function resolveCoverCapabilities(
  entity: MockEntityState | undefined,
  fallbackRawAttributes?: Record<string, unknown>,
) {
  const rawAttributes = entity?.rawAttributes ?? fallbackRawAttributes;
  const supportedFeatures =
    resolveCoverSupportedFeatures(entity) ??
    toFiniteNumber(rawAttributes?.supported_features);
  return {
    supportedFeatures,
    supportsOpen: coverSupportsOpen(supportedFeatures),
    supportsClose: coverSupportsClose(supportedFeatures),
    supportsStop: coverSupportsStop(supportedFeatures),
    supportsSetPosition: coverSupportsSetPosition(supportedFeatures),
    supportsOpenTilt: coverSupportsOpenTilt(supportedFeatures),
    supportsCloseTilt: coverSupportsCloseTilt(supportedFeatures),
    supportsSetTiltPosition: coverSupportsSetTiltPosition(supportedFeatures) || coverSupportsTilt(supportedFeatures, rawAttributes),
    supportsStopTilt: coverSupportsStopTilt(supportedFeatures),
  };
}

/** Projects the selected device into the Dashboard panel's data. */
export function resolveDashboardCoverPanel(activeWidget: Widget | undefined, liveEntity: MockEntityState | undefined) {
  if (activeWidget?.kind !== 'cover') {
    return {
      name: 'Tapparella',
      state: 'unknown',
      status: translateCoverState('unknown'),
      position: 70,
      tiltPosition: 50,
      supportedFeatures: undefined as number | undefined,
      supportsOpen: true,
      supportsClose: true,
      supportsStop: true,
      supportsSetPosition: true,
      supportsOpenTilt: false,
      supportsCloseTilt: false,
      supportsSetTiltPosition: false,
      supportsStopTilt: false,
      rawAttributes: undefined as Record<string, unknown> | undefined,
    };
  }

  const rawAttributes = liveEntity?.rawAttributes ?? buildFallbackCoverAttributes(activeWidget);
  const stateValue = normalizeCoverState(
    toTrimmedString(liveEntity?.state) ??
      toTrimmedString(liveEntity?.stateLabel) ??
      activeWidget.status,
  );
  const position = resolveCoverPosition(
    stateValue,
    resolveCoverPositionAttribute(rawAttributes) ?? activeWidget.value,
    typeof activeWidget.value === 'number' ? activeWidget.value : 70,
  );
  const tiltPosition = resolveCoverTiltPosition(
    resolveCoverTiltAttribute(rawAttributes) ?? activeWidget.coverTiltPosition,
    typeof activeWidget.coverTiltPosition === 'number' ? activeWidget.coverTiltPosition : 50,
  );
  const capabilities = resolveCoverCapabilities(liveEntity, rawAttributes);

  return {
    name:
      activeWidget.title ||
      toTrimmedString(rawAttributes?.friendly_name) ||
      'Tapparella',
    state: stateValue,
    status: `${translateCoverState(stateValue)} ${position}%`,
    position,
    tiltPosition,
    supportedFeatures: capabilities.supportedFeatures,
    supportsOpen: capabilities.supportsOpen,
    supportsClose: capabilities.supportsClose,
    supportsStop: capabilities.supportsStop,
    supportsSetPosition: capabilities.supportsSetPosition,
    supportsOpenTilt: capabilities.supportsOpenTilt,
    supportsCloseTilt: capabilities.supportsCloseTilt,
    supportsSetTiltPosition: capabilities.supportsSetTiltPosition,
    supportsStopTilt: capabilities.supportsStopTilt,
    rawAttributes,
  };
}

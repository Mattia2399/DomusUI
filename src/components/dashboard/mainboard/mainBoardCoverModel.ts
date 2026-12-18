import {
  type Widget,
} from '../../../types/dashboardModels';
import {
  normalizeCoverState,
  resolveCoverPosition,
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

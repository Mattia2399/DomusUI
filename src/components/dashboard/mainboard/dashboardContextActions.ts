import type { Dispatch, SetStateAction } from 'react';
import type { useI18n } from '../../../i18n/I18nProvider';
import type { Widget } from '../../../types/dashboardModels';
import type { MockEntityStateMap } from '../../../types/ha';
import { normalizeAlarmState, resolveAlarmSupportedFeatures } from '../../../utils/alarmUtils';
import {
  normalizeCoverState, resolveCoverPosition, resolveCoverPositionAttribute, resolveCoverSupportedFeatures,
  resolveCoverTiltAttribute, resolveCoverTiltPosition, translateCoverState,
} from '../../../utils/coverUtils';
import { resolveSensorDisplayPrecision } from '../../../utils/sensorValue';
import type { ActiveDevice } from '../../settings/types';
import { resolveFanModel } from '../../widgets/fanModel';
import { resolveHumidifierModel } from '../../widgets/humidifierModel';
import { isCameraOfflineState, normalizeCameraState } from './mainBoardCameraModel';
import { buildFallbackCoverAttributes } from './mainBoardCoverModel';
import { LOCK_FEATURE_OPEN, normalizeLockState, translateLockState } from './mainBoardLockModel';
import { resolveSensorMeta, sameNumberSeries } from './mainBoardSensorModel';
import { buildFallbackVacuumAttributes, isDemoVacuumEntity, resolveVacuumMapUrl } from './mainBoardVacuumDeviceModel';
import { normalizeVacuumState, translateVacuumState } from './mainBoardVacuumModel';
import { normalizeLower, toFiniteNumber, toTrimmedString } from './mainBoardValueUtils';

type DashboardContextOptions = {
  isHaConnected: boolean;
  haStatesForUi: MockEntityStateMap;
  haUrl: string;
  locale: ReturnType<typeof useI18n>['locale'];
  t: ReturnType<typeof useI18n>['t'];
  weather: { location: string; condition: string };
  membersLivePresence: ActiveDevice['membersPresence'];
  membersLiveMapPoints: NonNullable<ActiveDevice['membersMapPoints']>;
  sensorHistoryByEntity: Record<string, number[]>;
  preloadDashboardDeviceContext: () => void;
  toggleLightEntity: (widget: Widget) => void;
  loadSensorHistory: (entityId: string) => Promise<number[] | null>;
  setActiveDevice: Dispatch<SetStateAction<ActiveDevice | null>>;
  setSelectedWidgetId: (id: null) => void;
  setSelectedSectionId: (id: null) => void;
};

export function createDashboardContextActions({
  isHaConnected, haStatesForUi, haUrl, locale, t, weather,
  membersLivePresence, membersLiveMapPoints, sensorHistoryByEntity,
  preloadDashboardDeviceContext, toggleLightEntity, loadSensorHistory,
  setActiveDevice, setSelectedWidgetId, setSelectedSectionId,
}: DashboardContextOptions) {
  const openLiveControls = (
    widget: Widget,
    options: { performPrimaryAction?: boolean } = {},
  ) => {
    preloadDashboardDeviceContext();
    const liveEntity = isHaConnected ? haStatesForUi[widget.entityId] : undefined;
    const microWidgets = widget.widgets ?? [];

    if (widget.kind === 'calendar') {
      const calendarEntity = liveEntity ?? haStatesForUi[widget.entityId];
      const rawAttributes = calendarEntity?.rawAttributes;
      const supportedFeatures = typeof calendarEntity?.supportedFeatures === 'number'
        ? calendarEntity.supportedFeatures
        : toFiniteNumber(rawAttributes?.supported_features) ?? 0;
      setActiveDevice({
        id: widget.id,
        type: 'calendar',
        name: widget.title || toTrimmedString(rawAttributes?.friendly_name) || t('home.catalog.widget.calendar'),
        microWidgets,
        status: calendarEntity?.state === 'on' ? t('calendar.panel.active') : t('calendar.panel.upcoming'),
        calendarEntityId: widget.entityId,
        calendarSupportedFeatures: supportedFeatures,
      });
      return;
    }

    if (widget.kind === 'members') {
      setActiveDevice({
        id: widget.id,
        type: 'members',
        name: widget.title || 'Members',
        microWidgets,
        status:
          membersLiveMapPoints.length > 0
            ? `${membersLiveMapPoints.length} posizioni rilevate`
            : t('home.location.none'),
        membersPresence: membersLivePresence,
        membersMapPoints: membersLiveMapPoints,
      });
      return;
    }

    if (widget.kind === 'camera') {
      const rawAttributes = liveEntity?.rawAttributes;
      const stateValue = normalizeCameraState(
        toTrimmedString(liveEntity?.stateLabel) ??
          toTrimmedString(liveEntity?.state) ??
          widget.status,
      );
      setActiveDevice({
        id: widget.id,
        type: 'camera',
        name:
          widget.title ||
          toTrimmedString(rawAttributes?.friendly_name) ||
          'Camera',
        microWidgets,
        status: isCameraOfflineState(stateValue) ? 'Offline' : 'Live',
      });
      return;
    }

    if (widget.kind === 'sensor') {
      const sensorMeta = resolveSensorMeta(widget, liveEntity, haStatesForUi, locale);
      const sensorHistory = sensorHistoryByEntity[widget.entityId] ?? [];
      setActiveDevice({
        id: widget.id,
        type: 'sensor',
        name: widget.title,
        microWidgets,
        status: sensorMeta.status,
        sensorValue:
          typeof liveEntity?.numericValue === 'number' && Number.isFinite(liveEntity.numericValue)
            ? liveEntity.numericValue
            : undefined,
        sensorUnit: liveEntity?.unit ?? widget.unit,
        sensorEntityId: widget.entityId,
        sensorRawState: liveEntity?.state,
        sensorDataSource: widget.dataSource,
        sensorDeviceClass:
          typeof liveEntity?.rawAttributes?.device_class === 'string'
            ? liveEntity.rawAttributes.device_class
            : undefined,
        sensorDisplayPrecision: resolveSensorDisplayPrecision(
          widget.sensorDisplayPrecision,
          liveEntity?.rawAttributes,
          liveEntity?.unit ?? widget.unit,
        ),
        sensorHistory,
        sensorBattery: sensorMeta.battery,
        sensorConnection: sensorMeta.connection,
        sensorConnectionState: sensorMeta.connectionState,
      });
      if (isHaConnected && !widget.entityId.startsWith('binary_sensor.')) {
        void loadSensorHistory(widget.entityId).then((nextHistory) => {
          if (!nextHistory) {
            return;
          }
          setActiveDevice((current) => {
            if (!current || current.type !== 'sensor' || current.id !== widget.id) {
              return current;
            }
            if (sameNumberSeries(current.sensorHistory, nextHistory)) {
              return current;
            }
            return {
              ...current,
              sensorHistory: nextHistory,
            };
          });
        });
      }
      return;
    }

    if (widget.kind === 'light' && options.performPrimaryAction !== false) {
      toggleLightEntity(widget);
    }

    if (widget.kind === 'switch') {
      const rawAttributes = liveEntity?.rawAttributes;
      const stateValue = normalizeLower(
        typeof liveEntity?.toggleOn === 'boolean'
          ? liveEntity.toggleOn
            ? 'on'
            : 'off'
          : liveEntity?.stateLabel ?? liveEntity?.state ?? widget.status,
      );
      setActiveDevice({
        id: widget.id,
        type: 'switch',
        name:
          widget.title ||
          toTrimmedString(rawAttributes?.friendly_name) ||
          'Switch',
        microWidgets,
        status:
          stateValue === 'on'
            ? 'Acceso'
            : stateValue === 'off'
              ? 'Spento'
              : stateValue === 'unavailable'
                ? 'Non disponibile'
                : t('home.state.unknown'),
        switchEntityId: widget.entityId,
        switchConsumptionEntityId: widget.switchConsumptionEntityId,
      });
      return;
    }
    if (widget.kind === 'fan') {
      const fan = resolveFanModel(liveEntity);
      setActiveDevice({
        id: widget.id,
        type: 'fan',
        name: widget.title || toTrimmedString(liveEntity?.rawAttributes?.friendly_name) || t('home.catalog.widget.fan'),
        microWidgets,
        status: fan.available ? (fan.isOn ? t('fan.state.on') : t('fan.state.off')) : t('fan.state.unavailable'),
        fanEntityId: widget.entityId,
      });
      return;
    }
    if (widget.kind === 'humidifier') {
      const humidifier = resolveHumidifierModel(liveEntity);
      setActiveDevice({
        id: widget.id,
        type: 'humidifier',
        name: widget.title || toTrimmedString(liveEntity?.rawAttributes?.friendly_name) || t('home.catalog.widget.humidifier'),
        microWidgets,
        status: humidifier.available ? (humidifier.isOn ? t('humidifier.state.on') : t('humidifier.state.off')) : t('humidifier.state.unavailable'),
        humidifierEntityId: widget.entityId,
      });
      return;
    }
    if (widget.kind === 'alarm') {
      const rawAttributes = liveEntity?.rawAttributes;
      const supportedFeatures = resolveAlarmSupportedFeatures(liveEntity);
      const stateValue = normalizeAlarmState(
        toTrimmedString(liveEntity?.state) ??
          toTrimmedString(liveEntity?.stateLabel) ??
          widget.status,
      );
      setActiveDevice({
        id: widget.id,
        type: 'alarm',
        name:
          widget.title ||
          toTrimmedString(rawAttributes?.friendly_name) ||
          'Allarme',
        microWidgets,
        status: stateValue,
        alarmState: stateValue,
        alarmCodeRequired: typeof rawAttributes?.code_arm_required === 'boolean' ? rawAttributes.code_arm_required : false,
        alarmChangedBy: toTrimmedString(rawAttributes?.changed_by),
        alarmSupportedFeatures: supportedFeatures,
      });
      return;
    }

    if (widget.kind === 'vacuum') {
      const useDemoData = !liveEntity && isDemoVacuumEntity(widget.entityId);
      const sourceAttributes = liveEntity?.rawAttributes ?? buildFallbackVacuumAttributes(widget, useDemoData);
      const normalizedState = normalizeVacuumState(
        toTrimmedString(liveEntity?.stateLabel) ??
          toTrimmedString(liveEntity?.state) ??
          widget.status,
      );
      setActiveDevice({
        id: widget.id,
        type: 'vacuum',
        name:
          widget.title ||
          toTrimmedString(sourceAttributes?.friendly_name) ||
          'Robot Vacuum',
        microWidgets,
        status: toTrimmedString(sourceAttributes?.status) ?? translateVacuumState(normalizedState),
        vacuumState: normalizedState,
        vacuumBatteryLevel:
          toFiniteNumber(sourceAttributes?.battery_level) ??
          toFiniteNumber(sourceAttributes?.battery) ??
          toFiniteNumber(widget.value),
        vacuumFanSpeed:
          toTrimmedString(sourceAttributes?.fan_speed) ??
          toTrimmedString(sourceAttributes?.fan_mode) ??
          toTrimmedString(widget.vacuumFanSpeed),
        vacuumMapUrl: resolveVacuumMapUrl(liveEntity, haUrl) ?? toTrimmedString(sourceAttributes?.map_url),
      });
      return;
    }

    if (widget.kind === 'lock') {
      const rawAttributes = liveEntity?.rawAttributes;
      const stateValue = normalizeLockState(
        toTrimmedString(liveEntity?.state) ??
          toTrimmedString(liveEntity?.stateLabel) ??
          widget.status,
      );
      const supportedFeatures =
        typeof liveEntity?.supportedFeatures === 'number'
          ? liveEntity.supportedFeatures
          : toFiniteNumber(rawAttributes?.supported_features);
      const supportsOpen = typeof supportedFeatures === 'number' && (supportedFeatures & LOCK_FEATURE_OPEN) !== 0;

      setActiveDevice({
        id: widget.id,
        type: 'lock',
        name:
          widget.title ||
          toTrimmedString(rawAttributes?.friendly_name) ||
          t('home.lock'),
        microWidgets,
        status: translateLockState(stateValue),
        lockState: stateValue,
        lockChangedBy: toTrimmedString(rawAttributes?.changed_by),
        lockSupportsOpen: supportsOpen,
      });
      return;
    }

    if (widget.kind === 'cover') {
      const rawAttributes = liveEntity?.rawAttributes ?? buildFallbackCoverAttributes(widget);
      const stateValue = normalizeCoverState(
        toTrimmedString(liveEntity?.state) ??
          toTrimmedString(liveEntity?.stateLabel) ??
          widget.status,
      );
      const position = resolveCoverPosition(
        stateValue,
        resolveCoverPositionAttribute(rawAttributes) ?? widget.value,
        typeof widget.value === 'number' ? widget.value : 70,
      );
      const tiltPosition = resolveCoverTiltPosition(
        resolveCoverTiltAttribute(rawAttributes) ?? widget.coverTiltPosition,
        typeof widget.coverTiltPosition === 'number' ? widget.coverTiltPosition : 50,
      );
      const supportedFeatures = resolveCoverSupportedFeatures(liveEntity);

      setActiveDevice({
        id: widget.id,
        type: 'cover',
        name:
          widget.title ||
          toTrimmedString(rawAttributes?.friendly_name) ||
          'Tapparella',
        microWidgets,
        status: `${translateCoverState(stateValue)} ${position}%`,
        coverState: stateValue,
        coverPosition: position,
        coverTiltPosition: tiltPosition,
        coverSupportedFeatures: supportedFeatures,
      });
      return;
    }

    setActiveDevice({
      id: widget.id,
      type: widget.kind,
      mediaEntityId: widget.kind === 'media' ? widget.entityId : undefined,
      name: widget.title,
      microWidgets,
      status: liveEntity?.stateLabel ?? liveEntity?.state ?? widget.status,
    } as ActiveDevice);
  };

  const clearContextSelection = () => {
    setActiveDevice(null);
    setSelectedWidgetId(null);
    setSelectedSectionId(null);
  };

  const openWeatherControls = () => {
    preloadDashboardDeviceContext();
    setSelectedWidgetId(null);
    setSelectedSectionId(null);
    setActiveDevice({
      id: 'weather.home',
      type: 'weather',
      name: weather.location,
      status: weather.condition,
    });
  };

  return { openLiveControls, clearContextSelection, openWeatherControls };
}

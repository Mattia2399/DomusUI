import React from 'react';
import { GlassSkeleton } from '../ui/GlassSkeleton';
import { useCan } from '../../security/AccessControlProvider';
import { AccessRestrictedCard } from '../access/AccessScreens';
import { GreetingCard } from './GreetingCard';
import { GreetingWeatherCard } from './GreetingWeatherCard';
import { WeatherSkyCard } from './WeatherSkyCard';
import { SCENES_CATALOG } from './ScenesCard';
import type { WidgetDisplayMetrics } from './widgetDisplayVariant';
import { resolveGridV2BoxFormat, resolveGridV2EntityCapability } from './cardCapabilityRegistry';
import type { GridMetricsVersion } from '../dashboard/gridEngine2/gridMetrics';
import type { DashboardStateShape } from '../../hooks/useDashboardState';
import type { DashboardSection, SceneKey, Widget } from '../../types/dashboardModels';
import type { GridEngineBreakpoint } from '../dashboard/dashboardBreakpointConfig';
import type { MockEntityState } from '../../types/ha';
import GridV2ScenesCard from './GridV2ScenesCard';

// The cards of a room: a chunk of their own, shared with the Rooms page.
const GridV2DeviceCard = React.lazy(() => import('./GridV2DeviceCard'));

/*
 * The box of a new card. It says its real size to whoever asks (the selected card, for the preview in its
 * panel), as the old cards do. The box is always there, so selecting a card does not mount it again.
 */
function GridV2MeasuredBox({ widgetId, onDisplayMetricsChange, children }: {
  widgetId: string;
  onDisplayMetricsChange?: (metrics: WidgetDisplayMetrics) => void;
  children: React.ReactNode;
}) {
  const box = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const element = box.current;
    if (!element || !onDisplayMetricsChange) return;
    const report = () => {
      const width = Math.round(element.offsetWidth);
      const height = Math.round(element.offsetHeight);
      if (width > 0 && height > 0) onDisplayMetricsChange({ widgetId, width, height, variant: 'standard' });
    };
    report();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(report);
    observer.observe(element);
    return () => observer.disconnect();
  }, [onDisplayMetricsChange, widgetId]);
  return <div ref={box} className="h-full w-full min-h-0 min-w-0">{children}</div>;
}

type HouseMemberCardItem = {
  id: string;
  name: string;
  avatarUrl?: string;
  roleLabel?: string;
  isCurrent?: boolean;
};

type WidgetCardRendererProps = {
  widget: Widget;
  dashboardState: DashboardStateShape;
  isEditMode: boolean;
  isInteractive?: boolean;
  isSelected: boolean;
  value?: number;
  sensorHistory?: number[];
  sensorBatteryEntity?: MockEntityState;
  switchConsumptionEntity?: MockEntityState;
  onClick: () => void;
  onLightBrightnessChange?: (widget: Widget, value: number) => void;
  onLightColorChange?: (widget: Widget, hs: [number, number]) => void;
  /** v2 cards only: the white tone from the card; without it the tone stays in the panel. */
  onLightColorTempChange?: (widget: Widget, kelvin: number) => void;
  onSwitchToggle?: (widget: Widget) => void;
  /** The cards in three sizes: only the panel, only the toggle, as in Rooms. */
  onOpenPanel?: () => void;
  onToggleOnly?: (widget: Widget) => void;
  onFanToggle?: (widget: Widget) => void;
  onFanPercentageChange?: (widget: Widget, percentage: number) => void;
  onFanPresetChange?: (widget: Widget, mode: string) => void;
  onFanOscillationChange?: (widget: Widget, oscillating: boolean) => void;
  onFanDirectionChange?: (widget: Widget, direction: 'forward' | 'reverse') => void;
  onHumidifierToggle?: (widget: Widget) => void;
  onHumidifierTargetHumidityChange?: (widget: Widget, humidity: number) => void;
  onHumidifierModeChange?: (widget: Widget, mode: string) => void;
  onClimateTargetTempChange?: (widget: Widget, value: number) => void;
  onClimateTargetRangeChange?: (widget: Widget, low: number, high: number) => void;
  onClimateTargetHumidityChange?: (widget: Widget, value: number) => void;
  onClimatePowerToggle?: (widget: Widget) => void;
  onClimateModeChange?: (widget: Widget, mode: string) => void;
  onClimateFanModeChange?: (widget: Widget, mode: string) => void;
  onClimatePresetModeChange?: (widget: Widget, mode: string) => void;
  onClimateSwingModeChange?: (widget: Widget, mode: string) => void;
  onClimateSwingHorizontalModeChange?: (widget: Widget, mode: string) => void;
  onMediaToggle?: (widget: Widget) => void;
  onMediaPrevious?: (widget: Widget) => void;
  onMediaNext?: (widget: Widget) => void;
  onMediaSeek?: (widget: Widget, position: number) => void;
  onMediaShuffle?: (widget: Widget) => void;
  onMediaRepeat?: (widget: Widget) => void;
  onMediaSelectSource?: (widget: Widget, source: string) => void;
  /** v2 cards only: 0–100, as the Home volume control; without it the volume stays in the player. */
  onMediaVolumeChange?: (widget: Widget, volume: number) => void;
  mediaHideHeader?: boolean;
  onAlarmDisarm?: (widget: Widget) => void;
  onAlarmArm?: (widget: Widget, mode: 'home' | 'away' | 'night' | 'vacation' | 'custom_bypass') => void;
  onVacuumStartPause?: (widget: Widget) => void;
  onVacuumStop?: (widget: Widget) => void;
  onVacuumReturnToBase?: (widget: Widget) => void;
  onLockToggle?: (widget: Widget) => boolean | void;
  onLockOpen?: (widget: Widget) => void;
  onCoverPositionChange?: (widget: Widget, position: number) => void;
  onCoverTiltPositionChange?: (widget: Widget, position: number) => void;
  onCoverOpen?: (widget: Widget) => void;
  onCoverStop?: (widget: Widget) => void;
  onCoverClose?: (widget: Widget) => void;
  onMembersOpenPanel?: (widget: Widget) => void;
  liveEntity?: MockEntityState;
  gridBreakpoint?: GridEngineBreakpoint;
  houseMembers?: HouseMemberCardItem[];
  onDisplayMetricsChange?: (metrics: WidgetDisplayMetrics) => void;
  /** 'v2' draws the cards of a room in the format of their box (docs/home-cards-grid-engine-2.md §7). */
  gridMetricsVersion?: GridMetricsVersion;
};

export type WidgetCardCallbacks = Pick<WidgetCardRendererProps, Extract<keyof WidgetCardRendererProps, `on${string}`>>;

function WidgetCardRendererComponent(props: WidgetCardRendererProps) {
  const {
    widget,
    isEditMode,
    isInteractive = true,
    liveEntity,
    gridBreakpoint,
    onDisplayMetricsChange,
  } = props;
  const controlsEnabled = !isEditMode && isInteractive;
  // security.view: the alarm and the cameras of a shared Home are not shown to an account without it.
  const canViewSecurity = useCan('security.view');
  if ((widget.kind === 'alarm' || widget.kind === 'camera') && !canViewSecurity) {
    return <AccessRestrictedCard />;
  }
  // Every card is a card of a room, in the format of its box (point 22: there are no old cards).
  const format = resolveGridV2BoxFormat({
    kind: widget.kind,
    breakpoint: gridBreakpoint ?? 'xl',
    width: widget.layout.w,
    height: widget.layout.h,
    entityCapability: resolveGridV2EntityCapability({
      kind: widget.kind,
      entityId: widget.entityId,
      state: liveEntity?.state,
      rawAttributes: liveEntity?.rawAttributes,
      entity: liveEntity,
    }),
  });
  return (
    <GridV2MeasuredBox widgetId={widget.id} onDisplayMetricsChange={onDisplayMetricsChange}>
      <React.Suspense fallback={<GlassSkeleton shape="card" className="h-full w-full" />}>
        <GridV2DeviceCard {...props} format={format} controlsEnabled={controlsEnabled} />
      </React.Suspense>
    </GridV2MeasuredBox>
  );
}

function areWidgetEntitiesEqual(prevEntity: MockEntityState | undefined, nextEntity: MockEntityState | undefined) {
  if (prevEntity === nextEntity) {
    return true;
  }
  if (!prevEntity || !nextEntity) {
    return !prevEntity && !nextEntity;
  }
  return (
    prevEntity.state === nextEntity.state &&
    prevEntity.stateLabel === nextEntity.stateLabel &&
    prevEntity.secondary === nextEntity.secondary &&
    prevEntity.numericValue === nextEntity.numericValue &&
    prevEntity.targetValue === nextEntity.targetValue &&
    prevEntity.currentValue === nextEntity.currentValue &&
    prevEntity.brightness === nextEntity.brightness &&
    prevEntity.toggleOn === nextEntity.toggleOn &&
    prevEntity.progress === nextEntity.progress &&
    prevEntity.mediaPosition === nextEntity.mediaPosition &&
    prevEntity.mediaPositionUpdatedAt === nextEntity.mediaPositionUpdatedAt &&
    prevEntity.mediaTitle === nextEntity.mediaTitle &&
    prevEntity.mediaArtist === nextEntity.mediaArtist &&
    prevEntity.mediaAlbumName === nextEntity.mediaAlbumName &&
    prevEntity.mediaAlbumArtist === nextEntity.mediaAlbumArtist &&
    prevEntity.mediaChannel === nextEntity.mediaChannel &&
    prevEntity.mediaContentId === nextEntity.mediaContentId &&
    prevEntity.mediaContentType === nextEntity.mediaContentType &&
    prevEntity.mediaEpisode === nextEntity.mediaEpisode &&
    prevEntity.mediaPlaylist === nextEntity.mediaPlaylist &&
    prevEntity.mediaSeason === nextEntity.mediaSeason &&
    prevEntity.mediaSeriesTitle === nextEntity.mediaSeriesTitle &&
    prevEntity.mediaTrack === nextEntity.mediaTrack &&
    prevEntity.appId === nextEntity.appId &&
    prevEntity.appName === nextEntity.appName &&
    prevEntity.source === nextEntity.source &&
    prevEntity.sourceList === nextEntity.sourceList &&
    prevEntity.soundMode === nextEntity.soundMode &&
    prevEntity.soundModeList === nextEntity.soundModeList &&
    prevEntity.groupMembers === nextEntity.groupMembers &&
    prevEntity.mediaDeviceClass === nextEntity.mediaDeviceClass &&
    prevEntity.volumeLevel === nextEntity.volumeLevel &&
    prevEntity.mediaMuted === nextEntity.mediaMuted &&
    prevEntity.volumeStep === nextEntity.volumeStep &&
    prevEntity.hvacMode === nextEntity.hvacMode &&
    prevEntity.fanMode === nextEntity.fanMode &&
    prevEntity.presetMode === nextEntity.presetMode &&
    prevEntity.swingMode === nextEntity.swingMode &&
    prevEntity.swingHorizontalMode === nextEntity.swingHorizontalMode &&
    prevEntity.rawAttributes === nextEntity.rawAttributes
  );
}

function areWidgetCardRendererPropsEqual(prevProps: WidgetCardRendererProps, nextProps: WidgetCardRendererProps) {
  if (prevProps.widget !== nextProps.widget) {
    return false;
  }
  if (prevProps.isEditMode !== nextProps.isEditMode) {
    return false;
  }
  if (prevProps.isSelected !== nextProps.isSelected) {
    return false;
  }
  if (prevProps.gridBreakpoint !== nextProps.gridBreakpoint) {
    return false;
  }
  if (prevProps.onDisplayMetricsChange !== nextProps.onDisplayMetricsChange) {
    return false;
  }
  if (prevProps.onLightColorChange !== nextProps.onLightColorChange) {
    return false;
  }
  if (prevProps.gridMetricsVersion !== nextProps.gridMetricsVersion ||
      prevProps.onLightColorTempChange !== nextProps.onLightColorTempChange ||
      prevProps.onMediaVolumeChange !== nextProps.onMediaVolumeChange) {
    return false;
  }
  if (prevProps.onFanToggle !== nextProps.onFanToggle ||
      prevProps.onFanPercentageChange !== nextProps.onFanPercentageChange ||
      prevProps.onFanPresetChange !== nextProps.onFanPresetChange ||
      prevProps.onFanOscillationChange !== nextProps.onFanOscillationChange ||
      prevProps.onFanDirectionChange !== nextProps.onFanDirectionChange) {
    return false;
  }
  if (prevProps.onHumidifierToggle !== nextProps.onHumidifierToggle ||
      prevProps.onHumidifierTargetHumidityChange !== nextProps.onHumidifierTargetHumidityChange ||
      prevProps.onHumidifierModeChange !== nextProps.onHumidifierModeChange) {
    return false;
  }
  if (prevProps.onCoverPositionChange !== nextProps.onCoverPositionChange) {
    return false;
  }
  if (prevProps.onCoverTiltPositionChange !== nextProps.onCoverTiltPositionChange) {
    return false;
  }
  if (prevProps.onCoverOpen !== nextProps.onCoverOpen) {
    return false;
  }
  if (prevProps.onCoverStop !== nextProps.onCoverStop) {
    return false;
  }
  if (prevProps.onCoverClose !== nextProps.onCoverClose) {
    return false;
  }
  if (!areWidgetEntitiesEqual(prevProps.liveEntity, nextProps.liveEntity)) {
    return false;
  }

  const kind = nextProps.widget.kind;
  if ((kind === 'climate' || kind === 'light') && prevProps.dashboardState !== nextProps.dashboardState) {
    return false;
  }
  if (kind === 'sensor') {
    if (!areWidgetEntitiesEqual(prevProps.sensorBatteryEntity, nextProps.sensorBatteryEntity)) {
      return false;
    }
    if (prevProps.value !== nextProps.value) {
      return false;
    }
    if (prevProps.sensorHistory !== nextProps.sensorHistory) {
      return false;
    }
  }
  if (kind === 'switch' && !areWidgetEntitiesEqual(prevProps.switchConsumptionEntity, nextProps.switchConsumptionEntity)) {
    return false;
  }
  if (kind === 'members' && prevProps.houseMembers !== nextProps.houseMembers) {
    return false;
  }

  return true;
}

export const WidgetCardRenderer = React.memo(
  WidgetCardRendererComponent,
  areWidgetCardRendererPropsEqual,
);

type SectionCardRendererProps = {
  section: DashboardSection;
  state: DashboardStateShape;
  compact?: boolean;
  isEditMode?: boolean;
  gridMetricsVersion?: GridMetricsVersion;
  onWeatherClick?: () => void;
  runningSceneId?: SceneKey | null;
  runningSceneStartedAt?: number | null;
  onAddScene?: (sceneId: SceneKey) => void;
  onSceneTrigger?: (sceneId: SceneKey) => void | Promise<boolean | void>;
};

export function SectionCardRenderer({
  section,
  state,
  compact = false,
  isEditMode = false,
  gridMetricsVersion,
  onWeatherClick,
  runningSceneId,
  runningSceneStartedAt,
  onAddScene,
  onSceneTrigger,
}: SectionCardRendererProps) {
  if (section.kind === 'greeting') {
    const showWeather = section.showWeather ?? false;
    if (showWeather) {
      return (
        <GreetingWeatherCard
          state={state}
          title={section.title}
          subtitle={section.subtitle}
          titleAuto={section.titleAuto}
          subtitleAuto={section.subtitleAuto}
          compact={compact}
          showDate={section.greetingShowDate ?? false}
          isEditMode={isEditMode}
          onWeatherClick={onWeatherClick}
          weatherUnit={section.weatherUnit}
          weatherSecondaryInfo={section.weatherSecondaryInfo}
          weatherShowCondition={section.weatherShowCondition}
          weatherShowPrecipitation={section.weatherShowPrecipitation}
          weatherShowWind={section.weatherShowWind}
          weatherConditionOverride={section.weatherCondition}
        />
      );
    }
    return (
      <GreetingCard
        state={state}
        title={section.title}
        subtitle={section.subtitle}
        titleAuto={section.titleAuto}
        subtitleAuto={section.subtitleAuto}
        compact={compact}
        showDate={section.greetingShowDate ?? false}
      />
    );
  }

  if (section.kind === 'weather') {
    return (
      <WeatherSkyCard
        weather={state.weather}
        unit={section.weatherUnit}
        forecastType={section.weatherForecastType}
        forecastDays={section.weatherForecastDays}
        secondaryInfo={section.weatherSecondaryInfo}
      />
    );
  }

  return (
    <GridV2ScenesCard
      title={section.title ?? 'Scenari'}
      showTitle={section.scenesShowTitle !== false}
      scenes={section.scenes ?? SCENES_CATALOG.slice(0, 4).map((scene) => scene.id)}
      sceneLabels={section.sceneLabels}
      sceneIcons={section.sceneIcons}
      framed={section.scenesShowBackground === true || section.scenesShowBorder === true}
      isEditMode={isEditMode}
      runningSceneId={runningSceneId}
      runningSceneStartedAt={runningSceneStartedAt}
      durationScope={section.id}
      onAddScene={onAddScene}
      onSceneTrigger={onSceneTrigger}
    />
  );
}

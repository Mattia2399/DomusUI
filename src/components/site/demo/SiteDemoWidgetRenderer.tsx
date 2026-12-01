import type { ComponentProps } from 'react';
import type { WidgetCardRenderer } from '../../widgets/CardRenderer';
import { LightCard } from '../../widgets/LightCard';
import { SwitchCard } from '../../widgets/SwitchCard';
import { ClimateCard } from '../../widgets/ClimateCard';
import { CameraCard } from '../../widgets/CameraCard';
import { MediaCard } from '../../widgets/MediaCard';
import { AlarmCard } from '../../widgets/AlarmCard';
import { VacuumCard } from '../../widgets/VacuumCard';
import { LockCard } from '../../widgets/LockCard';
import { CoverCard } from '../../widgets/CoverCard';
import { SensorCard } from '../../widgets/SensorCard';
import { resolveWidgetDisplayVariant } from '../../widgets/widgetDisplayVariant';

/** Closed adapter for the site's ten mock fixtures. Reuses the exact production
 * cards without importing the dashboard's complete renderer and v2 editor graph.
 * There is no implementation of geometry, permissions or HA services here.
 */
export function SiteDemoWidgetRenderer(p: ComponentProps<typeof WidgetCardRenderer>) {
  const w = p.widget;
  if (w.dataSource !== 'mock') throw new Error('The presentation accepts mock cards only.');
  const enabled = !p.isEditMode && p.isInteractive !== false;
  const common = { widget: w, isSelected: p.isSelected, isEditMode: p.isEditMode, onClick: p.onClick,
    liveEntity: p.liveEntity, gridBreakpoint: p.gridBreakpoint,
    displayVariant: resolveWidgetDisplayVariant({ kind: w.kind, breakpoint: p.gridBreakpoint,
      layout: w.layout, parentSectionId: w.parentSectionId }) };
  switch (w.kind) {
    case 'light': return <LightCard {...common} state={p.dashboardState} liveLightState={p.liveEntity}
      onBrightnessChange={enabled && p.onLightBrightnessChange ? v => p.onLightBrightnessChange?.(w, v) : undefined}
      onColorChange={enabled && p.onLightColorChange ? v => p.onLightColorChange?.(w, v) : undefined} />;
    case 'switch': return <SwitchCard {...common} consumptionEntity={p.switchConsumptionEntity}
      onToggleSwitch={enabled && p.onSwitchToggle ? () => p.onSwitchToggle?.(w) : undefined} />;
    case 'climate': return <ClimateCard {...common} state={p.dashboardState}
      onPowerToggle={enabled && p.onClimatePowerToggle ? () => p.onClimatePowerToggle?.(w) : undefined}
      onTemperatureChange={enabled && p.onClimateTargetTempChange ? v => p.onClimateTargetTempChange?.(w, v) : undefined}
      onModeChange={enabled && p.onClimateModeChange ? v => p.onClimateModeChange?.(w, v) : undefined}
      onFanModeChange={enabled && p.onClimateFanModeChange ? v => p.onClimateFanModeChange?.(w, v) : undefined} />;
    case 'camera': return <CameraCard {...common} />;
    case 'media': return <MediaCard {...common}
      onTogglePlayback={enabled && p.onMediaToggle ? () => p.onMediaToggle?.(w) : undefined}
      onPreviousTrack={enabled && p.onMediaPrevious ? () => p.onMediaPrevious?.(w) : undefined}
      onNextTrack={enabled && p.onMediaNext ? () => p.onMediaNext?.(w) : undefined}
      onSeek={enabled && p.onMediaSeek ? v => p.onMediaSeek?.(w, v) : undefined} />;
    case 'alarm': return <AlarmCard {...common}
      onQuickDisarm={enabled && p.onAlarmDisarm ? () => p.onAlarmDisarm?.(w) : undefined}
      onQuickArm={enabled && p.onAlarmArm ? v => p.onAlarmArm?.(w, v) : undefined} />;
    case 'vacuum': return <VacuumCard {...common}
      onStartPause={enabled && p.onVacuumStartPause ? () => p.onVacuumStartPause?.(w) : undefined}
      onStop={enabled && p.onVacuumStop ? () => p.onVacuumStop?.(w) : undefined}
      onReturnToBase={enabled && p.onVacuumReturnToBase ? () => p.onVacuumReturnToBase?.(w) : undefined} />;
    case 'lock': return <LockCard {...common}
      onToggleLock={enabled && p.onLockToggle ? () => p.onLockToggle?.(w) : undefined}
      onOpenDoor={enabled && p.onLockOpen ? () => p.onLockOpen?.(w) : undefined} />;
    case 'cover': return <CoverCard {...common}
      onOpenCover={enabled && p.onCoverOpen ? () => p.onCoverOpen?.(w) : undefined}
      onStopCover={enabled && p.onCoverStop ? () => p.onCoverStop?.(w) : undefined}
      onCloseCover={enabled && p.onCoverClose ? () => p.onCoverClose?.(w) : undefined}
      onPositionChange={enabled && p.onCoverPositionChange ? v => p.onCoverPositionChange?.(w, v) : undefined} />;
    case 'sensor': return <SensorCard {...common} value={p.value} sensorHistory={p.sensorHistory} />;
    default: throw new Error('Unsupported presentation card.');
  }
}

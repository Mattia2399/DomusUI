import React from 'react';
import type { LockPanelData } from '../settings/lockPanelTypes';
import { normalizeLockCardState, resolveLockLastChange, translateLockCardState } from '../widgets/lockCardModel';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Home,
  X,
} from 'lucide-react';
import type { MediaPlayRequest } from '../settings/deviceContextTypes';
import { translateClimateStatus } from '../settings/climateControlLabels';
import GlassDropdown, { type GlassDropdownOption } from '../ui/GlassDropdown';
import { WidgetCardRenderer } from '../widgets/CardRenderer';
import {
  resolveWidgetDisplayVariant,
  type WidgetDisplayMetrics,
} from '../widgets/widgetDisplayVariant';
import {
  ALARM_CARD_CAPABILITY,
  CAMERA_CARD_CAPABILITY,
  CALENDAR_CARD_CAPABILITY,
  CLIMATE_CARD_CAPABILITY,
  COVER_CARD_CAPABILITY,
  FAN_CARD_CAPABILITY,
  HUMIDIFIER_CARD_CAPABILITY,
  getCardCapability,
  gridV2FormatSpan,
  LIGHT_CARD_CAPABILITY,
  LOCK_CARD_CAPABILITY,
  MEDIA_CARD_CAPABILITY,
  resolveCardLayoutVariant,
  resolveGridV2EntityCapability,
  resolveGridV2PresetFormat,
  resolveNearestGridV2Format,
  SENSOR_CARD_CAPABILITY,
  SWITCH_CARD_CAPABILITY,
  VACUUM_CARD_CAPABILITY,
} from '../widgets/cardCapabilityRegistry';
import { resolveGridLightRuntimeMetrics, resolveGridMetrics, type GridMetricsVersion } from './gridEngine2/gridMetrics';
import type {
  CameraDeviceInfo,
  CameraHistoryEntry,
  CameraHistoryStatus,
  CameraPtzDirection,
  CameraRelatedEntityActionRequest,
  CameraRelatedEntityInfo,
} from '../settings/deviceContextTypes';
import type { ActiveDevice } from '../settings/types';
import type { VacuumRelatedEntityActionRequest } from '../settings/VacuumRelatedControl';
import type { VacuumDeviceInfo, VacuumMappedArea, VacuumRelatedEntityInfo } from '../widgets/vacuumDeviceModel';
import type { MockEntityState, MockEntityStateMap } from '../../types/ha';
import type { DashboardStateShape } from '../../hooks/useDashboardState';
import { filterEntityIdsForWidgetKind, type HaEntityRegistryEntry } from '../../services/haRegistryPresentation';
import type { HaArea } from '../../hooks/useHaLiveConnection';
import type {
  DashboardSection,
  Widget,
  WidgetKind,
} from '../../types/dashboardModels';
import { FAVORITES_GRID_TITLE, ROOT_CANVAS_COLS } from '../../types/dashboardModels';
import type { DashboardAppearance } from '../../theme/dashboardTheme';
import { getGreetingDefaults } from '../widgets/GreetingCard';
import { GRID_ENGINE_COLS, GRID_ENGINE_GAP_PX, GRID_ENGINE_ROW_UNIT_PX } from './DashboardGrid';
import { resolveWidgetTypeLayoutSpan } from './dashboardBreakpointConfig';
import {
  CARD_SIZING_ENGINE,
  COVER_ADAPTIVE_SIZING_PROFILE,
  FAN_ADAPTIVE_SIZING_PROFILE,
  HUMIDIFIER_ADAPTIVE_SIZING_PROFILE,
  LIGHT_ADAPTIVE_SIZING_PROFILE,
  resolveCardPresetSizing,
} from './adaptiveCardSizing';
import type { CardSizingEngine } from '../../services/cardSizingEngine';
import type {
  DashboardGridBreakpoint,
  WidgetLayoutOverrides,
  WidgetTypeBreakpointLayoutOverride,
  WidgetTypeLayoutOverrides,
} from '../../types/widgetTypeLayout';
import type { AlarmActionAuthOptions } from '../../utils/alarmSecurityPolicy';
import { DASHBOARD_SIDEBAR_WIDTH_CLASS, DashboardEditEmptyState, DashboardSidebarSkeleton } from './DashboardSidebarPlaceholder';
import { GlassSheet } from '../ui/GlassSheet';
import { PanelSheet } from '../devices/panels/shell/PanelSheet';
import LazyLoadBoundary from '../common/LazyLoadBoundary';
import { GlassSkeleton } from '../ui/GlassSkeleton';
import { useI18n } from '../../i18n/I18nProvider';
import { translateBuilderDetail } from '../../i18n/builderDetailCopy';
import type { CalendarAgendaController } from '../../hooks/useCalendarAgenda';
import { onceLoaded } from '../common/onceLoaded';

const loadContextSidebar = onceLoaded(() =>
  import('../settings/ContextSidebar').then((module) => ({ default: module.ContextSidebar, preload: module.preloadHomePanelParts })),
);
const ContextSidebar = React.lazy(loadContextSidebar);
const PanelEditor = React.lazy(() => import('../panelEditor/PanelEditor'));
// The panel of a section, with the same head and tabs as the panel of a card (dashboard-modifica.html).
const SectionEditor = React.lazy(() => import('../panelEditor/SectionEditor'));
type SectionEditorProps = import('../panelEditor/SectionEditor').SectionEditorProps;

/** What a panel of the Home opens in, ready before the first tap. */
export const preloadDeviceContext = () => Promise.resolve(loadContextSidebar()).then((sidebar) => sidebar.preload());


const BUILDER_LABEL_CLASS = 'mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--ui-text-secondary)]';

type ContextSidebarActions = {
  toggleLamp: () => void;
  toggleSwitch: () => void;
  toggleFan: () => void;
  setFanPercentage: (percentage: number) => void;
  setFanPreset: (mode: string) => void;
  setFanOscillation: (oscillating: boolean) => void;
  setFanDirection: (direction: 'forward' | 'reverse') => void;
  toggleHumidifier: () => void;
  setHumidifierTargetHumidity: (humidity: number) => void;
  setHumidifierMode: (mode: string) => void;
  setLampBrightness: (value: number, options?: { transition?: number }) => void;
  setLampColorTemp: (kelvin: number, options?: { transition?: number }) => void;
  setLampHsColor: (hs: [number, number], options?: { transition?: number }) => void;
  setLampWhite: (value: number, options?: { transition?: number }) => void;
  setLampEffect: (effect: string, options?: { transition?: number }) => void;
  flashLamp: (mode: 'short' | 'long') => void;
  toggleClimatePower: () => void;
  decreaseClimateTarget: () => void;
  increaseClimateTarget: () => void;
  autoAdjustClimate: () => void;
  nudgeClimateCurrent: () => void;
  setClimateTargetTemp: (value: number) => void;
  setClimateTargetRange: (low: number, high: number) => void;
  setClimateMode: (mode: string) => void;
  setClimateFanMode: (mode: string) => void;
  setClimateTargetHumidity: (value: number) => void;
  setClimatePresetMode: (mode: string) => void;
  setClimateSwingMode: (mode: string) => void;
  setClimateSwingHorizontalMode: (mode: string) => void;
  toggleSpeakerPlayback: () => void;
  toggleSpeakerPower: () => void;
  previousSpeakerTrack: () => void;
  nextSpeakerTrack: () => void;
  seekSpeakerPosition: (position: number) => void;
  setSpeakerVolume: (value: number) => void;
  toggleSpeakerMute: () => void;
  toggleSpeakerShuffle: () => void;
  cycleSpeakerRepeatMode: () => void;
  stopSpeakerPlayback?: () => void;
  clearSpeakerPlaylist?: () => void;
  selectSpeakerSoundMode?: (soundMode: string) => void;
  playSpeakerMedia?: (request: MediaPlayRequest) => void;
  selectSpeakerOutputDevice: (deviceId: string) => void;
  toggleSpeakerGroupMember: (deviceId: string, shouldJoin: boolean) => void;
  disarmAlarm: (code?: string, options?: AlarmActionAuthOptions) => boolean | void | Promise<boolean | void>;
  armAlarmHome: (code?: string, options?: AlarmActionAuthOptions) => boolean | void | Promise<boolean | void>;
  armAlarmAway: (code?: string, options?: AlarmActionAuthOptions) => boolean | void | Promise<boolean | void>;
  armAlarmNight: (code?: string, options?: AlarmActionAuthOptions) => boolean | void | Promise<boolean | void>;
  armAlarmVacation: (code?: string, options?: AlarmActionAuthOptions) => boolean | void | Promise<boolean | void>;
  armAlarmCustomBypass: (code?: string, options?: AlarmActionAuthOptions) => boolean | void | Promise<boolean | void>;
  triggerAlarm: (code?: string, options?: AlarmActionAuthOptions) => boolean | void | Promise<boolean | void>;
  startVacuum: () => void;
  pauseVacuum: () => void;
  stopVacuum: () => void;
  returnVacuumToBase: () => void;
  locateVacuum: () => void;
  cleanVacuumSpot: () => void;
  cleanVacuumArea: (areaIds: string[]) => void;
  setVacuumFanSpeed: (fanSpeed: string) => void;
  sendVacuumCommand: (command: string, params?: unknown) => void;
  controlVacuumRelatedEntity?: (
    request: VacuumRelatedEntityActionRequest,
  ) => boolean | void | Promise<boolean | void>;
  lockDoor: (code?: string) => void;
  unlockDoor: (code?: string) => boolean | void;
  openDoor: (code?: string) => void;
  openCover: () => void;
  closeCover: () => void;
  stopCover: () => void;
  setCoverPosition: (position: number) => void;
  openCoverTilt: () => void;
  closeCoverTilt: () => void;
  stopCoverTilt: () => void;
  setCoverTiltPosition: (position: number) => void;
  moveCameraPtz: (direction: CameraPtzDirection) => void;
  stopCameraPtz: () => void;
  runCameraRelatedEntityAction?: (
    request: CameraRelatedEntityActionRequest,
  ) => boolean | void | Promise<boolean | void>;
};

const STACK_SECTION_MIN_COLUMNS = 2;
const GRID_LAYOUT_PREVIEW_MAX_ROWS = 6;
const GRID_ENGINE_ROOT_HORIZONTAL_PADDING: Record<DashboardGridBreakpoint, number> = {
  '2xl': 0,
  xl: 0,
  lg: 0,
  md: 0,
  sm: 0,
  xs: 2,
};


function findDropdownOption(options: GlassDropdownOption[], id: string | number) {
  return options.find((option) => option.id === String(id)) ?? options[0] ?? null;
}

function clampGridSpan(value: number, max: number) {
  return Math.max(1, Math.min(max, Math.round(value)));
}

function createLightLayoutOverride(
  width: number,
  collapsedHeight: number,
  options: { allowAutoExpand?: boolean; metricsVersion?: GridMetricsVersion } = {},
): WidgetTypeBreakpointLayoutOverride {
  const safeHeight = Math.max(1, Math.round(collapsedHeight));
  const lightMetrics = resolveGridLightRuntimeMetrics(options.metricsVersion);
  const canAutoExpand = options.allowAutoExpand !== false && safeHeight <= lightMetrics.hOff;
  if (!canAutoExpand) {
    return { w: width, h: safeHeight, hOff: safeHeight, hOn: safeHeight, autoExpand: false };
  }
  return { w: width, hOff: safeHeight, hOn: lightMetrics.hOn, autoExpand: true };
}

function resolveLightPresetTarget(
  variant: Parameters<typeof LIGHT_CARD_CAPABILITY.resolveVariantTarget>[0],
  {
    activeGridBreakpoint,
    activeGridWidth,
    cardSizingEngine,
    cols,
    isInsideStack,
  }: {
    activeGridBreakpoint: DashboardGridBreakpoint;
    activeGridWidth: number;
    cardSizingEngine: CardSizingEngine;
    cols: number;
    isInsideStack: boolean;
  },
) {
  const legacy = LIGHT_CARD_CAPABILITY.resolveVariantTarget(variant, {
    cols,
    breakpoint: activeGridBreakpoint,
    isInsideStack,
  });
  return resolveCardPresetSizing({
    kind: 'light',
    preset: variant,
    engine: cardSizingEngine,
    profile: LIGHT_ADAPTIVE_SIZING_PROFILE,
    legacy,
    isInsideStack,
    breakpoint: activeGridBreakpoint,
    geometry: {
      containerWidth: activeGridWidth,
      cols,
      columnGap: GRID_ENGINE_GAP_PX,
      rowHeight: GRID_ENGINE_ROW_UNIT_PX,
      rowGap: GRID_ENGINE_GAP_PX,
      horizontalPadding: GRID_ENGINE_ROOT_HORIZONTAL_PADDING[activeGridBreakpoint] ?? 0,
      maxCols: cols,
    },
  });
}

function resolveCoverPresetTarget(
  variant: Parameters<typeof COVER_CARD_CAPABILITY.resolveVariantTarget>[0],
  {
    activeGridBreakpoint,
    activeGridWidth,
    cardSizingEngine,
    cols,
    isInsideStack,
  }: {
    activeGridBreakpoint: DashboardGridBreakpoint;
    activeGridWidth: number;
    cardSizingEngine: CardSizingEngine;
    cols: number;
    isInsideStack: boolean;
  },
) {
  const legacy = COVER_CARD_CAPABILITY.resolveVariantTarget(variant, {
    cols,
    breakpoint: activeGridBreakpoint,
    isInsideStack,
  });
  return resolveCardPresetSizing({
    kind: 'cover',
    preset: variant,
    engine: cardSizingEngine,
    profile: COVER_ADAPTIVE_SIZING_PROFILE,
    legacy,
    isInsideStack,
    breakpoint: activeGridBreakpoint,
    geometry: {
      containerWidth: activeGridWidth,
      cols,
      columnGap: GRID_ENGINE_GAP_PX,
      rowHeight: GRID_ENGINE_ROW_UNIT_PX,
      rowGap: GRID_ENGINE_GAP_PX,
      horizontalPadding: GRID_ENGINE_ROOT_HORIZONTAL_PADDING[activeGridBreakpoint] ?? 0,
      maxCols: cols,
    },
  });
}

function resolveFanPresetTarget(
  variant: Parameters<typeof FAN_CARD_CAPABILITY.resolveVariantTarget>[0],
  {
    activeGridBreakpoint,
    activeGridWidth,
    cardSizingEngine,
    cols,
    isInsideStack,
  }: {
    activeGridBreakpoint: DashboardGridBreakpoint;
    activeGridWidth: number;
    cardSizingEngine: CardSizingEngine;
    cols: number;
    isInsideStack: boolean;
  },
) {
  const legacy = FAN_CARD_CAPABILITY.resolveVariantTarget(variant, {
    cols,
    breakpoint: activeGridBreakpoint,
    isInsideStack,
  });
  return resolveCardPresetSizing({
    kind: 'fan',
    preset: variant,
    engine: cardSizingEngine,
    profile: FAN_ADAPTIVE_SIZING_PROFILE,
    legacy,
    isInsideStack,
    breakpoint: activeGridBreakpoint,
    geometry: {
      containerWidth: activeGridWidth,
      cols,
      columnGap: GRID_ENGINE_GAP_PX,
      rowHeight: GRID_ENGINE_ROW_UNIT_PX,
      rowGap: GRID_ENGINE_GAP_PX,
      horizontalPadding: GRID_ENGINE_ROOT_HORIZONTAL_PADDING[activeGridBreakpoint] ?? 0,
      maxCols: cols,
    },
  });
}

function resolveHumidifierPresetTarget(
  variant: Parameters<typeof HUMIDIFIER_CARD_CAPABILITY.resolveVariantTarget>[0],
  {
    activeGridBreakpoint,
    activeGridWidth,
    cardSizingEngine,
    cols,
    isInsideStack,
  }: {
    activeGridBreakpoint: DashboardGridBreakpoint;
    activeGridWidth: number;
    cardSizingEngine: CardSizingEngine;
    cols: number;
    isInsideStack: boolean;
  },
) {
  const legacy = HUMIDIFIER_CARD_CAPABILITY.resolveVariantTarget(variant, {
    cols,
    breakpoint: activeGridBreakpoint,
    isInsideStack,
  });
  return resolveCardPresetSizing({
    kind: 'humidifier',
    preset: variant,
    engine: cardSizingEngine,
    profile: HUMIDIFIER_ADAPTIVE_SIZING_PROFILE,
    legacy,
    isInsideStack,
    breakpoint: activeGridBreakpoint,
    geometry: {
      containerWidth: activeGridWidth,
      cols,
      columnGap: GRID_ENGINE_GAP_PX,
      rowHeight: GRID_ENGINE_ROW_UNIT_PX,
      rowGap: GRID_ENGINE_GAP_PX,
      horizontalPadding: GRID_ENGINE_ROOT_HORIZONTAL_PADDING[activeGridBreakpoint] ?? 0,
      maxCols: cols,
    },
  });
}

function toFiniteNumber(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

type RightSidebarManagerProps = {
  isEditMode: boolean;
  commandsEnabled?: boolean;
  isCompactViewport?: boolean;
  /**
   * Where the panel opens (dashboard-modifica.html): a sheet from the bottom on a phone, a window in
   * the middle on a tablet, the column at the right from 1024 px. Without it: sheet when compact, else column.
   */
  presentation?: 'sheet' | 'window' | 'column';
  /** "Aggiungi una card" in the empty column while editing. */
  onOpenCatalog?: () => void;
  /**
   * "Aggiungi" while it is open: shown in the same sheet, window or column as the panel of a card
   * (dashboard-modifica.html, point 9), in place of it; closing the surface closes it.
   */
  addPanel?: { content: React.ReactNode; title: string; onClose: () => void };
  /** On a phone: what is selected stays on the canvas, its settings closed. */
  compactEditSheetHeld?: boolean;
  theme?: DashboardAppearance;
  activeDevice: ActiveDevice | null;
  homeWidgets?: readonly Widget[];
  onCallService?: (domain: string, service: string, data: Record<string, unknown>) => unknown;
  onCloseContextSidebar: () => void;
  state: DashboardStateShape;
  camera: {
    name: string;
    status?: string;
    entityId?: string;
    streamUrl?: string;
    snapshotUrl?: string;
    isOffline?: boolean;
    supportsPtz?: boolean;
    deviceInfo?: CameraDeviceInfo;
    relatedEntities?: CameraRelatedEntityInfo[];
    rawAttributes?: Record<string, unknown>;
    historyEntries?: CameraHistoryEntry[];
    historyStatus?: CameraHistoryStatus;
    historyError?: string;
    onRefreshHistory?: () => void;
  };
  alarm: {
    name: string;
    state: string;
    status?: string;
    codeArmRequired?: boolean;
    unlockCode?: string;
    localExtraCode?: string;
    requireAuthToDisarm?: boolean;
    changedBy?: string;
    activityLogLimit?: number;
    activityLogHours?: number;
    activityTimeline?: Array<{
      id: string;
      text: string;
    }>;
    activityTimelineStatus?: 'idle' | 'loading' | 'available' | 'empty' | 'unavailable' | 'offline';
    supportedFeatures?: number;
    rawAttributes?: Record<string, unknown>;
  };
  vacuum: {
    name: string;
    state: string;
    status?: string;
    batteryLevel?: number;
    cleanedArea?: number;
    cleanedAreaUnit?: string;
    cleaningMinutes?: number;
    fanSpeed?: string;
    fanSpeedList?: string[];
    mapUrl?: string;
    supportedFeatures?: number;
    supportsStart?: boolean;
    supportsPause?: boolean;
    supportsStop?: boolean;
    supportsReturnToBase?: boolean;
    supportsLocate?: boolean;
    supportsCleanSpot?: boolean;
    supportsCleanArea?: boolean;
    supportsFanSpeed?: boolean;
    supportsMap?: boolean;
    supportsSendCommand?: boolean;
    deviceInfo?: VacuumDeviceInfo;
    relatedEntities?: VacuumRelatedEntityInfo[];
    rawAttributes?: Record<string, unknown>;
  };
  lock: LockPanelData;
  cover: {
    name: string;
    state: string;
    status?: string;
    position?: number;
    tiltPosition?: number;
    supportedFeatures?: number;
    supportsOpen?: boolean;
    supportsClose?: boolean;
    supportsStop?: boolean;
    supportsSetPosition?: boolean;
    supportsOpenTilt?: boolean;
    supportsCloseTilt?: boolean;
    supportsSetTiltPosition?: boolean;
    supportsStopTilt?: boolean;
    rawAttributes?: Record<string, unknown>;
  };
  calendarAgenda: CalendarAgendaController;
  vacuumAreas?: VacuumMappedArea[];
  actions: ContextSidebarActions;
  onAuthorizeAlarmDeviceAuth?: (label: string) => Promise<boolean>;
  onToggleMicroWidget?: (entityId: string, nextActive: boolean) => void;
  onSetMicroSliderValue?: (entityId: string, value: number) => void;
  onNavigateMicroWidgetPage?: (path: string) => void;
  microChartHistoryByEntity?: Record<string, number[]>;
  onUpdateUserName: (name: string) => void;
  selectedWidget: Widget | null;
  selectedWidgetDisplayMetrics?: WidgetDisplayMetrics | null;
  selectedWidgetActiveLayout?: { w: number; h: number } | null;
  selectedSection: DashboardSection | null;
  weatherConfig: DashboardSection | null;
  activeGridBreakpoint: DashboardGridBreakpoint;
  activeGridWidth?: number;
  /** v2 sizes every preset and manual pick to a card format (U/W/X). */
  gridMetricsVersion?: GridMetricsVersion;
  cardSizingEngine?: CardSizingEngine;
  showCardSizingEngineControl?: boolean;
  onCardSizingEngineChange?: (value: CardSizingEngine) => void;
  widgetTypeLayoutOverrides?: WidgetTypeLayoutOverrides;
  widgetLayoutOverrides?: WidgetLayoutOverrides;
  entityOptions: Record<WidgetKind, string[]>;
  haEntityIds?: string[];
  /** For the edit mode: the entities of the same device and of the same room come first. */
  entityRegistry?: readonly HaEntityRegistryEntry[];
  haAreas?: readonly HaArea[];
  haConnected?: boolean;
  haStates?: MockEntityStateMap;
  onUpdateWidget: (id: string, updater: (widget: Widget) => Widget) => void;
  onUpdateWidgetTypeLayoutOverride: (
    kind: WidgetKind,
    breakpoint: DashboardGridBreakpoint,
    nextOverride: WidgetTypeBreakpointLayoutOverride | null,
  ) => void;
  onUpdateWidgetLayoutOverride: (
    widgetId: string,
    breakpoint: DashboardGridBreakpoint,
    nextOverride: WidgetTypeBreakpointLayoutOverride | null,
  ) => void;
  onUpdateSection: (id: string, updater: (section: DashboardSection) => DashboardSection) => void;
  /** The size of the selected Meteo card on this screen, on a v2 Home. */
  weatherSize?: SectionEditorProps['weatherSize'];
  onRemoveSelectedWidget: () => void;
  onRemoveSection: (id: string) => void;
};



function resolveEntityStateById(haStates: MockEntityStateMap, entityId: string | undefined) {
  const normalizedEntityId = (entityId ?? '').trim();
  if (!normalizedEntityId) {
    return undefined;
  }
  return haStates[normalizedEntityId] ?? haStates[normalizedEntityId.toLowerCase()];
}

function resolveEntityHistoryById(historyMap: Record<string, number[]>, entityId: string | undefined) {
  const normalizedEntityId = (entityId ?? '').trim();
  if (!normalizedEntityId) {
    return undefined;
  }
  return historyMap[normalizedEntityId] ?? historyMap[normalizedEntityId.toLowerCase()];
}






export function RightSidebarManager({
  isEditMode,
  commandsEnabled = true,
  isCompactViewport = false,
  presentation,
  onOpenCatalog,
  addPanel,
  compactEditSheetHeld = false,
  theme = 'dark',
  activeDevice,
  onCloseContextSidebar,
  state,
  camera,
  alarm,
  vacuum,
  lock,
  cover,
  calendarAgenda,
  vacuumAreas = [],
  actions,
  onAuthorizeAlarmDeviceAuth,
  onToggleMicroWidget,
  onSetMicroSliderValue,
  onNavigateMicroWidgetPage,
  microChartHistoryByEntity = {},
  homeWidgets,
  onCallService,
  onUpdateUserName,
  selectedWidget,
  selectedWidgetDisplayMetrics = null,
  selectedWidgetActiveLayout = null,
  selectedSection,
  weatherConfig,
  activeGridBreakpoint,
  activeGridWidth = 0,
  gridMetricsVersion,
  cardSizingEngine = CARD_SIZING_ENGINE,
  showCardSizingEngineControl = false,
  onCardSizingEngineChange,
  widgetTypeLayoutOverrides = {},
  widgetLayoutOverrides = {},
  entityOptions,
  haEntityIds = [],
  entityRegistry,
  haAreas,
  haConnected = false,
  haStates = {},
  onUpdateWidget,
  onUpdateWidgetTypeLayoutOverride,
  onUpdateWidgetLayoutOverride,
  onUpdateSection,
  weatherSize,
  onRemoveSelectedWidget,
  onRemoveSection,
}: RightSidebarManagerProps) {
  const { locale, t } = useI18n();
  const bt = (value: string) => translateBuilderDetail(locale, value);
  const sidebarWidthClass = DASHBOARD_SIDEBAR_WIDTH_CLASS;
  const [isContextSheetDragging, setIsContextSheetDragging] = React.useState(false);
  const [contextSheetDragOffset, setContextSheetDragOffset] = React.useState(0);
  const [layoutApplyScope, setLayoutApplyScope] = React.useState<'widget' | 'type'>('widget');
  const hasEditSelection = Boolean(selectedWidget || selectedSection);
  const contextSheetStartYRef = React.useRef<number | null>(null);
  const contextSheetPointerIdRef = React.useRef<number | null>(null);
  const contextSheetDragOffsetRef = React.useRef(0);
  const CONTEXT_SHEET_CLOSE_THRESHOLD_PX = 88;
  const shape = presentation ?? (isCompactViewport ? 'sheet' : 'column');
  const shouldShowCompactContextSheet = !isEditMode && shape === 'sheet' && Boolean(activeDevice);
  const shouldShowCompactEditSheet = isEditMode && shape === 'sheet' && (Boolean(addPanel) || (hasEditSelection && !compactEditSheetHeld));
  // What closes the sheet or the window: "Aggiungi" when it is open, otherwise the panel of the card.
  const closeEditSurface = addPanel ? addPanel.onClose : onCloseContextSidebar;
  const shouldShowAnyCompactSheet = shouldShowCompactContextSheet || shouldShowCompactEditSheet;


  React.useEffect(() => {
    setLayoutApplyScope('widget');
  }, [activeGridBreakpoint, selectedWidget?.id]);

  const resetContextSheetDrag = React.useCallback(() => {
    setIsContextSheetDragging(false);
    setContextSheetDragOffset(0);
    contextSheetStartYRef.current = null;
    contextSheetPointerIdRef.current = null;
    contextSheetDragOffsetRef.current = 0;
  }, []);

  const handleContextSheetDragStart = React.useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    contextSheetStartYRef.current = event.clientY;
    contextSheetPointerIdRef.current = event.pointerId;
    contextSheetDragOffsetRef.current = 0;
    setContextSheetDragOffset(0);
    setIsContextSheetDragging(true);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }, []);

  const handleContextSheetDragMove = React.useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (contextSheetPointerIdRef.current !== event.pointerId || contextSheetStartYRef.current === null) {
      return;
    }
    const nextOffset = Math.max(0, event.clientY - contextSheetStartYRef.current);
    contextSheetDragOffsetRef.current = nextOffset;
    setContextSheetDragOffset(nextOffset);
  }, []);

  const finishContextSheetDrag = React.useCallback(
    (event?: React.PointerEvent<HTMLDivElement>) => {
      if (event && contextSheetPointerIdRef.current !== event.pointerId) {
        return;
      }
      if (event) {
        try {
          event.currentTarget.releasePointerCapture?.(event.pointerId);
        } catch {
          // no-op: some browsers throw if capture was already released
        }
      }
      const shouldClose = contextSheetDragOffsetRef.current >= CONTEXT_SHEET_CLOSE_THRESHOLD_PX;
      if (shouldClose) {
        closeEditSurface();
      }
      resetContextSheetDrag();
    },
    [closeEditSurface, resetContextSheetDrag],
  );
  React.useEffect(() => {
    if (!shouldShowAnyCompactSheet) {
      resetContextSheetDrag();
    }
  }, [resetContextSheetDrag, shouldShowAnyCompactSheet]);

  const isGridV2Metrics = gridMetricsVersion === 'v2';
  const selectedLightMetrics = resolveGridLightRuntimeMetrics(gridMetricsVersion);
  const selectedWidgetEntityCapability = React.useMemo(() => {
    if (!selectedWidget) return 'default' as const;
    const entity = resolveEntityStateById(haStates, selectedWidget.entityId);
    return resolveGridV2EntityCapability({
      kind: selectedWidget.kind,
      entityId: selectedWidget.entityId,
      state: entity?.state,
      rawAttributes: entity?.rawAttributes,
      entity,
    });
  }, [haStates, selectedWidget]);
  const canSelectedLightGrow = !isGridV2Metrics || selectedWidgetEntityCapability !== 'light-on-off';
  // With v2 metrics every size the panel applies is one of the card's formats.
  const snapGridV2Selection = React.useCallback((nextW: number, nextH: number) => {
    if (!isGridV2Metrics || !selectedWidget) return { w: nextW, h: nextH };
    return resolveNearestGridV2Format({
      kind: selectedWidget.kind,
      breakpoint: activeGridBreakpoint,
      width: nextW,
      height: nextH,
      entityCapability: selectedWidgetEntityCapability,
    }).span;
  }, [activeGridBreakpoint, isGridV2Metrics, selectedWidget, selectedWidgetEntityCapability]);

  const applyWidgetTypeLayoutSelection = React.useCallback(
    (requestedW: number, requestedH: number) => {
      if (!selectedWidget) {
        return;
      }
      const { w: nextW, h: nextH } = snapGridV2Selection(requestedW, requestedH);
      const layoutCols = Math.max(1, Math.round(GRID_ENGINE_COLS[activeGridBreakpoint] ?? 1));
      const minimumW = selectedWidget.kind === 'cover' && activeGridBreakpoint !== 'xs' && activeGridBreakpoint !== 'sm'
        ? Math.min(layoutCols, 2)
        : 1;
      const safeW = Math.max(minimumW, clampGridSpan(nextW, layoutCols));
      const safeH = clampGridSpan(nextH, GRID_LAYOUT_PREVIEW_MAX_ROWS);
      const lightWidgetOverride = widgetLayoutOverrides[selectedWidget.id]?.[activeGridBreakpoint];
      const lightTypeOverride = widgetTypeLayoutOverrides.light?.[activeGridBreakpoint];
      const lightAutoExpand = lightWidgetOverride?.autoExpand ?? lightTypeOverride?.autoExpand ?? true;
      const nextOverride =
        selectedWidget.kind === 'light'
          ? createLightLayoutOverride(safeW, safeH, {
              allowAutoExpand: lightAutoExpand && canSelectedLightGrow,
              metricsVersion: gridMetricsVersion,
            })
          : {
              w: safeW,
              h: safeH,
            };

      if (layoutApplyScope === 'widget') {
        onUpdateWidgetLayoutOverride(selectedWidget.id, activeGridBreakpoint, nextOverride);
        return;
      }

      onUpdateWidgetTypeLayoutOverride(selectedWidget.kind, activeGridBreakpoint, nextOverride);
    },
    [
      activeGridBreakpoint,
      canSelectedLightGrow,
      gridMetricsVersion,
      layoutApplyScope,
      onUpdateWidgetLayoutOverride,
      onUpdateWidgetTypeLayoutOverride,
      selectedWidget,
      snapGridV2Selection,
      widgetLayoutOverrides,
      widgetTypeLayoutOverrides,
    ],
  );


  const contextDeviceTitle = activeDevice?.name?.trim() || t('builder.device');
  const contextSwitchEntity =
    activeDevice?.type === 'switch'
      ? resolveEntityStateById(haStates, activeDevice.switchEntityId)
      : undefined;
  const contextSwitchState =
    typeof contextSwitchEntity?.toggleOn === 'boolean'
      ? contextSwitchEntity.toggleOn
        ? 'on'
        : 'off'
      : String(contextSwitchEntity?.stateLabel ?? contextSwitchEntity?.state ?? '').trim().toLowerCase();
  const contextDeviceSubtitle =
    activeDevice?.type === 'lock'
      ? normalizeLockCardState(lock.state) === 'unavailable'
        ? t('controls.lock.unreachable')
        : resolveLockLastChange(lock, locale) ?? translateLockCardState(normalizeLockCardState(lock.state), locale)
      : activeDevice?.type === 'climate'
      ? translateClimateStatus(
          state.climate.status ?? state.climate.hvacAction ?? state.climate.mode,
          state.climate.mode,
        )
      : activeDevice?.type === 'switch' && contextSwitchState
        ? contextSwitchState === 'on'
          ? t('builder.on')
          : contextSwitchState === 'off'
            ? t('builder.off')
            : contextSwitchState === 'unavailable'
              ? t('builder.unavailable')
              : activeDevice.status ?? t('builder.unknownState')
      : typeof activeDevice?.status === 'string' && activeDevice.status.trim().length > 0
        ? activeDevice.status.trim()
        : t('builder.deviceControls');
  const activeDeviceForPanel = activeDevice?.type === 'sensor' && activeDevice.sensorEntityId?.startsWith('binary_sensor.')
    ? {
        ...activeDevice,
        sensorRawState: !haConnected && activeDevice.sensorDataSource !== 'mock'
          ? 'unavailable'
          : haStates[activeDevice.sensorEntityId]?.state ?? activeDevice.sensorRawState,
        sensorDeviceClass: typeof haStates[activeDevice.sensorEntityId]?.rawAttributes?.device_class === 'string'
          ? haStates[activeDevice.sensorEntityId].rawAttributes?.device_class as string
          : activeDevice.sensorDeviceClass,
      }
    : activeDevice;
  const contextSidebarFallback = <DashboardSidebarSkeleton />;
  const contextSidebarPanel = (
    <LazyLoadBoundary
      fallback={contextSidebarFallback}
      mode="section"
      resetKey={activeDeviceForPanel?.id}
    >
      <ContextSidebar
        activeDevice={activeDeviceForPanel}
        isEditMode={isEditMode}
        onClose={onCloseContextSidebar}
        externalScrollContainer
        haStates={haStates}
        microChartHistoryByEntity={microChartHistoryByEntity}
        homeWidgets={homeWidgets}
        onCallService={onCallService}
        lamp={state.lamp}
        climate={state.climate}
        camera={camera}
        speaker={state.speaker}
        vacuum={vacuum}
        vacuumAreas={vacuumAreas}
        weather={state.weather}
        alarm={alarm}
        lock={lock}
        cover={cover}
        calendarAgenda={calendarAgenda}
        weatherConfig={
          weatherConfig
            ? {
                unit: weatherConfig.weatherUnit,
                forecastType: weatherConfig.weatherForecastType,
                forecastDays: weatherConfig.weatherForecastDays,
                forecastDensity: weatherConfig.weatherForecastDensity,
                conditionOverride: weatherConfig.weatherCondition,
                showPrecipitation: weatherConfig.weatherShowPrecipitation,
                showWind: weatherConfig.weatherShowWind,
              }
            : undefined
        }
        actions={actions}
        commandsEnabled={commandsEnabled}
        onAuthorizeAlarmDeviceAuth={onAuthorizeAlarmDeviceAuth}
        onToggleMicroWidget={onToggleMicroWidget}
        onSetMicroSliderValue={onSetMicroSliderValue}
        onNavigateMicroWidgetPage={onNavigateMicroWidgetPage}
      />
    </LazyLoadBoundary>
  );

  if (!isEditMode) {
    // A tablet: the details of the device in a window in the middle, with the panel's own head;
    // the page keeps its width.
    if (shape === 'window') {
      return (
        <GlassSheet
          layout="window"
          bare
          isOpen={Boolean(activeDevice)}
          onClose={onCloseContextSidebar}
          title={contextDeviceTitle}
          zIndex={188}
        >
          {contextSidebarPanel}
        </GlassSheet>
      );
    }
    if (shape === 'sheet') {
      return (
        <PanelSheet
          isOpen={Boolean(activeDevice)}
          onClose={onCloseContextSidebar}
          title={activeDevice?.name ?? ''}
          closeLabel={t('builder.closeContext')}
          zIndex={188}
          head={
                    <div data-context-sheet-header className="flex items-start justify-between gap-3 px-4 pt-3 pb-3 md:px-5 md:pt-5 md:pb-4">
                      <div className="min-w-0">
                        <h2 className="truncate text-xl font-semibold tracking-tight text-[color:var(--ui-text-primary)]">{contextDeviceTitle}</h2>
                        <p className="mt-1 text-sm text-[color:var(--ui-text-secondary)]">{contextDeviceSubtitle}</p>
                      </div>
                      <button
                        type="button"
                        onClick={onCloseContextSidebar}
                        className="glass-icon-button h-8 w-8"
                        aria-label={t('builder.closeDevice')}
                      >
                        <X size={16} />
                      </button>
                    </div>
          }
        >
          {contextSidebarPanel}
        </PanelSheet>
      );
    }

    return (
      <div className={`liquid-glass-panel ${sidebarWidthClass} overflow-hidden`}>
        <LazyLoadBoundary
          fallback={contextSidebarFallback}
          mode="section"
          resetKey={activeDeviceForPanel?.id}
        >
          <ContextSidebar
            activeDevice={activeDeviceForPanel}
            isEditMode={isEditMode}
            onClose={onCloseContextSidebar}
            haStates={haStates}
            microChartHistoryByEntity={microChartHistoryByEntity}
        homeWidgets={homeWidgets}
        onCallService={onCallService}
            lamp={state.lamp}
            climate={state.climate}
            camera={camera}
            speaker={state.speaker}
            vacuum={vacuum}
            vacuumAreas={vacuumAreas}
            weather={state.weather}
            alarm={alarm}
            lock={lock}
            cover={cover}
            calendarAgenda={calendarAgenda}
            weatherConfig={
              weatherConfig
                ? {
                    unit: weatherConfig.weatherUnit,
                    forecastType: weatherConfig.weatherForecastType,
                    forecastDays: weatherConfig.weatherForecastDays,
                    forecastDensity: weatherConfig.weatherForecastDensity,
                    conditionOverride: weatherConfig.weatherCondition,
                    showPrecipitation: weatherConfig.weatherShowPrecipitation,
                    showWind: weatherConfig.weatherShowWind,
                  }
                : undefined
            }
            actions={actions}
            commandsEnabled={commandsEnabled}
            onAuthorizeAlarmDeviceAuth={onAuthorizeAlarmDeviceAuth}
            onToggleMicroWidget={onToggleMicroWidget}
            onSetMicroSliderValue={onSetMicroSliderValue}
            onNavigateMicroWidgetPage={onNavigateMicroWidgetPage}
          />
        </LazyLoadBoundary>
      </div>
    );
  }

  const isPanelSection = selectedSection?.kind === 'greeting' || selectedSection?.kind === 'weather' || selectedSection?.kind === 'scenes';
  const greetingDefaults = selectedSection?.kind === 'greeting' ? getGreetingDefaults(state) : null;
  const isStackGridSection = selectedSection?.kind === 'stack-grid';
  const activeCanvasCols = Math.max(1, Math.round(GRID_ENGINE_COLS[activeGridBreakpoint] ?? 1));
  const stackColumnOptionMax = activeCanvasCols;
  const stackManualColumnOptions = Array.from({ length: stackColumnOptionMax - STACK_SECTION_MIN_COLUMNS + 1 }, (_, index) => {
    const option = STACK_SECTION_MIN_COLUMNS + index;
    return {
      id: String(option),
      name: `${option} ${bt('colonne')}`,
    };
  });
  const stackColumnsAutoMode = isStackGridSection && selectedSection?.stackColumnsMode !== 'manual';
  const stackCanvasColumnOptions = isStackGridSection
    ? [
        {
          id: 'auto',
          name: bt('Auto (da contenuto)'),
        },
        ...stackManualColumnOptions,
      ]
    : stackManualColumnOptions;
  const stackShowBackground = selectedSection?.stackShowBackground ?? true;
  const stackShowBorder = selectedSection?.stackShowBorder ?? true;
  const stackShowHeader = selectedSection?.stackShowHeader ?? true;
  const stackUseFavoritesGrid = selectedSection?.stackUseFavoritesGrid ?? false;
  const isFavoritesGridTitleLocked = isStackGridSection && stackUseFavoritesGrid;
  const stackCanvasColumns =
    selectedSection?.kind === 'stack-vertical' || !selectedSection
      ? 1
      : Math.max(
          STACK_SECTION_MIN_COLUMNS,
          Math.min(
            stackColumnOptionMax,
            Math.round(selectedSection.stackColumns ?? selectedSection.layout.w),
          ),
        );
  const stackCanvasColumnSelectionId =
    selectedSection?.kind === 'stack-vertical' || !selectedSection
      ? '1'
      : stackColumnsAutoMode
        ? 'auto'
        : String(stackCanvasColumns);
  const layoutEditorCols = activeCanvasCols;
  const selectedWidgetTypeLayoutSpan = selectedWidget
    ? resolveWidgetTypeLayoutSpan(selectedWidget.kind, activeGridBreakpoint, widgetTypeLayoutOverrides)
    : null;
  const selectedWidgetTypeStateLayoutSpan = selectedWidgetTypeLayoutSpan && selectedWidget?.kind === 'light'
    ? {
        ...selectedWidgetTypeLayoutSpan,
        h: selectedWidget.isOn
          ? selectedWidgetTypeLayoutSpan.hOn ?? selectedWidgetTypeLayoutSpan.h
          : selectedWidgetTypeLayoutSpan.hOff ?? selectedWidgetTypeLayoutSpan.h,
      }
    : selectedWidgetTypeLayoutSpan;
  const selectedWidgetTypeOverride = selectedWidget
    ? widgetTypeLayoutOverrides[selectedWidget.kind]?.[activeGridBreakpoint]
    : undefined;
  const selectedWidgetLayoutOverride = selectedWidget
    ? widgetLayoutOverrides[selectedWidget.id]?.[activeGridBreakpoint]
    : undefined;
  const selectedWidgetCurrentLayoutSpan = selectedWidget
    ? {
        w: selectedWidgetActiveLayout?.w ?? selectedWidget.layout.w,
        h: selectedWidgetActiveLayout?.h ?? selectedWidget.layout.h,
      }
    : null;
  const selectedWidgetOverrideHeight =
    selectedWidget && selectedWidgetLayoutOverride
      ? selectedWidget.kind === 'light'
        ? selectedWidget.isOn
          ? selectedWidgetLayoutOverride.hOn ?? selectedWidgetLayoutOverride.h
          : selectedWidgetLayoutOverride.hOff ?? selectedWidgetLayoutOverride.h
        : selectedWidgetLayoutOverride.h ?? selectedWidgetLayoutOverride.hOn ?? selectedWidgetLayoutOverride.hOff
      : undefined;
  const selectedWidgetOverrideLayoutSpan =
    selectedWidget && selectedWidgetLayoutOverride
      ? {
          w:
            selectedWidgetLayoutOverride.w ??
            selectedWidgetCurrentLayoutSpan?.w ??
            selectedWidgetTypeStateLayoutSpan?.w ??
            selectedWidget.layout.w,
          h:
            selectedWidgetOverrideHeight ??
            selectedWidgetCurrentLayoutSpan?.h ??
            selectedWidgetTypeStateLayoutSpan?.h ??
            selectedWidget.layout.h,
        }
      : null;
  const selectedWidgetLayoutSpan =
    selectedWidget && layoutApplyScope === 'widget'
      ? selectedWidgetOverrideLayoutSpan ?? selectedWidgetCurrentLayoutSpan ?? selectedWidgetTypeStateLayoutSpan
      : selectedWidgetTypeStateLayoutSpan;
  const layoutPickerMinimumWidth =
    selectedWidget?.kind === 'cover' && activeGridBreakpoint !== 'xs' && activeGridBreakpoint !== 'sm'
      ? Math.min(layoutEditorCols, 2)
      : 1;
  const layoutPickerWidth = Math.max(
    layoutPickerMinimumWidth,
    clampGridSpan(selectedWidgetLayoutSpan?.w ?? 1, layoutEditorCols),
  );
  const layoutPickerHeight = clampGridSpan(selectedWidgetLayoutSpan?.h ?? 1, GRID_LAYOUT_PREVIEW_MAX_ROWS);
  const selectedLightOffHeight = selectedWidget?.kind === 'light'
    ? clampGridSpan(
        layoutApplyScope === 'type'
          ? selectedWidgetTypeOverride?.hOff ?? selectedWidgetTypeOverride?.h ?? selectedWidgetTypeLayoutSpan?.hOff ?? 1
          : selectedWidgetLayoutOverride?.hOff ?? selectedWidgetLayoutOverride?.h ??
            selectedWidgetTypeOverride?.hOff ?? selectedWidgetTypeOverride?.h ?? selectedWidgetTypeLayoutSpan?.hOff ?? 1,
        GRID_LAYOUT_PREVIEW_MAX_ROWS,
      )
    : layoutPickerHeight;
  const selectedLightAutoExpand = selectedWidget?.kind === 'light'
    ? (layoutApplyScope === 'type'
      ? selectedWidgetTypeOverride?.autoExpand ?? true
      : selectedWidgetLayoutOverride?.autoExpand ?? selectedWidgetTypeOverride?.autoExpand ?? true) &&
        selectedLightOffHeight <= selectedLightMetrics.hOff &&
        canSelectedLightGrow
    : false;
  const canSelectedLightAutoExpand = selectedWidget?.kind === 'light' &&
    selectedLightOffHeight <= selectedLightMetrics.hOff &&
    canSelectedLightGrow;
  const applyLightVariantSelection = (requestedW: number, requestedOffH: number) => {
    if (selectedWidget?.kind !== 'light') return;
    const { w: nextW, h: collapsedH } = snapGridV2Selection(requestedW, requestedOffH);
    const safeW = clampGridSpan(nextW, layoutEditorCols);
    const safeOffH = clampGridSpan(collapsedH, GRID_LAYOUT_PREVIEW_MAX_ROWS);
    const nextOverride = createLightLayoutOverride(safeW, safeOffH, {
      allowAutoExpand: canSelectedLightGrow,
      metricsVersion: gridMetricsVersion,
    });
    if (layoutApplyScope === 'widget') {
      onUpdateWidgetLayoutOverride(selectedWidget.id, activeGridBreakpoint, nextOverride);
    } else {
      onUpdateWidgetTypeLayoutOverride('light', activeGridBreakpoint, nextOverride);
    }
  };
  const handleLightAutoExpandChange = (nextAutoExpand: boolean) => {
    if (selectedWidget?.kind !== 'light') return;
    const nextOverride = createLightLayoutOverride(layoutPickerWidth, selectedLightOffHeight, {
      allowAutoExpand: nextAutoExpand,
      metricsVersion: gridMetricsVersion,
    });
    if (layoutApplyScope === 'widget') {
      onUpdateWidgetLayoutOverride(selectedWidget.id, activeGridBreakpoint, nextOverride);
    } else {
      onUpdateWidgetTypeLayoutOverride('light', activeGridBreakpoint, nextOverride);
    }
  };
  const selectedWidgetDisplayVariant = selectedWidget
    ? resolveWidgetDisplayVariant({
        kind: selectedWidget.kind,
        breakpoint: activeGridBreakpoint,
        layout: {
          w: layoutPickerWidth,
          h: layoutPickerHeight,
        },
        parentSectionId: selectedWidget.parentSectionId,
      })
    : null;
  const selectedWidgetLayoutVariant =
    selectedWidget && selectedWidgetDisplayVariant
      ? resolveCardLayoutVariant(
          getCardCapability(selectedWidget.kind),
          selectedWidgetDisplayVariant,
        )
      : null;
  const sensorDisplayVariantOptions =
    selectedWidget?.kind === 'sensor'
      ? SENSOR_CARD_CAPABILITY.variants.map((option) => {
          const target = SENSOR_CARD_CAPABILITY.resolveVariantTarget(option.id, {
            cols: layoutEditorCols,
            breakpoint: activeGridBreakpoint,
            isInsideStack: Boolean(selectedWidget.parentSectionId),
          });
          const targetW = clampGridSpan(target.w, layoutEditorCols);
          const targetH = clampGridSpan(target.h, GRID_LAYOUT_PREVIEW_MAX_ROWS);
          const resolvedTargetVariant = resolveWidgetDisplayVariant({
            kind: selectedWidget.kind,
            breakpoint: activeGridBreakpoint,
            layout: { w: targetW, h: targetH },
            parentSectionId: selectedWidget.parentSectionId,
          });
          return {
            ...option,
            targetW,
            targetH,
            isActive: selectedWidgetLayoutVariant === option.id,
            isAvailable:
              resolveCardLayoutVariant(SENSOR_CARD_CAPABILITY, resolvedTargetVariant) ===
              option.id,
          };
        })
      : [];
  const selectedLightCollapsedVariant = selectedWidget?.kind === 'light'
    ? resolveWidgetDisplayVariant({
        kind: 'light',
        breakpoint: activeGridBreakpoint,
        layout: { w: layoutPickerWidth, h: selectedLightOffHeight },
        parentSectionId: selectedWidget.parentSectionId,
      })
    : null;
  const selectedLightCollapsedLayoutVariant = selectedLightCollapsedVariant
    ? resolveCardLayoutVariant(LIGHT_CARD_CAPABILITY, selectedLightCollapsedVariant)
    : null;
  const lightDisplayVariantOptions =
    selectedWidget?.kind === 'light'
      ? LIGHT_CARD_CAPABILITY.variants.map((option) => {
          const target = resolveLightPresetTarget(option.id, {
            activeGridBreakpoint,
            activeGridWidth,
            cardSizingEngine,
            cols: layoutEditorCols,
            isInsideStack: Boolean(selectedWidget.parentSectionId),
          });
          const targetW = clampGridSpan(target.w, layoutEditorCols);
          const targetH = clampGridSpan(target.h, GRID_LAYOUT_PREVIEW_MAX_ROWS);
          const expandedH = selectedLightAutoExpand
            ? clampGridSpan(targetH + 1, GRID_LAYOUT_PREVIEW_MAX_ROWS)
            : targetH;
          const resolvedTargetVariant = resolveWidgetDisplayVariant({
            kind: 'light',
            breakpoint: activeGridBreakpoint,
            layout: { w: targetW, h: targetH },
            parentSectionId: selectedWidget.parentSectionId,
          });
          return {
            ...option,
            targetW,
            targetH,
            expandedH,
            isActive: selectedLightCollapsedLayoutVariant === option.id,
            isAvailable:
              resolveCardLayoutVariant(LIGHT_CARD_CAPABILITY, resolvedTargetVariant) ===
              option.id,
          };
        })
      : [];
  const switchDisplayVariantOptions =
    selectedWidget?.kind === 'switch'
      ? SWITCH_CARD_CAPABILITY.variants.map((option) => {
          const target = SWITCH_CARD_CAPABILITY.resolveVariantTarget(option.id, {
            cols: layoutEditorCols,
            breakpoint: activeGridBreakpoint,
            isInsideStack: Boolean(selectedWidget.parentSectionId),
          });
          const targetW = clampGridSpan(target.w, layoutEditorCols);
          const targetH = clampGridSpan(target.h, GRID_LAYOUT_PREVIEW_MAX_ROWS);
          const resolvedTargetVariant = resolveWidgetDisplayVariant({
            kind: 'switch',
            breakpoint: activeGridBreakpoint,
            layout: { w: targetW, h: targetH },
            parentSectionId: selectedWidget.parentSectionId,
          });
          return {
            ...option,
            targetW,
            targetH,
            isActive: selectedWidgetLayoutVariant === option.id,
            isAvailable:
              resolveCardLayoutVariant(SWITCH_CARD_CAPABILITY, resolvedTargetVariant) ===
              option.id,
          };
        })
      : [];
  const fanDisplayVariantOptions =
    selectedWidget?.kind === 'fan'
      ? FAN_CARD_CAPABILITY.variants.map((option) => {
          const target = resolveFanPresetTarget(option.id, {
            activeGridBreakpoint,
            activeGridWidth,
            cardSizingEngine,
            cols: layoutEditorCols,
            isInsideStack: Boolean(selectedWidget.parentSectionId),
          });
          const targetW = clampGridSpan(target.w, layoutEditorCols);
          const targetH = clampGridSpan(target.h, GRID_LAYOUT_PREVIEW_MAX_ROWS);
          const resolvedTargetVariant = resolveWidgetDisplayVariant({
            kind: 'fan',
            breakpoint: activeGridBreakpoint,
            layout: { w: targetW, h: targetH },
            parentSectionId: selectedWidget.parentSectionId,
          });
          return {
            ...option,
            targetW,
            targetH,
            isActive: selectedWidgetLayoutVariant === option.id,
            isAvailable: resolveCardLayoutVariant(FAN_CARD_CAPABILITY, resolvedTargetVariant) === option.id,
          };
        })
      : [];
  const humidifierDisplayVariantOptions =
    selectedWidget?.kind === 'humidifier'
      ? HUMIDIFIER_CARD_CAPABILITY.variants.map((option) => {
          const target = resolveHumidifierPresetTarget(option.id, {
            activeGridBreakpoint,
            activeGridWidth,
            cardSizingEngine,
            cols: layoutEditorCols,
            isInsideStack: Boolean(selectedWidget.parentSectionId),
          });
          const targetW = clampGridSpan(target.w, layoutEditorCols);
          const targetH = clampGridSpan(target.h, GRID_LAYOUT_PREVIEW_MAX_ROWS);
          const resolvedTargetVariant = resolveWidgetDisplayVariant({
            kind: 'humidifier',
            breakpoint: activeGridBreakpoint,
            layout: { w: targetW, h: targetH },
            parentSectionId: selectedWidget.parentSectionId,
          });
          return {
            ...option,
            targetW,
            targetH,
            isActive: selectedWidgetLayoutVariant === option.id,
            isAvailable: resolveCardLayoutVariant(HUMIDIFIER_CARD_CAPABILITY, resolvedTargetVariant) === option.id,
          };
        })
      : [];
  const climateDisplayVariantOptions =
    selectedWidget?.kind === 'climate'
      ? CLIMATE_CARD_CAPABILITY.variants.map((option) => {
          const target = CLIMATE_CARD_CAPABILITY.resolveVariantTarget(option.id, {
            cols: layoutEditorCols,
            breakpoint: activeGridBreakpoint,
            isInsideStack: Boolean(selectedWidget.parentSectionId),
          });
          const targetW = clampGridSpan(target.w, layoutEditorCols);
          const targetH = clampGridSpan(target.h, GRID_LAYOUT_PREVIEW_MAX_ROWS);
          const resolvedTargetVariant = resolveWidgetDisplayVariant({
            kind: 'climate',
            breakpoint: activeGridBreakpoint,
            layout: { w: targetW, h: targetH },
            parentSectionId: selectedWidget.parentSectionId,
          });
          return {
            ...option,
            targetW,
            targetH,
            isActive: selectedWidgetLayoutVariant === option.id,
            isAvailable:
              resolveCardLayoutVariant(CLIMATE_CARD_CAPABILITY, resolvedTargetVariant) ===
              option.id,
          };
        })
      : [];
  const alarmDisplayVariantOptions =
    selectedWidget?.kind === 'alarm'
      ? ALARM_CARD_CAPABILITY.variants.map((option) => {
          const target = ALARM_CARD_CAPABILITY.resolveVariantTarget(option.id, {
            cols: layoutEditorCols,
            breakpoint: activeGridBreakpoint,
            isInsideStack: Boolean(selectedWidget.parentSectionId),
          });
          const targetW = clampGridSpan(target.w, layoutEditorCols);
          const targetH = clampGridSpan(target.h, GRID_LAYOUT_PREVIEW_MAX_ROWS);
          const resolvedTargetVariant = resolveWidgetDisplayVariant({
            kind: 'alarm',
            breakpoint: activeGridBreakpoint,
            layout: { w: targetW, h: targetH },
            parentSectionId: selectedWidget.parentSectionId,
          });
          return {
            ...option,
            targetW,
            targetH,
            isActive: selectedWidgetLayoutVariant === option.id,
            isAvailable:
              resolveCardLayoutVariant(ALARM_CARD_CAPABILITY, resolvedTargetVariant) ===
              option.id,
          };
        })
      : [];
  const lockDisplayVariantOptions =
    selectedWidget?.kind === 'lock'
      ? LOCK_CARD_CAPABILITY.variants.map((option) => {
          const target = LOCK_CARD_CAPABILITY.resolveVariantTarget(option.id, {
            cols: layoutEditorCols,
            breakpoint: activeGridBreakpoint,
            isInsideStack: Boolean(selectedWidget.parentSectionId),
          });
          const targetW = clampGridSpan(target.w, layoutEditorCols);
          const targetH = clampGridSpan(target.h, GRID_LAYOUT_PREVIEW_MAX_ROWS);
          const resolvedTargetVariant = resolveWidgetDisplayVariant({
            kind: 'lock',
            breakpoint: activeGridBreakpoint,
            layout: { w: targetW, h: targetH },
            parentSectionId: selectedWidget.parentSectionId,
          });
          return {
            ...option,
            targetW,
            targetH,
            isActive: selectedWidgetLayoutVariant === option.id,
            isAvailable:
              resolveCardLayoutVariant(LOCK_CARD_CAPABILITY, resolvedTargetVariant) ===
              option.id,
          };
        })
      : [];
  const coverDisplayVariantOptions =
    selectedWidget?.kind === 'cover'
      ? COVER_CARD_CAPABILITY.variants.map((option) => {
          const target = resolveCoverPresetTarget(option.id, {
            activeGridBreakpoint,
            activeGridWidth,
            cardSizingEngine,
            cols: layoutEditorCols,
            isInsideStack: Boolean(selectedWidget.parentSectionId),
          });
          const targetW = clampGridSpan(target.w, layoutEditorCols);
          const targetH = clampGridSpan(target.h, GRID_LAYOUT_PREVIEW_MAX_ROWS);
          const resolvedTargetVariant = resolveWidgetDisplayVariant({
            kind: 'cover',
            breakpoint: activeGridBreakpoint,
            layout: { w: targetW, h: targetH },
            parentSectionId: selectedWidget.parentSectionId,
          });
          return {
            ...option,
            targetW,
            targetH,
            isActive: selectedWidgetLayoutVariant === option.id,
            isAvailable:
              resolveCardLayoutVariant(COVER_CARD_CAPABILITY, resolvedTargetVariant) ===
              option.id,
          };
        })
      : [];
  const mediaDisplayVariantOptions =
    selectedWidget?.kind === 'media'
      ? MEDIA_CARD_CAPABILITY.variants.map((option) => {
          const target = MEDIA_CARD_CAPABILITY.resolveVariantTarget(option.id, {
            cols: layoutEditorCols,
            breakpoint: activeGridBreakpoint,
            isInsideStack: Boolean(selectedWidget.parentSectionId),
          });
          const targetW = clampGridSpan(target.w, layoutEditorCols);
          const targetH = clampGridSpan(target.h, GRID_LAYOUT_PREVIEW_MAX_ROWS);
          const resolvedTargetVariant = resolveWidgetDisplayVariant({
            kind: 'media',
            breakpoint: activeGridBreakpoint,
            layout: { w: targetW, h: targetH },
            parentSectionId: selectedWidget.parentSectionId,
          });
          return {
            ...option,
            targetW,
            targetH,
            isActive: selectedWidgetLayoutVariant === option.id,
            isAvailable:
              resolveCardLayoutVariant(MEDIA_CARD_CAPABILITY, resolvedTargetVariant) ===
              option.id,
          };
        })
      : [];
  const cameraDisplayVariantOptions =
    selectedWidget?.kind === 'camera'
      ? CAMERA_CARD_CAPABILITY.variants.map((option) => {
          const target = CAMERA_CARD_CAPABILITY.resolveVariantTarget(option.id, {
            cols: layoutEditorCols,
            breakpoint: activeGridBreakpoint,
            isInsideStack: Boolean(selectedWidget.parentSectionId),
          });
          const targetW = clampGridSpan(target.w, layoutEditorCols);
          const targetH = clampGridSpan(target.h, GRID_LAYOUT_PREVIEW_MAX_ROWS);
          const resolvedTargetVariant = resolveWidgetDisplayVariant({
            kind: 'camera',
            breakpoint: activeGridBreakpoint,
            layout: { w: targetW, h: targetH },
            parentSectionId: selectedWidget.parentSectionId,
          });
          return {
            ...option,
            targetW,
            targetH,
            isActive: selectedWidgetLayoutVariant === option.id,
            isAvailable:
              resolveCardLayoutVariant(CAMERA_CARD_CAPABILITY, resolvedTargetVariant) ===
              option.id,
          };
        })
      : [];
  const vacuumDisplayVariantOptions =
    selectedWidget?.kind === 'vacuum'
      ? VACUUM_CARD_CAPABILITY.variants.map((option) => {
          const target = VACUUM_CARD_CAPABILITY.resolveVariantTarget(option.id, {
            cols: layoutEditorCols,
            breakpoint: activeGridBreakpoint,
            isInsideStack: Boolean(selectedWidget.parentSectionId),
          });
          const targetW = clampGridSpan(target.w, layoutEditorCols);
          const targetH = clampGridSpan(target.h, GRID_LAYOUT_PREVIEW_MAX_ROWS);
          const resolvedTargetVariant = resolveWidgetDisplayVariant({
            kind: 'vacuum',
            breakpoint: activeGridBreakpoint,
            layout: { w: targetW, h: targetH },
            parentSectionId: selectedWidget.parentSectionId,
          });
          return {
            ...option,
            targetW,
            targetH,
            isActive: selectedWidgetLayoutVariant === option.id,
            isAvailable:
              resolveCardLayoutVariant(VACUUM_CARD_CAPABILITY, resolvedTargetVariant) ===
              option.id,
          };
        })
      : [];
  const calendarDisplayVariantOptions =
    selectedWidget?.kind === 'calendar'
      ? CALENDAR_CARD_CAPABILITY.variants.map((option) => {
          const target = CALENDAR_CARD_CAPABILITY.resolveVariantTarget(option.id, {
            cols: layoutEditorCols,
            breakpoint: activeGridBreakpoint,
            isInsideStack: Boolean(selectedWidget.parentSectionId),
          });
          const targetW = clampGridSpan(target.w, layoutEditorCols);
          const targetH = clampGridSpan(target.h, GRID_LAYOUT_PREVIEW_MAX_ROWS);
          const resolvedTargetVariant = resolveWidgetDisplayVariant({
            kind: 'calendar',
            breakpoint: activeGridBreakpoint,
            layout: { w: targetW, h: targetH },
            parentSectionId: selectedWidget.parentSectionId,
          });
          return {
            ...option,
            targetW,
            targetH,
            isActive: selectedWidgetLayoutVariant === option.id,
            isAvailable: resolveCardLayoutVariant(CALENDAR_CARD_CAPABILITY, resolvedTargetVariant) === option.id,
          };
        })
      : [];
  const selectedDisplayVariantOptions = selectedWidget?.kind === 'sensor'
    ? sensorDisplayVariantOptions
    : selectedWidget?.kind === 'light'
      ? lightDisplayVariantOptions
    : selectedWidget?.kind === 'switch'
      ? switchDisplayVariantOptions
      : selectedWidget?.kind === 'fan'
        ? fanDisplayVariantOptions
        : selectedWidget?.kind === 'humidifier'
          ? humidifierDisplayVariantOptions
        : selectedWidget?.kind === 'climate'
          ? climateDisplayVariantOptions
          : selectedWidget?.kind === 'alarm'
            ? alarmDisplayVariantOptions
            : selectedWidget?.kind === 'lock'
              ? lockDisplayVariantOptions
              : selectedWidget?.kind === 'cover'
                ? coverDisplayVariantOptions
                : selectedWidget?.kind === 'media'
                  ? mediaDisplayVariantOptions
                  : selectedWidget?.kind === 'camera'
                    ? cameraDisplayVariantOptions
                    : selectedWidget?.kind === 'vacuum'
                      ? vacuumDisplayVariantOptions
                      : selectedWidget?.kind === 'calendar'
                        ? calendarDisplayVariantOptions
                      : [];
  // v2 presets are formats (spec §3.1); two presets with the same format show once.
  const displayVariantOptions = (() => {
    if (!isGridV2Metrics || !selectedWidget) return selectedDisplayVariantOptions;
    const seen = new Set<string>();
    const currentH = selectedWidget.kind === 'light' ? selectedLightOffHeight : layoutPickerHeight;
    return (selectedDisplayVariantOptions as Array<(typeof selectedDisplayVariantOptions)[number]>).flatMap((option) => {
      const span = gridV2FormatSpan(resolveGridV2PresetFormat({
        kind: selectedWidget.kind,
        variant: option.id,
        breakpoint: activeGridBreakpoint,
        entityCapability: selectedWidgetEntityCapability,
        isInsideStack: Boolean(selectedWidget.parentSectionId),
      }), activeGridBreakpoint);
      const targetW = clampGridSpan(span.w, layoutEditorCols);
      const targetH = span.h;
      if (seen.has(`${targetW}x${targetH}`)) return [];
      seen.add(`${targetW}x${targetH}`);
      const grows = canSelectedLightGrow && targetH <= selectedLightMetrics.hOff;
      return [{
        ...option,
        targetW,
        targetH,
        ...('expandedH' in option ? { expandedH: grows ? selectedLightMetrics.hOn : targetH } : null),
        isActive: targetW === layoutPickerWidth && targetH === currentH,
        isAvailable: true,
      }];
    });
  })();
  const isCompactLayoutEditor = activeGridBreakpoint === 'sm' || activeGridBreakpoint === 'xs';
  const selectedWidgetLiveEntity = selectedWidget
    ? resolveEntityStateById(haStates, selectedWidget.entityId)
    : undefined;
  const selectedWidgetSensorHistory =
    selectedWidget?.kind === 'sensor'
      ? resolveEntityHistoryById(microChartHistoryByEntity, selectedWidget.entityId)
      : undefined;
  const selectedWidgetPreviewValue =
    selectedWidget?.kind === 'sensor'
      ? haConnected
        ? toFiniteNumber(selectedWidgetLiveEntity?.numericValue)
        : undefined
      : toFiniteNumber(selectedWidgetLiveEntity?.numericValue) ?? toFiniteNumber(selectedWidget?.value);
  const layoutPreviewCardGapPx = GRID_ENGINE_GAP_PX;
  const layoutPreviewCellWidthPx = isCompactLayoutEditor ? 96 : 88;
  const layoutPreviewCellHeightPx = GRID_ENGINE_ROW_UNIT_PX;
  const layoutPreviewCardWidthPx = Math.max(
    isCompactLayoutEditor ? 96 : 104,
    Math.min(
      isCompactLayoutEditor ? 312 : 368,
      layoutPickerWidth * layoutPreviewCellWidthPx + Math.max(0, layoutPickerWidth - 1) * layoutPreviewCardGapPx,
    ),
  );
  const layoutPreviewCardHeightPx = Math.max(
    layoutPreviewCellHeightPx,
    Math.min(
      isCompactLayoutEditor ? 312 : 368,
      layoutPickerHeight * layoutPreviewCellHeightPx + Math.max(0, layoutPickerHeight - 1) * layoutPreviewCardGapPx,
    ),
  );
  const selectedWidgetSupportsDisplayMetrics =
    selectedWidget?.kind === 'sensor' ||
    selectedWidget?.kind === 'light' ||
    selectedWidget?.kind === 'switch' ||
    selectedWidget?.kind === 'fan' ||
    selectedWidget?.kind === 'humidifier' ||
    selectedWidget?.kind === 'climate' ||
    selectedWidget?.kind === 'alarm' ||
    selectedWidget?.kind === 'lock' ||
    selectedWidget?.kind === 'cover' ||
    selectedWidget?.kind === 'media' ||
    selectedWidget?.kind === 'camera' ||
    selectedWidget?.kind === 'vacuum';
  const selectedWidgetCanvasMetrics =
    selectedWidget &&
    selectedWidgetSupportsDisplayMetrics &&
    selectedWidgetDisplayMetrics?.widgetId === selectedWidget.id
      ? selectedWidgetDisplayMetrics
      : null;
  // The drawings of the sizes: one column as wide as on the canvas (from the measured card), rows and gaps of the grid.
  const sizeDrawingGrid = resolveGridMetrics(gridMetricsVersion);
  const sizeDrawingCell = selectedWidgetCanvasMetrics && layoutPickerWidth > 0
    ? {
        width: (selectedWidgetCanvasMetrics.width - sizeDrawingGrid.horizontalGap * (layoutPickerWidth - 1)) / layoutPickerWidth,
        height: sizeDrawingGrid.rowHeight,
        columnGap: sizeDrawingGrid.horizontalGap,
        rowGap: sizeDrawingGrid.verticalGap,
      }
    : null;
  const layoutPreviewSourceWidthPx = selectedWidgetCanvasMetrics?.width ?? layoutPreviewCardWidthPx;
  const layoutPreviewSourceHeightPx = selectedWidgetCanvasMetrics?.height ?? layoutPreviewCardHeightPx;
  const layoutPreviewMaxWidthPx = isCompactLayoutEditor ? 272 : 296;
  const layoutPreviewMaxHeightPx = 220;
  const layoutPreviewScale = Math.min(
    1,
    layoutPreviewMaxWidthPx / Math.max(1, layoutPreviewSourceWidthPx),
    layoutPreviewMaxHeightPx / Math.max(1, layoutPreviewSourceHeightPx),
  );
  const layoutPreviewViewportWidthPx = Math.round(layoutPreviewSourceWidthPx * layoutPreviewScale);
  const layoutPreviewViewportHeightPx = Math.round(layoutPreviewSourceHeightPx * layoutPreviewScale);
  const selectedWidgetPreview = selectedWidget
    ? {
        ...selectedWidget,
        layout: {
          ...selectedWidget.layout,
          w: layoutPickerWidth,
          h: layoutPickerHeight,
        },
      }
    : null;

  const isCompactEditOverlayMode = isEditMode && shape === 'sheet';
  const compactEditPanelVisible = shouldShowCompactEditSheet;
  const editSidebarContainerClass = isCompactEditOverlayMode
    ? `liquid-glass-sheet fixed inset-x-0 bottom-0 z-[219] flex h-[var(--panel-sheet-height)] w-full flex-col p-3 py-2 transition-all duration-250 ${
        compactEditPanelVisible ? 'translate-y-0 opacity-100 pointer-events-auto' : 'translate-y-full opacity-0 pointer-events-none'
      }`
    : shape === 'window'
      ? 'flex h-full min-h-0 flex-col p-4'
      : `liquid-glass-panel ${sidebarWidthClass} flex flex-col p-3 py-1 sm:p-4 sm:py-2 lg:p-5`;
  const editSidebarStyle =
    isCompactEditOverlayMode && contextSheetDragOffset > 0
      ? { transform: `translateY(${contextSheetDragOffset}px)`, transitionDuration: '0ms' }
      : undefined;

  const editAside = (
      <aside className={`builder-sidebar ${editSidebarContainerClass}`} style={editSidebarStyle}>
      {isCompactEditOverlayMode ? (
        <div
          className={`mb-2 flex justify-center touch-none ${isContextSheetDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
          onPointerDown={handleContextSheetDragStart}
          onPointerMove={handleContextSheetDragMove}
          onPointerUp={finishContextSheetDrag}
          onPointerCancel={finishContextSheetDrag}
        >
          <span className="liquid-glass-drag-handle" />
        </div>
      ) : null}
      {addPanel ? addPanel.content : (<>
      {!selectedWidget && !selectedSection ? <DashboardEditEmptyState onAdd={onOpenCatalog} /> : null}
      {selectedWidget || !selectedSection || isPanelSection ? null : (
      <div className="flex items-start justify-between gap-3">
        {isCompactEditOverlayMode ? (
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-[color:var(--ui-text-secondary)]">{t('builder.title')}</p>
            <h3 className="mt-0.5 truncate text-xl font-semibold text-[color:var(--ui-text-primary)]">
              {selectedWidget?.title?.trim() || selectedSection?.title?.trim() || t('builder.title')}
            </h3>
          </div>
        ) : (
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-[color:var(--ui-text-tertiary)]">Builder</p>
            <h3 className="mt-2 text-xl font-semibold text-[color:var(--ui-text-primary)]">{t('builder.title')}</h3>
          </div>
        )}
        {hasEditSelection ? (
          <button
            type="button"
            onClick={onCloseContextSidebar}
            className="glass-icon-button -mr-1 -mt-1 h-9 w-9 active:scale-95"
            aria-label={t('builder.closeContext')}
            title={t('builder.closeContext')}
          >
            <X size={15} />
          </button>
        ) : null}
      </div>
      )}
      {!selectedWidget && !selectedSection ? null : selectedSection && isPanelSection ? (
        <React.Suspense fallback={<GlassSkeleton shape="rows" className="mt-3 min-h-0 flex-1" />}>
          <SectionEditor
            section={selectedSection}
            compact={shape !== 'column'}
            gridMetricsV2={isGridV2Metrics}
            userName={state.userName}
            onUpdateUserName={onUpdateUserName}
            greetingDefaults={greetingDefaults}
            weather={state.weather}
            haConnected={haConnected}
            haEntityIds={haEntityIds}
            onUpdateSection={onUpdateSection}
            weatherSize={weatherSize}
            onRemove={() => onRemoveSection(selectedSection.id)}
            onDone={onCloseContextSidebar}
          />
        </React.Suspense>
      ) : selectedSection ? (
        <div className="flex-1 mt-5 flex flex-col min-h-0">
          {/* Only the suspended stacks still use this block, until they come back as Groups. */}
          {selectedSection.kind === 'stack-vertical' ||
            selectedSection.kind === 'stack-horizontal' ||
            selectedSection.kind === 'stack-grid' ? (
            <>
              <div className="space-y-4 overflow-y-auto glass-scrollbar pr-1">
                <label className="block">
                  <p className={BUILDER_LABEL_CLASS}>{bt('Titolo')}</p>
                  <input
                    value={isFavoritesGridTitleLocked ? FAVORITES_GRID_TITLE : selectedSection.title ?? ''}
                    onChange={(event) => {
                      if (isFavoritesGridTitleLocked) {
                        return;
                      }
                      onUpdateSection(selectedSection.id, (section) => ({
                        ...section,
                        title: event.target.value,
                      }));
                    }}
                    disabled={isFavoritesGridTitleLocked}
                    placeholder="Stack"
                    className={`w-full rounded-xl border px-3 py-2.5 text-sm outline-none focus:border-blue-300/60 ${
                      isFavoritesGridTitleLocked
                        ? 'cursor-not-allowed border-emerald-300/25 bg-emerald-500/10 text-emerald-100/80'
                        : 'border-[color:var(--ui-border)] bg-[color:var(--ui-fill-tertiary)] text-[color:var(--ui-text-primary)]'
                    }`}
                  />
                </label>
                {selectedSection.kind !== 'stack-vertical' ? (
                  <label className="block">
                    <p className={BUILDER_LABEL_CLASS}>{bt('Colonne')}</p>
                    <GlassDropdown
                      options={stackCanvasColumnOptions}
                      selected={findDropdownOption(stackCanvasColumnOptions, stackCanvasColumnSelectionId)}
                      onChange={(option) => {
                        if (selectedSection.kind === 'stack-grid' && option.id === 'auto') {
                          onUpdateSection(selectedSection.id, (section) => ({
                            ...section,
                            stackColumnsMode: 'auto',
                          }));
                          return;
                        }
                        const requestedCols = Math.max(
                          STACK_SECTION_MIN_COLUMNS,
                          Math.min(stackColumnOptionMax, Math.round(Number(option.id) || STACK_SECTION_MIN_COLUMNS)),
                        );
                        onUpdateSection(selectedSection.id, (section) => {
                          const safeW = Math.max(
                            STACK_SECTION_MIN_COLUMNS,
                            Math.min(stackColumnOptionMax, requestedCols),
                          );
                          const maxX = Math.max(0, ROOT_CANVAS_COLS - safeW);
                          return {
                            ...section,
                            stackColumns: safeW,
                            ...(section.kind === 'stack-grid'
                              ? {
                                  stackColumnsMode: 'manual' as const,
                                }
                              : {}),
                            layout: {
                              ...section.layout,
                              w: safeW,
                              x: Math.min(section.layout.x, maxX),
                            },
                          };
                        });
                      }}
                    />
                    <p className="mt-2 text-[11px] text-[color:var(--ui-text-secondary)]">
                      {selectedSection.kind === 'stack-grid'
                        ? stackColumnsAutoMode
                          ? bt('Auto: la larghezza viene calcolata dalle card interne.')
                          : bt('Manuale: imposta quante colonne canvas deve occupare lo stack.')
                        : t('builder.stackColumns')}
                    </p>
                  </label>
                ) : null}
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSection(selectedSection.id, (section) => ({
                        ...section,
                        stackShowHeader: !(section.stackShowHeader ?? true),
                      }))
                    }
                    className={`rounded-xl border px-3 py-2 text-xs uppercase tracking-[0.16em] transition-colors ${
                      stackShowHeader
                        ? 'liquid-glass-selection border-[color:var(--ui-border-strong)]'
                        : 'border-[color:var(--ui-border)] bg-[color:var(--ui-fill-tertiary)] text-[color:var(--ui-text-secondary)] hover:bg-[color:var(--ui-fill-secondary)]'
                    }`}
                  >
                    Header
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSection(selectedSection.id, (section) => ({
                        ...section,
                        stackShowBackground: !(section.stackShowBackground ?? true),
                      }))
                    }
                    className={`rounded-xl border px-3 py-2 text-xs uppercase tracking-[0.16em] transition-colors ${
                      stackShowBackground
                        ? 'liquid-glass-selection border-[color:var(--ui-border-strong)]'
                        : 'border-[color:var(--ui-border)] bg-[color:var(--ui-fill-tertiary)] text-[color:var(--ui-text-secondary)] hover:bg-[color:var(--ui-fill-secondary)]'
                    }`}
                  >
                    Background
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSection(selectedSection.id, (section) => ({
                        ...section,
                        stackShowBorder: !(section.stackShowBorder ?? true),
                      }))
                    }
                    className={`rounded-xl border px-3 py-2 text-xs uppercase tracking-[0.16em] transition-colors ${
                      stackShowBorder
                        ? 'liquid-glass-selection border-[color:var(--ui-border-strong)]'
                        : 'border-[color:var(--ui-border)] bg-[color:var(--ui-fill-tertiary)] text-[color:var(--ui-text-secondary)] hover:bg-[color:var(--ui-fill-secondary)]'
                    }`}
                  >
                    Border
                  </button>
                  {selectedSection.kind === 'stack-grid' ? (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSection(selectedSection.id, (section) => {
                          const nextUseFavoritesGrid = !(section.stackUseFavoritesGrid ?? false);
                          return {
                            ...section,
                            stackUseFavoritesGrid: nextUseFavoritesGrid,
                            ...(nextUseFavoritesGrid ? { title: FAVORITES_GRID_TITLE } : {}),
                          };
                        })
                      }
                      className={`col-span-2 rounded-xl border px-3 py-2 text-xs uppercase tracking-[0.16em] transition-colors ${
                        stackUseFavoritesGrid
                          ? 'border-emerald-300/40 bg-emerald-500/20 text-emerald-100'
                          : 'border-[color:var(--ui-border)] bg-[color:var(--ui-fill-tertiary)] text-[color:var(--ui-text-secondary)] hover:bg-[color:var(--ui-fill-secondary)]'
                      }`}
                    >
                      Usa come grid preferiti
                    </button>
                  ) : null}
                </div>
                {selectedSection.kind === 'stack-grid' ? (
                  <p className="text-[11px] text-[color:var(--ui-text-tertiary)]">
                    Crea una vista automatica delle entita con label Home Assistant "preferiti/favorites", senza spostare le card gia presenti nel canvas.
                  </p>
                ) : null}
                <p className="text-[11px] text-[color:var(--ui-text-tertiary)]">
                  {selectedSection.kind === 'stack-vertical'
                    ? bt('Stack verticale con una sola colonna.')
                    : selectedSection.kind === 'stack-horizontal'
                      ? bt('Stack orizzontale: usa la griglia derivata dal canvas.')
                      : stackColumnsAutoMode
                        ? bt('Stack a griglia: larghezza automatica derivata dalle card interne.')
                        : bt('Stack a griglia: larghezza manuale impostata dal pannello.')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRemoveSection(selectedSection.id)}
                className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl border border-rose-300/45 bg-rose-500/16 px-4 py-2.5 text-sm font-semibold text-rose-100 hover:bg-rose-500/26"
              >
                <X size={16} />
                {t('builder.removeStack')}
              </button>
            </>
          ) : (
            <div className="dashboard-content-surface-soft flex flex-1 items-center justify-center rounded-2xl border-dashed p-6 text-center">
              <p className="text-sm text-[color:var(--ui-text-secondary)]">{bt('Questa sezione non e configurabile.')}</p>
            </div>
          )}
        </div>
      ) : (
        <React.Suspense
          fallback={<GlassSkeleton shape="rows" className={`${isCompactViewport ? 'mt-3' : 'mt-5'} min-h-0 flex-1`} />}
        >
          <PanelEditor
            onDone={onCloseContextSidebar}
            widget={selectedWidget}
            compact={shape !== 'column'}
            breakpoint={activeGridBreakpoint}
            cardPreview={
              <div className="dashboard-content-surface-soft flex min-h-[7rem] items-center justify-center rounded-2xl p-2">
                <div
                  className="shrink-0 overflow-hidden rounded-[1.45rem] transition-[width,height] duration-200"
                  style={{
                    width: `${layoutPreviewViewportWidthPx}px`,
                    height: `${layoutPreviewViewportHeightPx}px`,
                  }}
                >
                  <div
                    className="origin-top-left"
                    style={{
                      width: `${layoutPreviewSourceWidthPx}px`,
                      height: `${layoutPreviewSourceHeightPx}px`,
                      transform: `scale(${layoutPreviewScale})`,
                    }}
                  >
                    <WidgetCardRenderer
                      widget={selectedWidgetPreview ?? selectedWidget}
                      dashboardState={state}
                      isEditMode={false}
                      isSelected={false}
                      value={selectedWidgetPreviewValue}
                      sensorHistory={selectedWidgetSensorHistory}
                      onClick={() => undefined}
                      onClimateModeChange={() => undefined}
                      onClimateFanModeChange={() => undefined}
                      onClimatePresetModeChange={() => undefined}
                      onClimateSwingModeChange={() => undefined}
                      onClimateSwingHorizontalModeChange={() => undefined}
                      liveEntity={selectedWidgetLiveEntity}
                      switchConsumptionEntity={
                        selectedWidget.kind === 'switch'
                          ? resolveEntityStateById(haStates, selectedWidget.switchConsumptionEntityId)
                          : undefined
                      }
                      gridBreakpoint={activeGridBreakpoint}
                      gridMetricsVersion={gridMetricsVersion}
                    />
                  </div>
                </div>
              </div>
            }
            size={{
              options: displayVariantOptions.map((option) => ({ id: String(option.id), label: String(option.label), w: option.targetW, h: option.targetH, available: option.isAvailable })),
              active: displayVariantOptions.find((option) => option.isActive)?.id ?? null,
              current: { w: layoutPickerWidth, h: selectedWidget.kind === 'light' ? selectedLightOffHeight : layoutPickerHeight },
              pick: (option) => (selectedWidget.kind === 'light' ? applyLightVariantSelection(option.w, option.h) : applyWidgetTypeLayoutSelection(option.w, option.h)),
              cell: sizeDrawingCell,
            }}
            lightGrowth={selectedWidget.kind === 'light' ? { on: selectedLightAutoExpand, available: canSelectedLightAutoExpand, set: handleLightAutoExpandChange } : undefined}
            overrides={{
              byType: widgetTypeLayoutOverrides[selectedWidget.kind],
              byCard: widgetLayoutOverrides[selectedWidget.id],
              setForCard: (breakpoint, override) => onUpdateWidgetLayoutOverride(selectedWidget.id, breakpoint as DashboardGridBreakpoint, override),
              setForType: (breakpoint, override) => onUpdateWidgetTypeLayoutOverride(selectedWidget.kind, breakpoint as DashboardGridBreakpoint, override),
            }}
            haStates={haStates}
            haEntityIds={haEntityIds}
            entityOptions={entityOptions}
            entityRegistry={entityRegistry}
            areas={haAreas}
            onUpdateWidget={onUpdateWidget}
            onRemove={onRemoveSelectedWidget}
          />
        </React.Suspense>
      )}
      </>)}
      </aside>
  );
  // A tablet: the same panel in a window in the middle, which the panel's own Fine closes.
  if (shape === 'window') {
    return (
      <GlassSheet
        layout="window"
        bare
        isOpen={Boolean(addPanel) || (hasEditSelection && !compactEditSheetHeld)}
        onClose={closeEditSurface}
        title={addPanel?.title ?? (selectedWidget?.title?.trim() || selectedSection?.title?.trim() || t('builder.title'))}
      >
        {editAside}
      </GlassSheet>
    );
  }
  return (
    <>
      <AnimatePresence>
        {compactEditPanelVisible ? (
          <motion.button
            key="edit-sidebar-overlay"
            type="button"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={closeEditSurface}
            className="fixed inset-0 z-[218] bg-[color:var(--ui-scrim)] transition-opacity"
            aria-label={t('builder.closeConfiguration')}
          />
        ) : null}
      </AnimatePresence>
      {editAside}
    </>
  );
}




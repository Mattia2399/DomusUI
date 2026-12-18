import React from 'react';
import { GlassSheetSkeleton } from '../../components/ui/GlassSheetSkeleton';
import { ChevronDown, House, Lightbulb, Plug, Plus, Thermometer } from 'lucide-react';
import { GlassButton } from '../../components/ui/GlassButton';
import { GlassInvite } from '../../components/ui/GlassInvite';
import {
  assignRoomAreaTargets,
  DEMO_ROOM_TABS,
  getEntityFriendlyName,
  mergeRoomTabs,
  resolveRoomClimateReadings,
  toCustomRoomTabs,
  toHaRoomTabs,
  type RoomAreaTarget,
  type RoomsApiCall,
  type RoomTab,
} from '../../components/rooms/roomsDirectory';
import type { CameraPtzDirection } from '../../components/camera/CameraPtzJoystick';
import type { GlassDropdownOption } from '../../components/ui/GlassDropdown';
import { useRoomPinnedEntities, useRoomsStoredState } from '../../components/rooms/useRoomsStoredState';
import { useProtectedEntities } from '../../components/rooms/useProtectedEntities';
import type { LightAction } from '../../components/devices/model/light';
import { lightExtraCall, lightExtrasOf, type LightExtraAction } from '../../components/devices/model/lightExtras';
import { LightCard } from '../../components/devices/cards/LightCard';
import { DeviceCard } from '../../components/devices/cards/DeviceCard';
import { ClimateCard } from '../../components/devices/cards/ClimateCard';
import { climateIsOn, type ClimateAction, type ClimateModel } from '../../components/devices/model/climate';
import { climateExtraCall, climateExtrasOf, type ClimateExtraAction } from '../../components/devices/model/climateExtras';
import { panelKindOfDevice } from '../../components/devices/panels/registry';
import { GlassSkeleton } from '../../components/ui/GlassSkeleton';
import { SceneCard } from '../../components/devices/cards/SceneCard';
import {
  activeSceneOf,
  runSceneCalls,
  toSceneModel,
  undoSceneCall,
  type SceneModel,
} from '../../components/devices/model/scene';
import { SecurityCard } from '../../components/devices/cards/SecurityCard';
import { securityStatus } from '../../components/devices/cards/securityText';
import {
  applyLockCommand,
  lockServiceCall,
  motionNow,
  securityAlerts,
  securityKindOf,
  securityWarns,
  toSecurityModel,
  type LockCommand,
  type LockState,
  type SecurityModel,
} from '../../components/devices/model/security';
import { MediaKindIcon, MediaOffCard, NowPlayingCard } from '../../components/devices/cards/MediaCard';
import type { MediaGroupCandidate } from '../../components/devices/panels/MediaPlayer';
import { pickRoomPlayer, type MediaAction, type MediaModel } from '../../components/devices/model/media';
import { useAmbientAssetUrl } from '../../theme/ambient/AmbientProvider';
import type { CameraViewerItem } from '../../components/camera/CameraViewer';
import { buildCameraCardModel } from '../../components/widgets/cameraCardModel';
import { useCan } from '../../security/AccessControlProvider';
import type { Widget } from '../../types/dashboardModels';
import {
  findBatterySensor,
  sensorKindOf,
  sensorNeedsAttention,
  toSensorModel,
  type SensorModel,
} from '../../components/devices/model/sensor';
import { deviceKindOf, findPowerSensor, isStandby, type DeviceAction, type DeviceModel } from '../../components/devices/model/device';
import { findEnergySource } from '../../components/devices/model/plugEnergy';
import { canHaveTimer } from '../../components/devices/model/deviceTimer';
import type { LightModel } from '../../components/devices/model/light';
import type { SectionItem } from '../../components/devices/model/sectionRules';
import GlassConfirmDialog from '../../components/ui/GlassConfirmDialog';
import { GlassSheet } from '../../components/ui/GlassSheet';
import DeferredGlassLoader from '../../components/ui/DeferredGlassLoader';
import { PanelServicesProvider, type PanelApiCall } from '../../components/devices/panels/panelServicesContext';
import type { PanelLive } from '../../components/devices/panels/shell/PanelShell';
import { PanelHost } from '../../components/devices/panels/PanelHost';
import { lightRgb } from '../../components/devices/model/tileColor';
import { pinRanks, togglePinned } from '../../components/devices/model/sectionRules';
import type { HaArea } from '../../hooks/useHaLiveConnection';
import type { MockEntityStateMap } from '../../types/ha';
import type { DashboardRuntimeMode } from '../../security/dashboardAccess';
import { useDevicesTranslations } from '../../i18n/devicesTranslations';
import { useRoomsTranslations } from '../../i18n/roomsTranslations';
import { useI18n } from '../../i18n/I18nProvider';
import { useAmbient } from '../../theme/ambient/AmbientProvider';
import { resolveRoomAmbient } from '../../theme/ambient/ambientModel';
import { useRoomPictureColor } from '../../theme/ambient/roomPictureColor';
import type * as DemoRoomsFixtures from './demoRoomsFixtures';
import type { FloorChoice, FloorDraft, RoomSheetResult } from './RoomManageSheets';
import type { ManagedRoom, ManageTab } from './RoomsManagePage';
import {
  DEMO_LAYOUT,
  EMPTY_LAYOUT,
  moveRoom,
  orderRooms,
  ROOM_GLOWS,
  sectionsFor,
  type LayoutSection,
  type RoomLook,
} from './roomLayout';
import { useRoomLayout } from './useRoomLayout';
import { useRoomManagement } from './useRoomManagement';
import { useMediaPlayerCommands } from './useMediaPlayerCommands';
import { usePlugEnergy } from './usePlugEnergy';
import { useDeviceTimers, type RoomsSubscribeApi } from './useDeviceTimers';
import { useSensorHistory } from './useSensorHistory';
import { useStateHistory } from './useStateHistory';
import type { AccessoryCandidate } from './AddAccessoriesSheet';
import { RoomHead, type FloorOption, type StatusChip } from './RoomHead';
import {
  bucketRoomEntities,
  climateGlance,
  formatDegrees,
  roomIconKind,
  type ClimateGlance,
} from './roomSummary';
import { RoomSection } from './RoomSection';
import type { SectionCandidate } from './SectionPage';
import {
  AddAccessoriesSheet,
  Deferred,
  Panel,
  MediaPickPanel,
  MediaPlayer,
  MediaStartPanel,
  preloadRoomsParts,
  RoomEditPanel,
  FloorEditPanel,
  RoomsManagePage,
  SectionPage,
  PanelLiveGate,
  SecurityPanel,
} from './roomsParts';
import { useDeviceCommands } from './useDeviceCommands';
import { useClimateCommands } from './useClimateCommands';
import { useLightCommands } from './useLightCommands';
import { useRoomsRegistry } from './useRoomsRegistry';
import { useHouseEnvironmentSnapshot } from './useHouseEnvironmentSnapshot';
import type { HouseTopology } from '../../services/houseCore';
import { useLockCodeGate } from '../../components/security/useLockCodeGate';
import type { LockSecurityProfile } from '../../services/lockSecurityProfiles';
import type { AuthUserContext } from '../../hooks/useDeviceAuth';
import './rooms.css';

const SettingsHouseStructurePage = React.lazy(() => import('./SettingsHouseStructurePage'));
// The code sheet of a lock: only when a lock asks for one.
const GlassCodeSheet = React.lazy(() => import('../../components/ui/GlassCodeSheet'));
const RoomSensorCard = React.lazy(() => import('./RoomSensorCard'));

/*
 * The Rooms page, on the Rooms board of the design: the head of the room,
 * its sections in two columns where there is room, and what the room still
 * lacks. Both Rooms and Settings open this page's shared manager.
 */

export type RoomsPageProps = {
  runtimeMode?: DashboardRuntimeMode;
  isLoading?: boolean;
  haConnected: boolean;
  canManageRooms?: boolean;
  haAreas: HaArea[];
  haStates: MockEntityStateMap;
  onCallService?: (domain: string, service: string, serviceData: Record<string, unknown>) => Promise<boolean>;
  onCallApi?: RoomsApiCall;
  /** Live updates from the integration, as the switch-off timers. */
  onSubscribeApi?: RoomsSubscribeApi;
  /** Cameras that pan and tilt, and how to move them. */
  cameraPtzEntityIds?: string[];
  onCameraPtzMove?: (entityId: string, direction: CameraPtzDirection) => void;
  onCameraPtzStop?: (entityId: string) => void;
  /** Opens another page of the app, as Settings for the floors. */
  onNavigate?: (path: string) => void;
  navigationRoute?: string;
  onAreasChanged?: (areas: HaArea[]) => void;
  /** The Dashboard cards of the locks: what they ask before opening (utils/lockSecurityPolicy). */
  lockSecurityProfiles?: readonly LockSecurityProfile[];
  /** Whose passkey confirms on this device. */
  deviceAuthUser?: Partial<AuthUserContext> | null;
};

const PHONE_QUERY = '(max-width: 760px)';

function usePhoneLayout() {
  const [phone, setPhone] = React.useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(PHONE_QUERY).matches : false,
  );
  React.useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia(PHONE_QUERY);
    const update = () => setPhone(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return phone;
}

type RoomLightItem = SectionItem & { model: LightModel };
type RoomDeviceItem = SectionItem & { model: DeviceModel };
type SectionKey = 'lights' | 'devices' | 'sensors' | 'scenes' | 'security';
type PanelKind = SectionKey | 'climate';
type RoomSensorItem = SectionItem & { model: SensorModel };
type RoomSceneItem = SectionItem & { model: SceneModel };
type RoomSecurityItem = SectionItem & { model: SecurityModel };

// How long a scene reads as applying, and how long its undo stays offered.
const SCENE_APPLYING_MS = 900;
const SCENE_UNDO_MS = 6000;
// How long a lock of the demo takes to turn and its door stays open, as on the board, and how long a real one may take before its command is given up.
const DEMO_LOCK_MS = 1400;
const DEMO_OPEN_MS = 1200;
const DEMO_DOOR_OPEN_MS = 2600;
const LOCK_WAIT_MS = 30_000;

const byRoomThenName = (a: SectionCandidate, b: SectionCandidate) =>
  (a.roomName === null) === (b.roomName === null) ? a.name.localeCompare(b.name) : a.roomName === null ? -1 : 1;

// The tint of a device panel when the device is on: the colour of its kind, "r g b".
const NO_IDS: string[] = [];
const DEMO_ROOM_IDS = new Set(DEMO_ROOM_TABS.map((tab) => tab.id));

/** The sensors a room can read its temperature or humidity from, by name. */
function sensorOptionsOf(states: MockEntityStateMap, topology: HouseTopology | null, kind: 'temperature' | 'humidity'): GlassDropdownOption[] {
  const configured = (topology?.rooms ?? [])
    .map((room) => kind === 'temperature' ? room.temperatureEntityId : room.humidityEntityId)
    .filter((id): id is string => Boolean(id));
  const candidates = (topology?.entities ?? [])
    .filter((entity) => entity.domain === 'sensor' && entity.deviceClass === kind && states[entity.entityId])
    .map((entity) => entity.entityId);
  return [...new Set([...candidates, ...configured])]
    .map((entityId) => ({ id: entityId, name: getEntityFriendlyName(entityId, states[entityId]) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// The tint of a climate panel by mode, "r g b", as the cards' mode colours.
const CLIMATE_TONE: Record<ClimateGlance['mode'], string> = {
  off: 'idle',
  heat: 'heat',
  cool: 'cool',
  heat_cool: 'auto',
  dry: 'dry',
  fan_only: 'fan',
};

// Accessories that can be brought into a room from the head of the page, by the section they go to.
const ADDABLE_DOMAINS: Record<string, 'chipLights' | 'sectionDevices' | 'sectionClimate' | 'sectionMedia' | 'sectionSecurity' | 'sectionScenes'> = {
  light: 'chipLights',
  switch: 'sectionDevices',
  input_boolean: 'sectionDevices',
  fan: 'sectionDevices',
  cover: 'sectionDevices',
  humidifier: 'sectionDevices',
  climate: 'sectionClimate',
  media_player: 'sectionMedia',
  lock: 'sectionSecurity',
  camera: 'sectionSecurity',
  scene: 'sectionScenes',
};


/** Where a section will be, until it is built. */
function SectionComing({ id, title }: { id: string; title: string }) {
  const dt = useDevicesTranslations();
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="flex min-w-0 flex-col gap-3" data-testid={`${id}-coming`}>
      <h2 id={`${id}-title`} className="rooms-section-heading flex min-h-11 items-center px-1">
        {title}
      </h2>
      <p className="dv-card-solid dv-t2 m-0 rounded-[20px] px-4 py-3.5 text-sm font-medium">{dt('sectionComing')}</p>
    </section>
  );
}

function withoutIds(byRoom: Record<string, string[]>, roomId: string, ids: string[]) {
  const leaving = new Set(ids);
  const remaining = (byRoom[roomId] ?? []).filter((id) => !leaving.has(id));
  const next = { ...byRoom };
  if (remaining.length > 0) next[roomId] = remaining;
  else delete next[roomId];
  return next;
}

type DemoFixtures = typeof DemoRoomsFixtures;
const NO_ROOM_BY_ENTITY: Record<string, string> = {};

/* The data of the demo: only in demo mode, loaded once and kept for the next visit. */
let loadedDemoFixtures: DemoFixtures | null = null;
/** Loads the data of the demo; once loaded, Rooms in demo mode opens at once. */
export const loadDemoFixtures = () =>
  import('./demoRoomsFixtures').then((fixtures) => {
    loadedDemoFixtures = fixtures;
    return fixtures;
  });

/** What Rooms shows while it loads: the same screen as when the rooms of Home Assistant are on their way. */
function RoomsLoadingScreen() {
  return (
    <div className="rooms-dashboard dashboard-page-scroll" data-testid="rooms">
      <DeferredGlassLoader fn="rooms" />
    </div>
  );
}

/**
 * Rooms. In demo mode its data (rooms, states, histories, tracks) loads only now, apart from the page:
 * until it is there, the loading screen of Rooms. A change of mode starts the page again.
 */
export function RoomsPage(props: RoomsPageProps) {
  const demo = props.runtimeMode === 'demo';
  const [fixtures, setFixtures] = React.useState<DemoFixtures | null>(loadedDemoFixtures);
  React.useEffect(() => {
    if (!demo || fixtures) return undefined;
    let live = true;
    void loadDemoFixtures().then((loaded) => {
      if (live) setFixtures(loaded);
    });
    return () => {
      live = false;
    };
  }, [demo, fixtures]);
  if (demo && !fixtures) return <RoomsLoadingScreen />;
  return <RoomsPageView key={props.runtimeMode ?? 'real'} {...props} demoFixtures={demo ? fixtures : null} />;
}

function RoomsPageView({
  demoFixtures,
  runtimeMode = 'real',
  isLoading = false,
  haConnected,
  canManageRooms = false,
  haStates,
  onCallService,
  onCallApi,
  onSubscribeApi,
  cameraPtzEntityIds = NO_IDS,
  onCameraPtzMove,
  onCameraPtzStop,
  onNavigate,
  navigationRoute,
  onAreasChanged,
  lockSecurityProfiles,
  deviceAuthUser,
}: RoomsPageProps & { demoFixtures: DemoFixtures | null }) {
  const rt = useRoomsTranslations();
  const dt = useDevicesTranslations();
  const demo = runtimeMode === 'demo';
  const canViewCameras = useCan('security.view');
  // In demo mode RoomsPage gives the data of the demo; otherwise null.
  const fx = demoFixtures;
  const phone = usePhoneLayout();
  // The demo keeps its own copy of what is saved, so organising it is always allowed.
  const canOrganize = canManageRooms || demo;
  const { customRooms, setCustomRooms, hiddenRoomEntitiesByRoom, setHiddenRoomEntitiesByRoom, roomsStateRuntime, activeRoomId, setActiveRoomId } =
    useRoomsStoredState(runtimeMode, canOrganize);
  const { pinnedByRoom, setPinnedByRoom } = useRoomPinnedEntities(runtimeMode, canOrganize);
  const registry = useRoomsRegistry(haConnected, onCallApi, !demo);
  const houseSnapshot = useHouseEnvironmentSnapshot(haConnected && !demo, onCallApi, registry.topology, haStates);
  // The demo's plugs ask before turning off until the demo is changed.
  const { protectedIds, setProtectedIds } = useProtectedEntities(runtimeMode, canOrganize, fx?.DEMO_PROTECTED_ENTITIES ?? NO_IDS);
  const [demoRoomByEntity, setDemoRoomByEntity] = React.useState<Record<string, string>>(() => fx?.DEMO_ROOMS ?? NO_ROOM_BY_ENTITY);
  const [selectedFloorId, setSelectedFloorId] = React.useState('all');
  const [sectionOpen, setSectionOpen] = React.useState<SectionKey | null>(null);
  const [panel, setPanel] = React.useState<{ kind: PanelKind; id: string } | null>(null);
  const [confirmOffId, setConfirmOffId] = React.useState<string | null>(null);
  const [cameraOpenId, setCameraOpenId] = React.useState<string | null>(null);
  // Media: the player chosen in each room, and which of its sheets is open.
  const [chosenPlayerByRoom, setChosenPlayerByRoom] = React.useState<Record<string, string>>({});
  const [mediaSheet, setMediaSheet] = React.useState<'player' | 'pick' | 'start' | null>(null);
  const [addOpen, setAddOpen] = React.useState(false);
  const { locale, t } = useI18n();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // How the home is laid out (room order and looks, local floors, sections), and the rooms and
  // floors changed from the page; the areas show those changes at once.
  const { layout, updateLayout } = useRoomLayout(runtimeMode, canOrganize, demo ? DEMO_LAYOUT : EMPTY_LAYOUT);
  const [roomSheet, setRoomSheet] = React.useState<{ room: RoomTab | null; floorId?: string } | null>(null);
  const [floorSheet, setFloorSheet] = React.useState<{ floor: FloorChoice | null } | null>(null);
  const settingsFloors = navigationRoute?.split(/[?#]/, 1)[0] === '/settings/floors';
  const routeParams = new URLSearchParams(navigationRoute?.split('?')[1]);
  const routeTab = routeParams.get('manage');
  // Impostazioni › Piani e stanze is its own page (SettingsHouseStructurePage), never the sheet of Gestisci.
  const fromSettings = settingsFloors || routeParams.get('from') === 'settings';
  const requestedManageTab: ManageTab | null = !fromSettings && (routeTab === 'rooms' || routeTab === 'floors' || routeTab === 'sections') ? routeTab : null;
  const [manageTab, setManageTab] = React.useState<ManageTab | null>(requestedManageTab);
  const management = useRoomManagement({
    demo,
    haConnected,
    canManageRooms: canManageRooms && (!haConnected || registry.status === 'ready'),
    onCallApi,
    haAreas: registry.areas,
    haFloors: registry.floors,
    setHaFloors: registry.setFloors,
    localFloors: layout.floors,
    setLocalFloors: (change) => updateLayout((current) => ({ ...current, floors: change(current.floors) })),
    setCustomRooms,
    onRoomCreated: (roomId) => {
      setSelectedFloorId('all');
      setActiveRoomId(roomId);
    },
    onTopologyChanged: registry.refresh,
    onAreasChanged,
  });
  React.useEffect(() => {
    if (requestedManageTab && (demo || !haConnected || registry.status === 'ready')) setManageTab(requestedManageTab);
  }, [demo, haConnected, requestedManageTab, registry.status]);
  const areas = management.areas;
  const areaById = React.useMemo(() => new Map(areas.map((area) => [area.area_id, area])), [areas]);
  // An area's floor is Home Assistant's; a local room's is kept with its look.
  const floorOfRoom = React.useCallback(
    (tab: RoomTab) => (tab.source === 'ha' ? areaById.get(tab.id)?.floor_id ?? null : layout.looks[tab.id]?.floor ?? null),
    [areaById, layout.looks],
  );
  const allRoomTabs = React.useMemo(
    () =>
      orderRooms(
        mergeRoomTabs(toHaRoomTabs(areas), toCustomRoomTabs(roomsStateRuntime === runtimeMode ? customRooms : []), runtimeMode),
        layout.order,
      ),
    [areas, customRooms, layout.order, roomsStateRuntime, runtimeMode],
  );
  const roomTabs = React.useMemo(
    () =>
      allRoomTabs.filter(
        (tab) => !layout.looks[tab.id]?.hidden && (selectedFloorId === 'all' || floorOfRoom(tab) === selectedFloorId),
      ),
    [allRoomTabs, floorOfRoom, layout.looks, selectedFloorId],
  );
  const activeRoom = roomTabs.find((tab) => tab.id === activeRoomId) ?? roomTabs[0] ?? null;
  const roomNameById = React.useMemo(() => new Map(allRoomTabs.map((tab) => [tab.id, tab.name])), [allRoomTabs]);

  React.useEffect(() => {
    if (roomTabs.length === 0) {
      if (activeRoomId) setActiveRoomId('');
      return;
    }
    if (!activeRoomId || !roomTabs.some((tab) => tab.id === activeRoomId)) setActiveRoomId(roomTabs[0].id);
  }, [activeRoomId, roomTabs, setActiveRoomId]);

  React.useEffect(() => {
    setSectionOpen(null);
    setPanel(null);
    setConfirmOffId(null);
    setCameraOpenId(null);
    setMediaSheet(null);
    setAddOpen(false);
    setError(null);
  }, [activeRoom?.id]);

  const states = fx ? fx.DEMO_STATES : haStates;
  const lights = useLightCommands({ demo, states, onCallService });
  const roomOf = React.useCallback(
    (entityId: string): string | null => (demo ? demoRoomByEntity[entityId] : registry.entityAreaByEntityId[entityId]) ?? null,
    [demo, demoRoomByEntity, registry.entityAreaByEntityId],
  );
  const lightIds = React.useMemo(() => Object.keys(states).filter((entityId) => entityId.startsWith('light.')), [states]);
  const deviceIds = React.useMemo(
    () => Object.keys(states).filter((entityId) => deviceKindOf(entityId, states[entityId]) !== null),
    [states],
  );
  const deviceIdOf = React.useCallback(
    (entityId: string) => registry.registryEntityById.get(entityId)?.deviceId ?? null,
    [registry.registryEntityById],
  );
  const powerSensorById = React.useMemo(() => {
    const map = new Map<string, string | null>();
    deviceIds
      .filter((entityId) => entityId.startsWith('switch.'))
      .forEach((entityId) => map.set(entityId, findPowerSensor(entityId, states, deviceIdOf)));
    return map;
  }, [deviceIdOf, deviceIds, states]);
  const powerSensorOf = React.useCallback((entityId: string) => powerSensorById.get(entityId) ?? null, [powerSensorById]);
  const devices = useDeviceCommands({ demo, states, onCallService, powerSensorOf });
  React.useEffect(() => {
    const idle = window.requestIdleCallback ?? ((callback: () => void) => window.setTimeout(callback, 600));
    const cancel = window.cancelIdleCallback ?? window.clearTimeout;
    const handle = idle(() => preloadRoomsParts());
    return () => cancel(handle);
  }, []);
  const deviceTimers = useDeviceTimers({
    demo,
    connected: haConnected,
    // Lights have their own commands; the demo switches them as the integration would.
    isOn: (entityId) => (entityId.startsWith('light.') ? lights.modelOf(entityId)?.on ?? false : devices.modelOf(entityId)?.on ?? false),
    onCallApi,
    onSubscribeApi,
    onDemoSwitch: (entityId, on) =>
      entityId.startsWith('light.') ? lights.act(entityId, { type: on ? 'turn_on' : 'turn_off' }) : devices.act(entityId, { type: on ? 'turn_on' : 'turn_off' }),
  });
  const [timerNotice, setTimerNotice] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!timerNotice) return undefined;
    const timer = window.setTimeout(() => setTimerNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [timerNotice]);
  const setDeviceTimer = (entityId: string, minutes: number) => {
    void deviceTimers.setTimer(entityId, minutes).then((done) => {
      if (!done) setTimerNotice(dt('timerFailed'));
    });
  };
  const scheduleDeviceTimer = (entityId: string, startsAt: number, minutes: number) => {
    void deviceTimers.scheduleTimer(entityId, startsAt, minutes).then((done) => {
      if (!done) setTimerNotice(dt('timerFailed'));
    });
  };
  const climates = useClimateCommands({ demo, states, onCallService });
  const climateIds = React.useMemo(() => Object.keys(states).filter((entityId) => entityId.startsWith('climate.')), [states]);
  const sensorIds = React.useMemo(
    () => Object.keys(states).filter((entityId) => sensorKindOf(entityId, states[entityId]) !== null),
    [states],
  );
  const sensorModels = React.useMemo(() => {
    const deviceIdOf = (entityId: string) => registry.registryEntityById.get(entityId)?.deviceId ?? null;
    return new Map(
      sensorIds.map((entityId) => {
        const batteryId = findBatterySensor(entityId, states, deviceIdOf);
        const level = batteryId ? Number(states[batteryId]?.state) : Number.NaN;
        return [entityId, toSensorModel(entityId, states[entityId], { battery: Number.isFinite(level) ? level : null }) as SensorModel];
      }),
    );
  }, [registry.registryEntityById, sensorIds, states]);
  const sensorModelOf = React.useCallback((entityId: string) => sensorModels.get(entityId) as SensorModel, [sensorModels]);

  // Security: a lock shows what it was asked until Home Assistant says it moved.
  const securityIds = React.useMemo(
    () => Object.keys(states).filter((entityId) => {
      const kind = securityKindOf(entityId, states[entityId]);
      return kind !== null && (kind !== 'camera' || demo || canViewCameras);
    }),
    [states, demo, canViewCameras],
  );
  const [lockPending, setLockPending] = React.useState<Record<string, { lock: LockState; from: string; at: number | null }>>({});
  const demoLockTimers = React.useRef(new Map<string, number[]>());
  React.useEffect(() => {
    const timers = demoLockTimers.current;
    return () => timers.forEach((list) => list.forEach((timer) => window.clearTimeout(timer)));
  }, []);
  const securityModels = React.useMemo(() => {
    const deviceIdOf = (entityId: string) => registry.registryEntityById.get(entityId)?.deviceId ?? null;
    return new Map(
      securityIds.map((entityId) => {
        const batteryId = findBatterySensor(entityId, states, deviceIdOf);
        const level = batteryId ? Number(states[batteryId]?.state) : Number.NaN;
        const model = toSecurityModel(entityId, states[entityId], { battery: Number.isFinite(level) ? level : null }) as SecurityModel;
        const pending = lockPending[entityId];
        const stillPending = pending && `${states[entityId]?.state ?? ''}` === pending.from;
        return [
          entityId,
          stillPending ? { ...model, lock: pending.lock, active: pending.lock !== 'locked' && pending.lock !== 'locking', changedAt: pending.at } : model,
        ];
      }),
    );
  }, [lockPending, registry.registryEntityById, securityIds, states]);
  const securityModelOf = React.useCallback((entityId: string) => securityModels.get(entityId) as SecurityModel, [securityModels]);

  const commandLock = async (model: SecurityModel, command: LockCommand, code?: string): Promise<boolean> => {
    const entityId = model.entityId;
    const from = `${states[entityId]?.state ?? ''}`;
    const moving = applyLockCommand(model, command).lock as LockState;
    const forget = (lock: LockState) =>
      setLockPending((current) => {
        if (current[entityId]?.lock !== lock || current[entityId]?.from !== from) return current;
        const next = { ...current };
        delete next[entityId];
        return next;
      });
    setLockPending((current) => ({ ...current, [entityId]: { lock: moving, from, at: model.changedAt } }));
    if (demo) {
      // A new command of the same lock replaces what the last one was still to do.
      demoLockTimers.current.get(entityId)?.forEach((timer) => window.clearTimeout(timer));
      const timers: number[] = [];
      demoLockTimers.current.set(entityId, timers);
      const settle = (lock: LockState) => setLockPending((current) => ({ ...current, [entityId]: { lock, from, at: Date.now() } }));
      if (command === 'open') {
        timers.push(
          window.setTimeout(() => {
            settle('open');
            timers.push(window.setTimeout(() => settle('unlocked'), DEMO_DOOR_OPEN_MS));
          }, DEMO_OPEN_MS),
        );
      } else {
        timers.push(window.setTimeout(() => settle(command === 'lock' ? 'locked' : 'unlocked'), DEMO_LOCK_MS));
      }
      return true;
    }
    const call = lockServiceCall(model, command, code);
    const done = onCallService ? await onCallService(call.domain, call.service, call.data).catch(() => false) : false;
    if (!done) forget(moving);
    else window.setTimeout(() => forget(moving), LOCK_WAIT_MS);
    return done;
  };

  // Opening a lock asks first, the same as everywhere (utils/lockSecurityPolicy): holding the ring
  // is the confirmation; a code, when one is needed, comes in the code sheet after the gesture.
  const lockGate = useLockCodeGate({
    states,
    profiles: lockSecurityProfiles,
    deviceAuthUser,
    confirmedByGesture: true,
    run: (entityId, command, code) => commandLock(securityModelOf(entityId), command, code),
  });
  const requestLock = (entityId: string, command: LockCommand) =>
    lockGate.request(entityId, securityModelOf(entityId).name, command) ? undefined : false;

  const protectedSet = React.useMemo(() => new Set(protectedIds), [protectedIds]);

  function sectionItems<M>(ids: string[], modelOf: (entityId: string) => M, attention: (model: M) => boolean, active: (model: M) => boolean, name: (model: M) => string) {
    if (!activeRoom) return [];
    const ranks = pinRanks(pinnedByRoom[activeRoom.id] ?? []);
    const hidden = new Set(hiddenRoomEntitiesByRoom[activeRoom.id] ?? []);
    return ids
      .filter((entityId) => roomOf(entityId) === activeRoom.id)
      .map((entityId) => {
        const model = modelOf(entityId);
        return {
          id: entityId,
          name: name(model),
          pinRank: ranks.get(entityId) ?? null,
          needsAttention: attention(model),
          active: active(model),
          hidden: hidden.has(entityId),
          model,
        };
      });
  }

  const roomItems: RoomLightItem[] = sectionItems(
    lightIds,
    lights.modelOf,
    (model) => !model.available,
    (model) => model.available && model.on,
    (model) => model.name,
  );
  const deviceItems: RoomDeviceItem[] = sectionItems(
    deviceIds,
    devices.modelOf,
    (model) => !model.available || isStandby(model),
    (model) => model.available && model.on,
    (model) => model.name,
  );
  const sensorItems: RoomSensorItem[] = sectionItems(
    sensorIds,
    sensorModelOf,
    sensorNeedsAttention,
    () => false,
    (model) => model.name,
  );
  // The cards draw the last 24 hours; a detail draws the period chosen in it.
  const sensorDemoSeries = fx?.demoSensorSeries;
  const roomSensorHistory = useSensorHistory({
    entityIds: sensorItems.filter((item) => item.model.kind !== 'smoke').map((item) => item.id),
    hours: 24,
    onCallApi,
    demoSeries: sensorDemoSeries,
  });

  const candidatesFrom = (ids: string[], nameOf: (entityId: string) => string): SectionCandidate[] =>
    activeRoom
      ? ids
          .filter((entityId) => (demo || registry.visibleEntityIds.has(entityId)) && roomOf(entityId) !== activeRoom.id)
          .map((entityId) => {
            const room = roomOf(entityId);
            return { id: entityId, name: nameOf(entityId), roomName: room ? roomNameById.get(room) ?? null : null };
          })
          .sort(byRoomThenName)
      : [];
  const candidates = candidatesFrom(lightIds, (entityId) => lights.modelOf(entityId).name);
  const deviceCandidates = candidatesFrom(deviceIds, (entityId) => devices.modelOf(entityId).name);
  const climateCandidates = candidatesFrom(climateIds, (entityId) => climates.modelOf(entityId).name);
  const sensorCandidates = candidatesFrom(sensorIds, (entityId) => sensorModelOf(entityId).name);

  // Scenes: the snapshots that undo them are scenes too, kept out of sight.
  const sceneIds = React.useMemo(
    () => Object.keys(states).filter((entityId) => entityId.startsWith('scene.') && !entityId.startsWith('scene.domus_undo_')),
    [states],
  );
  const [sceneRanAt, setSceneRanAt] = React.useState<Record<string, number | null>>({});
  const [applyingSceneId, setApplyingSceneId] = React.useState<string | null>(null);
  const [sceneUndo, setSceneUndo] = React.useState<{ roomId: string; name: string; sceneId: string; previous: number | null } | null>(null);
  const sceneModelOf = React.useCallback(
    (entityId: string) => {
      const model = toSceneModel(entityId, states[entityId]);
      return entityId in sceneRanAt ? { ...model, ranAt: sceneRanAt[entityId] } : model;
    },
    [sceneRanAt, states],
  );
  const sceneItems: RoomSceneItem[] = sectionItems(sceneIds, sceneModelOf, () => false, () => false, (model) => model.name);
  const activeSceneId = activeSceneOf(sceneItems.map((item) => item.model));
  const sceneCandidates = candidatesFrom(sceneIds, (entityId) => sceneModelOf(entityId).name);

  // Locks and cameras, which are used, come before the sensors that only watch.
  const securityItems: RoomSecurityItem[] = sectionItems(
    securityIds,
    securityModelOf,
    securityWarns,
    (model) => motionNow(model) || model.kind === 'lock' || model.kind === 'camera',
    (model) => model.name,
  );
  const securityCandidates = candidatesFrom(securityIds, (entityId) => securityModelOf(entityId).name);
  const roomAlerts = securityItems.filter((item) => !item.hidden && securityAlerts(item.model));
  // The rooms with something open, wet or stuck show a dot on their pill.
  const alertRoomIds = React.useMemo(() => {
    const ids = new Set<string>();
    securityIds.forEach((entityId) => {
      const room = roomOf(entityId);
      if (room && !(hiddenRoomEntitiesByRoom[room] ?? []).includes(entityId) && securityAlerts(securityModelOf(entityId))) ids.add(room);
    });
    return ids;
  }, [hiddenRoomEntitiesByRoom, roomOf, securityIds, securityModelOf]);
  // The cameras of the room, as the camera viewer of the Rooms page shows them.
  const roomCameras: CameraViewerItem[] = securityItems
    .filter((item) => item.model.kind === 'camera')
    .map((item) => {
      if (demo) return { entityId: item.id, name: item.model.name, statusLabel: dt('cameraLive') };
      const entity = states[item.id];
      const camera = buildCameraCardModel({ entityId: item.id, title: item.model.name, status: entity?.state } as Widget, entity);
      return {
        entityId: item.id,
        name: camera.title,
        statusLabel: camera.statusLabel,
        subtitle: camera.subtitle,
        streamUrl: camera.streamUrl,
        snapshotUrl: camera.imageUrl,
        isOffline: !camera.isAvailable,
        supportsPtz: cameraPtzEntityIds.includes(item.id),
      };
    });

  React.useEffect(() => {
    if (!applyingSceneId) return undefined;
    const timer = window.setTimeout(() => setApplyingSceneId(null), SCENE_APPLYING_MS);
    return () => window.clearTimeout(timer);
  }, [applyingSceneId]);
  React.useEffect(() => {
    if (!sceneUndo) return undefined;
    const timer = window.setTimeout(() => setSceneUndo(null), SCENE_UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [sceneUndo]);

  /** Runs a scene, after a snapshot of what it changes so it can be undone for a few seconds. */
  const runScene = async (model: SceneModel) => {
    if (!activeRoom) return;
    setApplyingSceneId(model.entityId);
    setSceneRanAt((current) => ({ ...current, [model.entityId]: Date.now() }));
    setSceneUndo({ roomId: activeRoom.id, name: model.name, sceneId: model.entityId, previous: model.ranAt });
    if (demo || !onCallService) return;
    for (const call of runSceneCalls(model, activeRoom.id)) {
      await onCallService(call.domain, call.service, call.data);
    }
  };
  const undoScene = () => {
    if (!sceneUndo) return;
    const { roomId, sceneId, previous } = sceneUndo;
    setSceneUndo(null);
    setSceneRanAt((current) => ({ ...current, [sceneId]: previous }));
    if (demo || !onCallService) return;
    const call = undoSceneCall(roomId);
    void onCallService(call.domain, call.service, call.data);
  };

  // The main unit of the room is the one that does the most (an air conditioner before a radiator valve).
  const roomClimates: ClimateModel[] = React.useMemo(() => {
    if (!activeRoom) return [];
    const hidden = new Set(hiddenRoomEntitiesByRoom[activeRoom.id] ?? []);
    return climateIds
      .filter((entityId) => roomOf(entityId) === activeRoom.id && !hidden.has(entityId))
      .map((entityId) => climates.modelOf(entityId))
      .sort((a, b) => b.modes.length - a.modes.length || a.name.localeCompare(b.name));
  }, [activeRoom, climateIds, climates, hiddenRoomEntitiesByRoom, roomOf]);

  // Media: the room shows one player, the one chosen unless another starts playing on its own.
  const media = useMediaPlayerCommands({ demo, states, onCallService });
  const resolveAssetUrl = useAmbientAssetUrl();
  const mediaIds = React.useMemo(() => Object.keys(states).filter((entityId) => entityId.startsWith('media_player.')), [states]);
  const roomPlayers: MediaModel[] = activeRoom
    ? mediaIds
        .filter((entityId) => roomOf(entityId) === activeRoom.id && !(hiddenRoomEntitiesByRoom[activeRoom.id] ?? []).includes(entityId))
        .map((entityId) => media.modelOf(entityId))
    : [];
  const chosenPlayer = roomPlayers.find((model) => model.entityId === (activeRoom ? chosenPlayerByRoom[activeRoom.id] : null)) ?? null;
  const shownPlayer =
    chosenPlayer && (chosenPlayer.playing || !roomPlayers.some((model) => model.playing)) ? chosenPlayer : pickRoomPlayer(roomPlayers, null);
  const pictureOfPlayer = (model: MediaModel) => (model.picture ? resolveAssetUrl(model.picture) ?? null : null);
  const mediaGroupCandidates: MediaGroupCandidate[] = shownPlayer
    ? mediaIds
        .filter((entityId) => entityId !== shownPlayer.entityId && media.modelOf(entityId).supports.group && media.modelOf(entityId).available)
        .map((entityId) => {
          const room = roomOf(entityId);
          return { entityId, name: media.modelOf(entityId).name, roomName: room ? roomNameById.get(room) ?? null : null, volume: media.modelOf(entityId).volume };
        })
    : [];

  const mediaCandidates = candidatesFrom(mediaIds, (entityId) => media.modelOf(entityId).name);

  /** A media command; the demo, which has no player to ask, moves through its own tracks. */
  const actOnMedia = (entityId: string, action: MediaAction) => {
    const tracks = fx?.DEMO_MEDIA_TRACKS[entityId];
    if (tracks && (action.type === 'next' || action.type === 'previous')) {
      const model = media.modelOf(entityId);
      const index = Math.max(0, tracks.findIndex(([title]) => title === model.title));
      const [title, artist, duration] = tracks[(index + (action.type === 'next' ? 1 : tracks.length - 1)) % tracks.length];
      media.act(entityId, { type: 'show_track', title, artist, duration });
      return;
    }
    media.act(entityId, action);
  };
  /** Shows another player; the one playing pauses, as the board says. */
  const pickPlayer = (entityId: string) => {
    if (!activeRoom) return;
    const playing = roomPlayers.find((model) => model.playing && model.entityId !== entityId);
    if (playing && shownPlayer?.entityId !== entityId) actOnMedia(playing.entityId, { type: 'play_pause' });
    setChosenPlayerByRoom((current) => ({ ...current, [activeRoom.id]: entityId }));
    setMediaSheet(null);
  };
  /** Starts a player that is off from one of its sources: on first, then the source. */
  const startFromSource = async (model: MediaModel, source: string) => {
    setMediaSheet(null);
    if (!demo && onCallService) await onCallService('media_player', 'turn_on', { entity_id: model.entityId });
    actOnMedia(model.entityId, { type: 'source', source });
  };

  /** Device commands; a protected plug asks before it turns off. */
  const actOnDevice = (entityId: string, action: DeviceAction) => {
    if (action.type === 'turn_off' && protectedSet.has(entityId)) {
      setConfirmOffId(entityId);
      return;
    }
    devices.act(entityId, action);
  };

  const canMove = demo || Boolean(canManageRooms && haConnected && onCallApi && activeRoom?.source === 'ha');
  const moveRooms = React.useMemo(
    () => allRoomTabs.filter((tab) => tab.id !== activeRoom?.id && (demo || tab.source === 'ha')).map(({ id, name }) => ({ id, name })),
    [activeRoom?.id, allRoomTabs, demo],
  );

  const placeAccessories = async (ids: string[], areaId: string | null) => {
    if (!activeRoom || ids.length === 0) return false;
    if (demo) {
      setDemoRoomByEntity((current) => {
        const next = { ...current };
        ids.forEach((id) => {
          if (areaId) next[id] = areaId;
          else delete next[id];
        });
        return next;
      });
      return true;
    }
    if (!onCallApi) return false;
    // An accessory that only follows its device leaves the room with the device.
    const targets: RoomAreaTarget[] = ids.map((id) => {
      const entry = registry.registryEntityById.get(id);
      return areaId === null && entry?.deviceId && !entry.areaId
        ? { kind: 'device', deviceId: entry.deviceId, entityIds: [id] }
        : { kind: 'entity', entityIds: [id] };
    });
    setBusy(true);
    setError(null);
    try {
      await assignRoomAreaTargets(onCallApi, targets, areaId, (id) => Boolean(registry.registryEntityById.get(id)?.areaId));
      await registry.refresh();
      return true;
    } catch {
      setError(dt('updateFailed'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const leaveRoom = (ids: string[]) => {
    if (!activeRoom) return;
    setPinnedByRoom((current) => withoutIds(current, activeRoom.id, ids));
    setHiddenRoomEntitiesByRoom((current) => withoutIds(current, activeRoom.id, ids));
  };

  const activeArea = React.useMemo(
    () => (activeRoom?.source === 'ha' ? areas.find((area) => area.area_id === activeRoom.id) ?? null : null),
    [activeRoom, areas],
  );
  const roomEntityIds = React.useMemo(() => {
    if (!activeRoom) return [];
    if (demo) return Object.keys(states).filter((entityId) => roomOf(entityId) === activeRoom.id);
    return Object.keys(haStates).filter((entityId) => registry.entityAreaByEntityId[entityId] === activeRoom.id);
  }, [activeRoom, demo, haStates, registry.entityAreaByEntityId, roomOf, states]);
  const buckets = React.useMemo(() => bucketRoomEntities(roomEntityIds), [roomEntityIds]);

  // The glows of the Dynamic background follow the room: the colour chosen for it, else its picture, icon or name.
  const pictureColor = useRoomPictureColor(activeArea?.area_id, activeArea?.picture);
  const chosenGlow = activeRoom ? layout.looks[activeRoom.id]?.glow : undefined;
  useAmbient(
    activeRoom
      ? chosenGlow !== undefined
        ? { a: ROOM_GLOWS[chosenGlow][0], b: ROOM_GLOWS[chosenGlow][1], intensity: 'base' }
        : resolveRoomAmbient({ id: activeRoom.id, name: activeRoom.name, icon: activeArea?.icon ?? layout.looks[activeRoom.id]?.icon, picture: activeArea?.picture }, pictureColor)
      : null,
  );

  const houseReading = houseSnapshot?.rooms.find((room) => room.roomId === activeRoom?.id);
  const readings = fx
    ? (activeRoom && fx.DEMO_ROOM_READINGS[activeRoom.id]) || {}
    : activeRoom?.source === 'ha'
      ? { temperature: houseReading?.temperature.available ? houseReading.temperature.value : undefined,
          humidity: houseReading?.humidity.available ? houseReading.humidity.value : undefined }
      : resolveRoomClimateReadings(activeArea, buckets.sensors, haStates);
  const activeCount =
    roomItems.filter((item) => item.active).length +
    deviceItems.filter((item) => item.active).length +
    roomClimates.filter(climateIsOn).length +
    roomPlayers.filter((model) => model.playing).length;
  // A room with nothing in it says so, and how to fill it, instead of an empty Lights section.
  const roomIsEmpty =
    roomItems.length === 0 &&
    deviceItems.length === 0 &&
    sensorItems.length === 0 &&
    roomClimates.length === 0 &&
    !buckets.climates.some((entityId) => entityId.startsWith('climate.')) &&
    sceneItems.length === 0 &&
    securityItems.length === 0 &&
    roomPlayers.length === 0;
  const hasReadings = typeof readings.temperature === 'number' || typeof readings.humidity === 'number';
  // "Tutto spento" says nothing in a room with nothing to switch on.
  const activeLine = roomIsEmpty ? null : activeCount === 0 ? dt('activeNone') : activeCount === 1 ? dt('activeOne') : dt('activeMany', { count: activeCount });
  // No temperature and no humidity: the line says so instead of leaving the room without them.
  const subtitle = hasReadings
    ? [
        typeof readings.temperature === 'number' ? formatDegrees(readings.temperature, locale) : null,
        typeof readings.humidity === 'number' ? dt('humidityPct', { pct: Math.round(readings.humidity) }) : null,
        activeLine,
      ]
        .filter(Boolean)
        .join(' · ')
    : activeLine
      ? `${dt('noSensor')} · ${activeLine}`
      : dt('noSensorRoom');

  const climate = climateGlance(buckets, states);
  const litCount = roomItems.filter((item) => item.model.available && item.model.on).length;
  const climateStatus = (glance: ClimateGlance) => {
    const degrees = (value?: number) => (typeof value === 'number' ? formatDegrees(value, locale) : '');
    if (glance.mode === 'off') return dt('climateOff');
    if (glance.mode === 'heat') return glance.target !== undefined ? dt('climateHeatTo', { t: degrees(glance.target) }) : dt('sectionClimate');
    if (glance.mode === 'cool') return glance.target !== undefined ? dt('climateCoolTo', { t: degrees(glance.target) }) : dt('sectionClimate');
    if (glance.mode === 'heat_cool') {
      return glance.low !== undefined && glance.high !== undefined
        ? dt('climateAutoRange', { low: degrees(glance.low).replace('°', ''), high: degrees(glance.high) })
        : dt('climateAuto');
    }
    return glance.mode === 'dry' ? dt('climateDry') : dt('climateFan');
  };
  const chips: StatusChip[] = [
    ...(roomAlerts.length > 0
      ? [
          {
            key: 'security' as const,
            title: dt('chipSecurity'),
            status:
              roomAlerts.length === 1
                ? `${roomAlerts[0].model.name} · ${securityStatus(roomAlerts[0].model, dt)}`
                : dt('securityAlertsMany', { count: roomAlerts.length }),
            tone: 'security',
            target: 'rooms-security',
          },
        ]
      : []),
    ...(climate
      ? [{ key: 'climate' as const, title: dt('chipClimate'), status: climateStatus(climate), tone: CLIMATE_TONE[climate.mode], target: 'rooms-climate' }]
      : []),
    ...(roomItems.length > 0
      ? [
          {
            key: 'lights' as const,
            title: dt('chipLights'),
            status: litCount === 0 ? dt('lightsAllOff') : litCount === 1 ? dt('lightsOnOne') : dt('lightsOnMany', { count: litCount }),
            tone: litCount > 0 ? 'light' : 'idle',
            target: 'rooms-lights',
          },
        ]
      : []),
    ...(typeof readings.humidity === 'number'
      ? [
          {
            key: 'humidity' as const,
            title: dt('chipHumidity'),
            status: `${Math.round(readings.humidity)}%`,
            tone: 'humidity',
            target: buckets.sensors.length > 0 ? 'rooms-environment' : null,
          },
        ]
      : []),
    ...(roomPlayers.some((model) => model.playing)
      ? [
          {
            key: 'media' as const,
            title: dt('chipMedia'),
            status: roomPlayers.find((model) => model.playing)?.title ?? dt('playing'),
            tone: 'media',
            target: 'rooms-media',
          },
        ]
      : []),
  ];

  // Each room's icon and colour, for the pills and "Stanze e sezioni".
  const iconOfRoom = (tab: RoomTab) =>
    roomIconKind(tab.source === 'ha' ? areaById.get(tab.id)?.icon : layout.looks[tab.id]?.icon, tab.name);
  const glowOfRoom = (tab: RoomTab): [string, string] => {
    const chosen = layout.looks[tab.id]?.glow;
    if (chosen !== undefined) return ROOM_GLOWS[chosen];
    const area = areaById.get(tab.id);
    const ambient = resolveRoomAmbient({ id: tab.id, name: tab.name, icon: area?.icon ?? layout.looks[tab.id]?.icon, picture: area?.picture });
    return [ambient.a, ambient.b];
  };
  const visibleRooms = allRoomTabs.filter((tab) => !layout.looks[tab.id]?.hidden);
  const floorOptions: FloorOption[] = [
    { id: 'all', name: dt('wholeHome'), roomCount: visibleRooms.length },
    ...management.floors.map((floor) => ({
      id: floor.id,
      name: floor.name,
      roomCount: visibleRooms.filter((tab) => floorOfRoom(tab) === floor.id).length,
    })),
  ];
  const pills = roomTabs.map((tab) => ({
    id: tab.id,
    name: tab.name,
    icon: iconOfRoom(tab),
    alert: alertRoomIds.has(tab.id),
  }));

  const addCandidates = React.useMemo<AccessoryCandidate[]>(() => {
    if (!activeRoom) return [];
    if (demo) {
      return [
        ...candidates.map((candidate) => ({ ...candidate, kind: dt('chipLights') })),
        ...deviceCandidates.map((candidate) => ({ ...candidate, kind: dt('sectionDevices') })),
        ...climateCandidates.map((candidate) => ({ ...candidate, kind: dt('sectionClimate') })),
        ...sensorCandidates.map((candidate) => ({ ...candidate, kind: dt('sectionEnvironment') })),
        ...sceneCandidates.map((candidate) => ({ ...candidate, kind: dt('sectionScenes') })),
        ...securityCandidates.map((candidate) => ({ ...candidate, kind: dt('sectionSecurity') })),
        ...mediaCandidates.map((candidate) => ({ ...candidate, kind: dt('sectionMedia') })),
      ].sort(byRoomThenName);
    }
    // Sensors are offered by kind, not every sensor of the home.
    const sectionKeyOf = (entityId: string) =>
      ADDABLE_DOMAINS[entityId.split('.')[0]] ??
      (sensorKindOf(entityId, haStates[entityId])
        ? 'sectionEnvironment'
        : securityKindOf(entityId, haStates[entityId])
          ? 'sectionSecurity'
          : null);
    return Object.keys(haStates)
      .filter((entityId) => sectionKeyOf(entityId) && registry.visibleEntityIds.has(entityId) &&
        (registry.unassignedEntityIds.has(entityId) || registry.entityAreaByEntityId[entityId] !== activeRoom.id))
      .map((entityId) => {
        const room = registry.entityAreaByEntityId[entityId];
        return {
          id: entityId,
          name: getEntityFriendlyName(entityId, haStates[entityId]),
          roomName: room ? roomNameById.get(room) ?? null : null,
          kind: dt(sectionKeyOf(entityId) as NonNullable<ReturnType<typeof sectionKeyOf>>),
        };
      })
      .sort(byRoomThenName);
  }, [activeRoom, candidates, climateCandidates, demo, deviceCandidates, dt, haStates, mediaCandidates, registry.entityAreaByEntityId, registry.unassignedEntityIds, registry.visibleEntityIds, roomNameById, sceneCandidates, securityCandidates, sensorCandidates]);
  const hasClimate = buckets.climates.some((entityId) => entityId.startsWith('climate.'));
  const hasSide = hasClimate || sensorItems.length > 0;
  const hasSecurity = securityItems.length > 0;
  const hasMedia = shownPlayer !== null;

  const renderLight = (item: RoomLightItem, context: { editing: boolean; selected: boolean; onSelect: () => void }) => (
    <LightCard
      model={item.model}
      format="U×2"
      timer={deviceTimers.timers[item.id]}
      scheduledTimer={deviceTimers.scheduled[item.id]}
      timerNow={deviceTimers.now}
      editing={context.editing}
      selected={context.selected}
      onAction={(action) => lights.act(item.id, action)}
      onOpenPanel={() => setPanel({ kind: 'lights', id: item.id })}
      onSelect={context.onSelect}
    />
  );
  const renderDevice = (item: RoomDeviceItem, context: { editing: boolean; selected: boolean; onSelect: () => void }) => (
    <DeviceCard
      model={item.model}
      format="U×2"
      protectedPlug={protectedSet.has(item.id)}
      timer={deviceTimers.timers[item.id]}
      scheduledTimer={deviceTimers.scheduled[item.id]}
      timerNow={deviceTimers.now}
      editing={context.editing}
      selected={context.selected}
      onAction={(action) => actOnDevice(item.id, action)}
      onOpenPanel={() => setPanel({ kind: 'devices', id: item.id })}
      onSelect={context.onSelect}
    />
  );
  const sectionHandlers = activeRoom
    ? {
        onPin: (ids: string[]) => {
          setPinnedByRoom((current) => {
            const next = { ...current, [activeRoom.id]: togglePinned(current[activeRoom.id] ?? [], ids) };
            if (next[activeRoom.id].length === 0) delete next[activeRoom.id];
            return next;
          });
          // In evidence means visible.
          setHiddenRoomEntitiesByRoom((current) => withoutIds(current, activeRoom.id, ids));
        },
        onToggleHidden: (ids: string[], hide: boolean) => {
          if (hide) {
            setHiddenRoomEntitiesByRoom((current) => ({
              ...current,
              [activeRoom.id]: Array.from(new Set([...(current[activeRoom.id] ?? []), ...ids])),
            }));
            setPinnedByRoom((current) => withoutIds(current, activeRoom.id, ids));
          } else {
            setHiddenRoomEntitiesByRoom((current) => withoutIds(current, activeRoom.id, ids));
          }
        },
        onMove: async (ids: string[], roomId: string) => {
          const done = await placeAccessories(ids, roomId);
          if (done) leaveRoom(ids);
          return done;
        },
        onRemove: async (ids: string[]) => {
          const done = await placeAccessories(ids, null);
          if (done) leaveRoom(ids);
          return done;
        },
        onAdd: async (ids: string[]) => {
          const done = await placeAccessories(ids, activeRoom.id);
          if (done) setHiddenRoomEntitiesByRoom((current) => withoutIds(current, activeRoom.id, ids));
          return done;
        },
      }
    : null;
  const panelLight = panel?.kind === 'lights' ? lights.modelOf(panel.id) : null;
  const panelDevice = panel?.kind === 'devices' ? devices.modelOf(panel.id) : null;
  const panelPlugId = panelDevice && (panelDevice.kind === 'outlet' || panelDevice.kind === 'switch') ? panelDevice.entityId : null;
  const panelEnergySource = React.useMemo(
    () => (panelPlugId ? findEnergySource(panelPlugId, states, powerSensorOf(panelPlugId), deviceIdOf) : null),
    [deviceIdOf, panelPlugId, powerSensorOf, states],
  );
  const panelEnergy = usePlugEnergy({ source: panelEnergySource, onCallApi, demoEnergy: fx?.demoPlugEnergy });
  const panelClimate = panel?.kind === 'climate' ? climates.modelOf(panel.id) : null;
  const panelSensor = panel?.kind === 'sensors' ? sensorModelOf(panel.id) ?? null : null;
  const renderScene = (item: RoomSceneItem, context: { editing: boolean; selected: boolean; onSelect: () => void }) => (
    <SceneCard
      model={item.model}
      active={activeSceneId === item.id}
      applying={applyingSceneId === item.id}
      editing={context.editing}
      selected={context.selected}
      hiddenItem={item.hidden}
      onRun={() => void runScene(item.model)}
      onSelect={context.onSelect}
    />
  );
  // The same sensor card as the Dashboard (SensorFamilyCard), so a sensor looks alike in both.
  const renderSensor = (item: RoomSensorItem, context: { editing: boolean; selected: boolean; onSelect: () => void }) => {
    return (
      <React.Suspense fallback={<GlassSkeleton shape="card" className="h-full w-full" />}>
        <RoomSensorCard
          entityId={item.model.entityId}
          entity={states[item.model.entityId]}
          name={item.model.name}
          battery={item.model.battery}
          history={roomSensorHistory.points[item.id] ?? []}
          format="U×3"
          editing={context.editing}
          selected={context.selected}
          hiddenItem={item.hidden}
          onOpen={() => setPanel({ kind: 'sensors', id: item.id })}
          onSelect={context.onSelect}
        />
      </React.Suspense>
    );
  };
  const confirmDevice = confirmOffId ? devices.modelOf(confirmOffId) : null;

  const pictureOf = (entityId: string) => roomCameras.find((camera) => camera.entityId === entityId)?.snapshotUrl ?? null;
  const renderSecurity = (item: RoomSecurityItem, context: { editing: boolean; selected: boolean; onSelect: () => void }) => (
    <SecurityCard
      model={item.model}
      pictureUrl={item.model.kind === 'camera' ? pictureOf(item.id) : null}
      editing={context.editing}
      selected={context.selected}
      hiddenItem={item.hidden}
      onOpen={() => (item.model.kind === 'camera' ? setCameraOpenId(item.id) : setPanel({ kind: 'security', id: item.id }))}
      onLockCommand={(command) => requestLock(item.id, command)}
      onSelect={context.onSelect}
    />
  );
  const panelSecurity = panel?.kind === 'security' ? securityModelOf(panel.id) ?? null : null;
  const panelCamera = cameraOpenId ? roomCameras.find((camera) => camera.entityId === cameraOpenId) ?? null : null;
  const panelServices = React.useMemo(
    () => (onCallApi && onCallService ? { callApi: onCallApi as PanelApiCall, subscribeApi: onSubscribeApi, callService: onCallService, houseConnected: haConnected && !demo } : null),
    [onCallApi, onSubscribeApi, onCallService, haConnected, demo],
  );
  // The states all panels share, with the entity behind the panel.
  const withLive = (entityId: string, render: (live: PanelLive, stale: boolean) => React.ReactNode) => (
    <PanelServicesProvider value={panelServices}>
      <PanelLiveGate entityId={entityId} entity={states[entityId]} states={states}>
        {render}
      </PanelLiveGate>
    </PanelServicesProvider>
  );
  const panelSecurityHistory = useStateHistory({
    entityId: panelSecurity && (panelSecurity.kind === 'lock' || demo) && panelSecurity.kind !== 'camera' ? panelSecurity.entityId : null,
    changedAt: panelSecurity?.changedAt,
    onCallApi,
    demoHistory: fx?.demoSecurityHistory,
  });

  // Who changes what: an area needs Home Assistant; the demo's own rooms change their look, not their name.
  const canEditRoom = (room: RoomTab | null): room is RoomTab =>
    room !== null && management.canManage && (room.source === 'custom' || management.canManageHa);
  const temperatureSensors = sensorOptionsOf(haStates, registry.topology, 'temperature');
  const humiditySensors = sensorOptionsOf(haStates, registry.topology, 'humidity');
  const sheetRoom = roomSheet?.room ?? null;
  /** A new room; from Impostazioni › Piani e stanze, already on the floor of its group. */
  const newRoom = (floorId?: string) => {
    management.clearError();
    setRoomSheet({ room: null, floorId });
  };
  const openManage = () => {
    management.clearError();
    setManageTab('rooms');
  };
  const closeManage = () => {
    setManageTab(null);
    if (requestedManageTab) onNavigate?.('/rooms');
  };
  const openEditRoom = (room: RoomTab) => {
    management.clearError();
    setRoomSheet({ room });
  };
  const openNewFloor = () => {
    management.clearError();
    setFloorSheet({ floor: null });
  };
  const openEditFloor = (floor: FloorChoice) => {
    management.clearError();
    setFloorSheet({ floor });
  };

  /** Saves the sheet: name, icon and floor of an area in Home Assistant; the rest, and all of a local room, here. */
  const saveRoomSheet = async (room: RoomTab | null, { draft, look }: RoomSheetResult) => {
    const demoRoom = room !== null && DEMO_ROOM_IDS.has(room.id);
    const roomId = demoRoom ? room.id : await management.saveRoom(room, draft);
    if (!roomId) return false;
    const local = demoRoom || (room ? room.source === 'custom' : !management.canManageHa);
    updateLayout((current) => {
      const next: RoomLook = { ...(current.looks[roomId] ?? {}) };
      if (local) {
        if (draft.icon) next.icon = draft.icon;
        else delete next.icon;
        next.floor = draft.floorId || null;
      }
      if (look.glow === undefined) delete next.glow;
      else next.glow = look.glow;
      if (look.hidden) next.hidden = true;
      else delete next.hidden;
      return { ...current, looks: { ...current.looks, [roomId]: next } };
    });
    return true;
  };
  const deleteRoomSheet = async (room: RoomTab) => {
    const done = await management.deleteRoom(room);
    if (done) {
      updateLayout((current) => {
        const looks = { ...current.looks };
        delete looks[room.id];
        const rooms = { ...current.sections.rooms };
        delete rooms[room.id];
        return { ...current, order: current.order.filter((id) => id !== room.id), looks, sections: { ...current.sections, rooms } };
      });
    }
    return done;
  };

  // "Stanze e sezioni": rooms in the order of the bar, with what the board shows of each.
  const deviceCountByRoom = new Map<string, number>();
  [...lightIds, ...deviceIds, ...climateIds, ...sensorIds, ...securityIds, ...mediaIds].forEach((entityId) => {
    const room = roomOf(entityId);
    if (room) deviceCountByRoom.set(room, (deviceCountByRoom.get(room) ?? 0) + 1);
  });
  const managedRooms: ManagedRoom[] = allRoomTabs.map((tab) => ({
    tab,
    floorId: floorOfRoom(tab),
    icon: iconOfRoom(tab),
    glow: glowOfRoom(tab),
    hidden: Boolean(layout.looks[tab.id]?.hidden),
    devices: deviceCountByRoom.get(tab.id) ?? 0,
    editable: canEditRoom(tab),
  }));
  // The order of the rooms is DomusUI's own: Home Assistant does not order its areas.
  const reorderRoom = (roomId: string, direction: -1 | 1) => {
    updateLayout((current) => ({ ...current, order: moveRoom(allRoomTabs, roomId, direction, floorOfRoom) }));
  };
  const sectionLayout = sectionsFor(layout, activeRoom?.id);
  const ord = Object.fromEntries(sectionLayout.order.map((key, index) => [key, index])) as Record<LayoutSection, number>;
  const shows = (key: LayoutSection) => !sectionLayout.hidden[key];
  const orderStyle = (key: LayoutSection) => ({ '--ord': ord[key] }) as React.CSSProperties;
  const showClimate = shows('climate') && (roomClimates.length > 0 || hasClimate);
  const showSensors = shows('sensors') && sensorItems.length > 0;

  // The editors of a room and of a floor: from Impostazioni in its sheet, in Stanze in the panel of the page.
  const editorSheet = (isOpen: boolean, onClose: () => void, title: string, body: React.ReactNode) => (fromSettings ? (
    <GlassSheet layout="auto" isOpen={isOpen} onClose={onClose} title={title}>{body}</GlassSheet>
  ) : (
    <PanelHost fitContent presentation={phone ? 'sheet' : 'dialog'} isOpen={isOpen} onClose={onClose} title={title}>{body}</PanelHost>
  ));

  const roomSheetLayer = (
    <>
      {lockGate.sheet.isOpen ? (
        <React.Suspense fallback={<GlassSheetSkeleton title={lockGate.sheet.title} onClose={lockGate.sheet.close} />}>
          <GlassCodeSheet
            isOpen
            onClose={lockGate.sheet.close}
            title={lockGate.sheet.title}
            mode={lockGate.sheet.mode}
            codeLabel={t('home.security.lockCode')}
            confirmLabel={lockGate.sheet.confirmLabel}
            deleteLabel={t('lockCode.delete')}
            showLabel={t('lockCode.show')}
            hideLabel={t('lockCode.hide')}
            note={lockGate.sheet.note}
            error={lockGate.sheet.error}
            busy={lockGate.sheet.busy}
            onSubmit={lockGate.sheet.submit}
          />
        </React.Suspense>
      ) : null}
      {manageTab && !fromSettings ? (
        <Deferred>
          <RoomsManagePage
            tab={manageTab}
            onTab={setManageTab}
            currentRoom={activeRoom}
            rooms={managedRooms}
            floors={management.floors}
            canManageRooms={management.canManage}
            canManageFloors={management.canManageFloors}
            sectionsAll={layout.sections.all}
            sectionsRoom={activeRoom ? layout.sections.rooms[activeRoom.id] ?? null : null}
            busy={management.busy}
            error={roomSheet || floorSheet ? null : management.error}
            onClose={closeManage}
            onNewRoom={() => newRoom()}
            onEditRoom={openEditRoom}
            onMoveRoom={reorderRoom}
            onNewFloor={openNewFloor}
            onEditFloor={openEditFloor}
            onMoveFloor={(floorId, direction) => void management.moveFloor(floorId, direction)}
            onSections={(scope, next) =>
              updateLayout((current) => ({
                ...current,
                sections:
                  scope === 'all' || !activeRoom
                    ? { ...current.sections, all: next }
                    : { ...current.sections, rooms: { ...current.sections.rooms, [activeRoom.id]: next } },
              }))
            }
            onResetRoomSections={() =>
              updateLayout((current) => {
                if (!activeRoom) return current;
                const rooms = { ...current.sections.rooms };
                delete rooms[activeRoom.id];
                return { ...current, sections: { ...current.sections, rooms } };
              })
            }
          />
        </Deferred>
      ) : null}

      {editorSheet(Boolean(floorSheet), () => setFloorSheet(null), floorSheet?.floor?.name ?? rt('newFloor'), floorSheet ? (
        <Deferred>
          <FloorEditPanel
            key={floorSheet.floor?.id ?? 'new'}
            floor={floorSheet.floor}
            haFields={haConnected && !demo}
            roomCount={floorSheet.floor ? managedRooms.filter((room) => room.floorId === floorSheet.floor?.id).length : 0}
            busy={management.busy}
            error={management.error}
            onSave={(draft: FloorDraft) => floorSheet.floor
              ? management.updateFloor(floorSheet.floor.id, draft)
              : management.createFloor(draft)}
            onDelete={async () => {
              if (!floorSheet.floor) return false;
              const floorId = floorSheet.floor.id;
              const done = await management.deleteFloor(floorId);
              if (done && !haConnected) updateLayout((current) => ({
                ...current,
                looks: Object.fromEntries(Object.entries(current.looks).map(([id, look]) => [id, look.floor === floorId ? { ...look, floor: null } : look])),
              }));
              return done;
            }}
            onClose={() => setFloorSheet(null)}
            headless={fromSettings}
          />
        </Deferred>
      ) : null)}

      {editorSheet(Boolean(roomSheet), () => setRoomSheet(null), sheetRoom ? rt('editRoom') : rt('newRoom'), roomSheet ? (
        <Deferred>
          <RoomEditPanel
            key={sheetRoom?.id ?? 'new'}
            room={sheetRoom}
            area={sheetRoom?.source === 'ha' ? areaById.get(sheetRoom.id) ?? null : null}
            look={sheetRoom ? layout.looks[sheetRoom.id] ?? {} : roomSheet.floorId !== undefined ? { floor: roomSheet.floorId || null } : {}}
            fallbackGlow={sheetRoom ? glowOfRoom(sheetRoom) : ROOM_GLOWS[0]}
            haFields={sheetRoom ? sheetRoom.source === 'ha' : management.canManageHa}
            nameLocked={sheetRoom !== null && DEMO_ROOM_IDS.has(sheetRoom.id)}
            floors={management.floors}
            sensors={{ temperature: temperatureSensors, humidity: humiditySensors }}
            canHide={sheetRoom !== null && visibleRooms.some((tab) => tab.id !== sheetRoom.id)}
            canDelete={sheetRoom !== null && !DEMO_ROOM_IDS.has(sheetRoom.id) && (sheetRoom.source === 'ha' || allRoomTabs.length > 1)}
            busy={management.busy}
            error={management.error}
            onSave={(result) => saveRoomSheet(sheetRoom, result)}
            onDelete={() => (sheetRoom ? deleteRoomSheet(sheetRoom) : Promise.resolve(false))}
            onClose={() => setRoomSheet(null)}
            headless={fromSettings}
          />
        </Deferred>
      ) : null)}
    </>
  );

  if (fromSettings) {
    return (
      <>
        <Deferred>
          <SettingsHouseStructurePage
          rooms={managedRooms}
          floors={management.floors}
          canManageRooms={management.canManage}
          canManageFloors={management.canManageFloors}
          loading={isLoading || (haConnected && registry.status === 'loading')}
          unavailable={registry.status === 'unauthorized' ? t('dashboard.save.error.server_unauthorized') : registry.status === 'unavailable' ? rt('haUnavailable') : null}
          busy={management.busy}
          error={roomSheet || floorSheet ? null : management.error}
          onRetry={() => void registry.refresh()}
          onBack={() => onNavigate?.('/settings')}
          onNewRoom={newRoom}
          onEditRoom={openEditRoom}
          onNewFloor={openNewFloor}
          onEditFloor={openEditFloor}
          sheets={roomSheetLayer}
          />
        </Deferred>
      </>
    );
  }

  if (roomTabs.length === 0) {
    if (isLoading || (haConnected && registry.status === 'loading')) return <RoomsLoadingScreen />;
    return (
      <div className="rooms-dashboard dashboard-page-scroll" data-testid="rooms">
        <div className="dashboard-page-content dashboard-page-content-wide flex min-h-[calc(100dvh-5rem)] items-center justify-center px-4">
          <section className="dashboard-content-surface flex w-full max-w-xl flex-col items-center rounded-[2rem] px-6 py-10 text-center">
            <House size={24} aria-hidden="true" className="text-[color:var(--ui-text-secondary)]" />
            <h1 className="mt-5 text-2xl font-semibold tracking-tight text-[color:var(--ui-text-primary)]">
              {registry.status === 'unauthorized' ? t('dashboard.save.error.server_unauthorized') :
                  registry.status === 'unavailable' || registry.status === 'disconnected' ? rt('haUnavailable') : rt('noRooms')}
            </h1>
            {registry.status === 'ready' || demo ? <p className="mt-2 max-w-md text-sm text-[color:var(--ui-text-secondary)]">{rt('noRoomsDescription')}</p> : null}
            {haConnected && (registry.status === 'unavailable' || registry.status === 'unauthorized') ? (
              <GlassButton variant="soft" className="mt-6" onClick={() => void registry.refresh()}>{t('settings.rooms.retry')}</GlassButton>
            ) : null}
            {!isLoading && (registry.status === 'ready' || demo || !haConnected) && management.canManage ? (
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                <GlassButton variant="filled" onClick={() => newRoom()}>
                  <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
                  {rt('newRoom')}
                </GlassButton>
                <GlassButton variant="soft" onClick={openManage}>
                  {rt('roomsAndSections')}
                </GlassButton>
              </div>
            ) : null}
          </section>
        </div>
        {roomSheetLayer}
      </div>
    );
  }

  return (
    <div className="rooms-dashboard dashboard-page-scroll" data-testid="rooms">
      <div className="dashboard-page-content dashboard-page-content-wide min-w-0 max-w-full">
        <main className="rooms-main">
          <RoomHead
            name={activeRoom?.name ?? ''}
            subtitle={subtitle}
            floors={floorOptions}
            selectedFloorId={selectedFloorId}
            onSelectFloor={setSelectedFloorId}
            rooms={pills}
            activeRoomId={activeRoom?.id ?? ''}
            onSelectRoom={setActiveRoomId}
            chips={chips}
            onNewRoom={management.canManage ? () => newRoom() : undefined}
            onAddDevice={canMove ? () => setAddOpen(true) : undefined}
            onManage={management.canManage ? openManage : undefined}
          />

          {roomIsEmpty ? (
            <GlassInvite
              className="mt-2"
              title={dt('emptyRoomTitle')}
              text={canMove ? dt('emptyRoomText') : dt('emptyRoomTextHa')}
              marks={[
                { key: 'lights', icon: <Lightbulb size={24} strokeWidth={2.2} />, tone: 'energy' },
                { key: 'climate', icon: <Thermometer size={24} strokeWidth={2.2} />, tone: 'climate' },
                { key: 'devices', icon: <Plug size={24} strokeWidth={2.2} />, tone: 'casa' },
              ]}
              trailing={
                canMove ? (
                  <GlassButton variant="pill" size="compact" onClick={() => setAddOpen(true)}>
                    {dt('addAccessories')}
                  </GlassButton>
                ) : undefined
              }
            />
          ) : (
          <div className="rooms-secs">
            {sceneItems.length > 0 && shows('scenes') ? (
              <div className="rooms-sec" style={orderStyle('scenes')}>
                <RoomSection
                  id="rooms-scenes"
                  testId="rooms-scenes"
                  title={dt('sectionScenes')}
                  items={sceneItems}
                  count={String(sceneItems.length)}
                  moreLabel={dt('moreScenes')}
                  renderCard={renderScene}
                  onOpenPage={() => setSectionOpen('scenes')}
                  gridClassName="rooms-strip rooms-scene-strip"
                />
              </div>
            ) : null}

            <div className="rooms-columns">
              {showClimate || showSensors ? (
                <div className="rooms-column-side">
                  {showClimate ? (
                    <div className="rooms-sec" style={orderStyle('climate')}>
                      {roomClimates.length > 0 ? (
                        <section id="rooms-climate" aria-labelledby="rooms-climate-title" className="flex min-w-0 flex-col gap-3" data-testid="rooms-climate">
                          <h2 id="rooms-climate-title" className="rooms-section-heading flex min-h-11 items-center px-1">
                            {dt('sectionClimate')}
                          </h2>
                          <div className="rooms-climate-grid">
                            {roomClimates.map((model, index) => (
                              <div key={model.entityId} className={index === 0 ? 'rooms-climate-main' : 'rooms-climate-extra'}>
                                <ClimateCard
                                  model={model}
                                  size={index === 0 ? 'large' : 'small'}
                                  roomTemperature={readings.temperature ?? null}
                                  roomHumidity={readings.humidity ?? null}
                                  onAction={(action) => climates.act(model.entityId, action)}
                                  onOpenPanel={() => setPanel({ kind: 'climate', id: model.entityId })}
                                />
                              </div>
                            ))}
                          </div>
                        </section>
                      ) : (
                        <SectionComing id="rooms-climate" title={dt('sectionClimate')} />
                      )}
                    </div>
                  ) : null}
                  {showSensors ? (
                    <div className="rooms-sec" style={orderStyle('sensors')}>
                      <RoomSection
                        id="rooms-environment"
                        testId="rooms-sensors"
                        title={dt('sectionEnvironment')}
                        items={sensorItems}
                        count={String(sensorItems.length)}
                        moreLabel={dt('moreSensors')}
                        renderCard={renderSensor}
                        onOpenPage={() => setSectionOpen('sensors')}
                        gridClassName="rooms-grid-sensors"
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}
              <div className="rooms-column-main">
                {/* Like the other sections, Lights shows only when the room has lights. */}
                {roomItems.length > 0 && shows('lights') ? (
                  <div className="rooms-sec" style={orderStyle('lights')}>
                    <RoomSection
                      id="rooms-lights"
                      testId="rooms-lights"
                      title={dt('lights')}
                      items={roomItems}
                      count={`${roomItems.filter((item) => item.active).length}/${roomItems.length}`}
                      moreLabel={dt('moreLights')}
                      action={
                        roomItems.some((item) => item.active)
                          ? { label: dt('lightsOff'), onPress: () => lights.turnOffAll(roomItems.map((item) => item.id)) }
                          : null
                      }
                      renderCard={renderLight}
                      onOpenPage={() => setSectionOpen('lights')}
                    />
                  </div>
                ) : null}
                {deviceItems.length > 0 && shows('switches') ? (
                  <div className="rooms-sec" style={orderStyle('switches')}>
                    <RoomSection
                      id="rooms-devices"
                      testId="rooms-devices"
                      title={dt('sectionDevices')}
                      items={deviceItems}
                      count={`${deviceItems.filter((item) => item.active).length}/${deviceItems.length}`}
                      moreLabel={dt('moreDevices')}
                      renderCard={renderDevice}
                      onOpenPage={() => setSectionOpen('devices')}
                    />
                  </div>
                ) : null}
              </div>
            </div>

            {(hasSecurity && shows('security')) || (hasMedia && shows('media')) ? (
              <div className="rooms-row-wrap">
                {hasSecurity && shows('security') ? (
                  <div className="rooms-sec min-w-0 flex-[1_1_440px]" style={orderStyle('security')}>
                    <RoomSection
                      id="rooms-security"
                      testId="rooms-security"
                      title={dt('sectionSecurity')}
                      items={securityItems}
                      count={String(securityItems.length)}
                      moreLabel={dt('moreSecurity')}
                      renderCard={renderSecurity}
                      onOpenPage={() => setSectionOpen('security')}
                    />
                  </div>
                ) : null}
                {hasMedia && shownPlayer && shows('media') ? (
                  <div className="rooms-sec min-w-0 flex-[1_1_320px]" style={orderStyle('media')}>
                    <section id="rooms-media" aria-labelledby="rooms-media-title" className="flex min-w-0 flex-col gap-3" data-testid="rooms-media">
                      <div className="flex min-h-11 items-center justify-between gap-3">
                        <h2 id="rooms-media-title" className="rooms-section-heading m-0 px-1">
                          {dt('sectionMedia')}
                        </h2>
                        {roomPlayers.length > 1 ? (
                          <button
                            type="button"
                            className="dv-glass rooms-player-pick"
                            aria-label={dt('mediaPickPlayer', { name: shownPlayer.name })}
                            onClick={() => setMediaSheet('pick')}
                          >
                            <MediaKindIcon model={shownPlayer} />
                            <span className="truncate">{shownPlayer.name}</span>
                            <ChevronDown size={14} strokeWidth={2.6} aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                      {shownPlayer.on ? (
                        <NowPlayingCard
                          model={shownPlayer}
                          pictureUrl={pictureOfPlayer(shownPlayer)}
                          onAction={(action) => actOnMedia(shownPlayer.entityId, action)}
                          onOpenPlayer={() => setMediaSheet('player')}
                        />
                      ) : (
                        <MediaOffCard
                          model={shownPlayer}
                          onPowerOn={() => actOnMedia(shownPlayer.entityId, { type: 'power', on: true })}
                          onOpen={() => setMediaSheet('start')}
                        />
                      )}
                    </section>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
          )}
        </main>
      </div>

      {sectionOpen === 'lights' && activeRoom && sectionHandlers ? (
        <Deferred>
          <SectionPage
            title={dt('lights')}
            roomName={activeRoom.name}
            items={roomItems}
            candidatesEmptyLabel={dt('noCandidates')}
            renderCard={(item, context) => (
              <LightCard
                model={item.model}
                format="U×2"
                timer={deviceTimers.timers[item.id]}
                scheduledTimer={deviceTimers.scheduled[item.id]}
                timerNow={deviceTimers.now}
                editing={context.editing}
                selected={context.selected}
                hiddenItem={item.hidden}
                onAction={(action) => lights.act(item.id, action)}
                onOpenPanel={() => setPanel({ kind: 'lights', id: item.id })}
                onSelect={context.onSelect}
              />
            )}
            canOrganize={canOrganize}
            canMove={canMove}
            busy={busy}
            error={error}
            candidates={candidates}
            rooms={moveRooms}
            onClose={() => setSectionOpen(null)}
            {...sectionHandlers}
          />
        </Deferred>
      ) : null}
      {sectionOpen === 'devices' && activeRoom && sectionHandlers ? (
        <Deferred>
          <SectionPage
            title={dt('sectionDevices')}
            roomName={activeRoom.name}
            items={deviceItems}
            candidatesEmptyLabel={dt('noDeviceCandidates')}
            renderCard={(item, context) => (
              <DeviceCard
                model={item.model}
                format="U×2"
                protectedPlug={protectedSet.has(item.id)}
                timer={deviceTimers.timers[item.id]}
                scheduledTimer={deviceTimers.scheduled[item.id]}
                timerNow={deviceTimers.now}
                editing={context.editing}
                selected={context.selected}
                hiddenItem={item.hidden}
                onAction={(action) => actOnDevice(item.id, action)}
                onOpenPanel={() => setPanel({ kind: 'devices', id: item.id })}
                onSelect={context.onSelect}
              />
            )}
            canOrganize={canOrganize}
            canMove={canMove}
            busy={busy}
            error={error}
            candidates={deviceCandidates}
            rooms={moveRooms}
            onClose={() => setSectionOpen(null)}
            {...sectionHandlers}
          />
        </Deferred>
      ) : null}
      {sectionOpen === 'scenes' && activeRoom && sectionHandlers ? (
        <Deferred>
          <SectionPage
            title={dt('sectionScenes')}
            roomName={activeRoom.name}
            items={sceneItems}
            candidatesEmptyLabel={dt('noSceneCandidates')}
            renderCard={renderScene}
            gridClassName="rooms-grid rooms-grid-scenes"
            canOrganize={canOrganize}
            canMove={canMove}
            busy={busy}
            error={error}
            candidates={sceneCandidates}
            rooms={moveRooms}
            onClose={() => setSectionOpen(null)}
            {...sectionHandlers}
          />
        </Deferred>
      ) : null}
      {sectionOpen === 'sensors' && activeRoom && sectionHandlers ? (
        <Deferred>
          <SectionPage
            title={dt('sectionEnvironment')}
            roomName={activeRoom.name}
            items={sensorItems}
            candidatesEmptyLabel={dt('noSensorCandidates')}
            renderCard={renderSensor}
            gridClassName="rooms-grid-sensors"
            canOrganize={canOrganize}
            canMove={canMove}
            busy={busy}
            error={error}
            candidates={sensorCandidates}
            rooms={moveRooms}
            onClose={() => setSectionOpen(null)}
            {...sectionHandlers}
          />
        </Deferred>
      ) : null}
      {sectionOpen === 'security' && activeRoom && sectionHandlers ? (
        <Deferred>
          <SectionPage
            title={dt('sectionSecurity')}
            roomName={activeRoom.name}
            items={securityItems}
            candidatesEmptyLabel={dt('noSecurityCandidates')}
            renderCard={renderSecurity}
            canOrganize={canOrganize}
            canMove={canMove}
            busy={busy}
            error={error}
            candidates={securityCandidates}
            rooms={moveRooms}
            onClose={() => setSectionOpen(null)}
            {...sectionHandlers}
          />
        </Deferred>
      ) : null}

      <Deferred>
        <AddAccessoriesSheet
          isOpen={addOpen}
          title={dt('addAccessories')}
          candidates={addCandidates}
          emptyLabel={dt('noCandidates')}
          busy={busy}
          onClose={() => setAddOpen(false)}
          onAdd={async (ids) => {
            if (!activeRoom) return false;
            const done = await placeAccessories(ids, activeRoom.id);
            if (done) setHiddenRoomEntitiesByRoom((current) => withoutIds(current, activeRoom.id, ids));
            return done;
          }}
        />
      </Deferred>

      <PanelHost
        presentation={phone ? 'sheet' : 'dialog'}
        isOpen={Boolean(panelLight)}
        onClose={() => setPanel(null)}
        title={panelLight?.name ?? ''}
        wide
      >
        {panelLight ? (
          <Deferred>
            {withLive(panelLight.entityId, (live) => (
              <Panel
                kind="light"
                input={{
                  model: panelLight,
                  roomName: activeRoom?.name,
                  extras: lightExtrasOf(states[panelLight.entityId]),
                  onAction: (action: LightAction) => lights.act(panelLight.entityId, action),
                  timer: deviceTimers.timers[panelLight.entityId],
                  scheduledTimer: deviceTimers.scheduled[panelLight.entityId],
                  timerNow: deviceTimers.now,
                  onSetTimer: deviceTimers.available && deviceTimers.domains.has('light') ? (minutes: number) => setDeviceTimer(panelLight.entityId, minutes) : undefined,
                  onScheduleTimer: deviceTimers.canSchedule && deviceTimers.domains.has('light') ? (startsAt: number, minutes: number) => scheduleDeviceTimer(panelLight.entityId, startsAt, minutes) : undefined,
                  onExtraAction: (action: LightExtraAction) => {
                    const { domain, service, data } = lightExtraCall(panelLight.entityId, action);
                    void onCallService?.(domain, service, data);
                  },
                }}
                live={live}
                onClose={() => setPanel(null)}
              />
            ))}
          </Deferred>
        ) : null}
      </PanelHost>

      <PanelHost
        presentation={phone ? 'sheet' : 'dialog'}
        isOpen={Boolean(panelDevice)}
        onClose={() => setPanel(null)}
        title={panelDevice?.name ?? ''}
        wide
      >
        {panelDevice ? (
          <Deferred>
            {withLive(panelDevice.entityId, (live) => (
              <Panel
                kind={panelKindOfDevice(panelDevice.kind)}
                input={{
                  model: panelDevice,
                  roomName: activeRoom?.name,
                  protectedPlug: protectedSet.has(panelDevice.entityId),
                  onToggleProtected:
                    canOrganize && panelDevice.kind !== 'virtual'
                      ? (value: boolean) =>
                          setProtectedIds((current) =>
                            value ? Array.from(new Set([...current, panelDevice.entityId])) : current.filter((id) => id !== panelDevice.entityId),
                          )
                      : undefined,
                  energy: panelEnergy.energy,
                  timer: deviceTimers.timers[panelDevice.entityId],
                  scheduledTimer: deviceTimers.scheduled[panelDevice.entityId],
                  timerNow: deviceTimers.now,
                  onSetTimer: deviceTimers.available && canHaveTimer(panelDevice) ? (minutes: number) => setDeviceTimer(panelDevice.entityId, minutes) : undefined,
                    onScheduleTimer: deviceTimers.canSchedule && canHaveTimer(panelDevice) ? (startsAt: number, minutes: number) => scheduleDeviceTimer(panelDevice.entityId, startsAt, minutes) : undefined,
                  onSetTariff:
                    panelEnergy.tariff === 'missing' && canManageRooms && onNavigate
                      ? () => {
                          setPanel(null);
                          onNavigate('/consumi/energia');
                        }
                      : undefined,
                  // The panel of a plug asks by itself before turning off a protected one.
                  onAction: (action: DeviceAction) => (panelKindOfDevice(panelDevice.kind) === 'plug' ? devices.act(panelDevice.entityId, action) : actOnDevice(panelDevice.entityId, action)),
                }}
                live={live}
                onClose={() => setPanel(null)}
              />
            ))}
          </Deferred>
        ) : null}
      </PanelHost>

      <PanelHost
        presentation={phone ? 'sheet' : 'dialog'}
        isOpen={Boolean(panelSensor)}
        onClose={() => setPanel(null)}
        title={panelSensor?.name ?? ''}
        wide
      >
        {panelSensor ? (
          <Deferred>
            {withLive(panelSensor.entityId, (live, stale) => (
              <Panel
                kind="sensor"
                input={{
                    entityId: panelSensor.entityId,
                    name: panelSensor.name,
                    roomName: activeRoom?.name,
                    givenSeries: demo && sensorDemoSeries ? (hours) => sensorDemoSeries(panelSensor.entityId, hours) : undefined,
                    givenBattery: panelSensor.battery,
                    haStates: states,
                    stale: stale,
                }}
                live={live}
                onClose={() => setPanel(null)}
              />
            ))}
          </Deferred>
        ) : null}
      </PanelHost>

      <PanelHost
        presentation={phone ? 'sheet' : 'dialog'}
        isOpen={Boolean(panelClimate)}
        onClose={() => setPanel(null)}
        title={panelClimate?.name ?? ''}
        wide
      >
        {panelClimate ? (
          <Deferred>
            {withLive(panelClimate.entityId, (live) => (
              <Panel
                kind="climate"
                input={{
                  model: panelClimate,
                  roomName: activeRoom?.name,
                  roomTemperature: readings.temperature ?? null,
                  roomHumidity: readings.humidity ?? null,
                  extras: climateExtrasOf(states[panelClimate.entityId]),
                  onAction: (action: ClimateAction) => climates.act(panelClimate.entityId, action),
                  onExtraAction: (action: ClimateExtraAction) => {
                    const { domain, service, data } = climateExtraCall(panelClimate.entityId, action);
                    void onCallService?.(domain, service, data);
                  },
                }}
                live={live}
                onClose={() => setPanel(null)}
              />
            ))}
          </Deferred>
        ) : null}
      </PanelHost>

      <PanelHost
        presentation={phone ? 'sheet' : 'dialog'}
        isOpen={Boolean(panelSecurity)}
        onClose={() => setPanel(null)}
        title={panelSecurity?.name ?? ''}
      >
        {panelSecurity ? (
          <Deferred>
            {withLive(panelSecurity.entityId, (live, stale) => (panelSecurity.kind === 'lock' ? (
              <SecurityPanel
                model={panelSecurity}
                roomName={activeRoom?.name}
                history={panelSecurityHistory}
                live={live}
                onLockCommand={(command) => requestLock(panelSecurity.entityId, command)}
                onClose={() => setPanel(null)}
              />
            ) : (
              <Panel
                kind="sensor"
                input={{
                    entityId: panelSecurity.entityId,
                    name: panelSecurity.name,
                    roomName: activeRoom?.name,
                    givenChanges: demo ? panelSecurityHistory : undefined,
                    haStates: states,
                    stale: stale,
                }}
                live={live}
                onClose={() => setPanel(null)}
              />
            )))}
          </Deferred>
        ) : null}
      </PanelHost>

      {mediaSheet === 'player' && shownPlayer ? (
        <Deferred>
          <PanelServicesProvider value={panelServices}>
          <MediaPlayer
            surface={phone ? 'screen' : 'window'}
            model={shownPlayer}
            pictureUrl={pictureOfPlayer(shownPlayer)}
            groupCandidates={mediaGroupCandidates}
            onAction={(action) => actOnMedia(shownPlayer.entityId, action)}
            onClose={() => setMediaSheet(null)}
          />
          </PanelServicesProvider>
        </Deferred>
      ) : null}

      <PanelHost
        presentation={phone ? 'sheet' : 'dialog'}
        isOpen={mediaSheet === 'pick' && roomPlayers.length > 1}
        fitContent
        onClose={() => setMediaSheet(null)}
        title={dt('mediaPickTitle')}
      >
        {mediaSheet === 'pick' ? (
          <Deferred>
            <MediaPickPanel players={roomPlayers} shownId={shownPlayer?.entityId ?? null} onPick={pickPlayer} onClose={() => setMediaSheet(null)} />
          </Deferred>
        ) : null}
      </PanelHost>

      <PanelHost
        presentation={phone ? 'sheet' : 'dialog'}
        isOpen={mediaSheet === 'start' && Boolean(shownPlayer) && !shownPlayer?.on}
        fitContent
        onClose={() => setMediaSheet(null)}
        title={shownPlayer?.name ?? ''}
      >
        {mediaSheet === 'start' && shownPlayer && !shownPlayer.on ? (
          <Deferred>
            <MediaStartPanel
              model={shownPlayer}
              roomName={activeRoom?.name ?? ''}
              pictureUrl={pictureOfPlayer(shownPlayer)}
              onPowerOn={() => {
                setMediaSheet(null);
                actOnMedia(shownPlayer.entityId, { type: 'power', on: true });
              }}
              onResume={() => {
                setMediaSheet(null);
                actOnMedia(shownPlayer.entityId, { type: 'play_pause' });
              }}
              onSource={(source) => void startFromSource(shownPlayer, source)}
              onClose={() => setMediaSheet(null)}
            />
          </Deferred>
        ) : null}
      </PanelHost>

      <PanelHost
        presentation={phone ? 'sheet' : 'dialog'}
        isOpen={Boolean(panelCamera)}
        onClose={() => setCameraOpenId(null)}
        title={panelCamera?.name ?? ''}
      
        wide
      >
        {panelCamera ? (
          <Deferred>
            {withLive(panelCamera.entityId, (live) => (
              <Panel
                kind="camera"
                input={{
                  camera: {
                    entityId: panelCamera.entityId,
                    name: panelCamera.name,
                    status: panelCamera.statusLabel,
                    streamUrl: panelCamera.streamUrl,
                    snapshotUrl: panelCamera.snapshotUrl,
                    isOffline: panelCamera.isOffline,
                    supportsPtz: panelCamera.supportsPtz,
                  },
                  roomName: activeRoom?.name,
                  commandsEnabled: haConnected && !demo,
                  onPtzMove: onCameraPtzMove ? (direction: CameraPtzDirection) => onCameraPtzMove(panelCamera.entityId, direction) : undefined,
                  onPtzStop: onCameraPtzStop ? () => onCameraPtzStop(panelCamera.entityId) : undefined,
                }}
                live={live}
                onClose={() => setCameraOpenId(null)}
              />
            ))}
          </Deferred>
        ) : null}
      </PanelHost>

      {timerNotice && !sceneUndo ? (
        <div className="rooms-toast dv-glass" role="status" data-testid="rooms-timer-notice">
          <span className="min-w-0 truncate text-sm font-semibold">{timerNotice}</span>
        </div>
      ) : null}

      {sceneUndo ? (
        <div className="rooms-toast dv-glass" role="status" data-testid="rooms-scene-undo">
          <span className="min-w-0 truncate text-sm font-semibold">{dt('sceneDone', { name: sceneUndo.name })}</span>
          <button type="button" className="rooms-toast-action" onClick={undoScene}>
            {dt('undo')}
          </button>
        </div>
      ) : null}

      <GlassConfirmDialog
        isOpen={Boolean(confirmDevice)}
        onClose={() => setConfirmOffId(null)}
        icon={<Plug size={22} strokeWidth={2} />}
        title={confirmDevice ? dt('confirmOffTitle', { name: confirmDevice.name }) : ''}
        description={dt('confirmOffText')}
        cancelLabel={dt('cancel')}
        confirmLabel={dt('turnOffShort')}
        onConfirm={() => {
          if (confirmOffId) devices.act(confirmOffId, { type: 'turn_off' });
          setConfirmOffId(null);
        }}
      />

      {roomSheetLayer}
    </div>
  );
}

export default RoomsPage;

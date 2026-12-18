import React from 'react';
import { GlassSkeleton } from '../../components/ui/GlassSkeleton';
import { GlassSheetSkeleton } from '../../components/ui/GlassSheetSkeleton';
import { GlassCameraViewerSkeleton } from '../../components/ui/GlassCameraViewerSkeleton';
import { Settings as SettingsIcon } from 'lucide-react';
import {
  BellRing,
  DoorClosed,
  DoorOpen,
  Droplets,
  House,
  Lock,
  LockOpen,
  LogOut,
  Moon,
  PersonStanding,
  Plane,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  SlidersHorizontal,
  ChevronRight,
  Timer,
  Vibrate,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { useCan } from '../../security/AccessControlProvider';
import type { DashboardRuntimeMode } from '../../security/dashboardAccess';
import type { MockEntityStateMap } from '../../types/ha';
import type { AuthUserContext } from '../../hooks/useDeviceAuth';
import { useDeviceAuth } from '../../hooks/useDeviceAuth';
import { useAmbient } from '../../theme/ambient/AmbientProvider';
import { resolveShieldAmbient } from '../../theme/ambient/ambientModel';
import { useInNavigationBar } from '../../navigation/useInNavigationBar';
import { readSecurityCenterAlarm } from '../../services/securityCenterSelection';
import type { LockSecurityProfile } from '../../services/lockSecurityProfiles';
import { useAlarmCommand, type AlarmSecurityProfile } from '../../components/security/useAlarmCommand';
import { resolveAlarmExitDelaySeconds } from '../../components/security/alarmCommandModel';
import { useLockCodeGate } from '../../components/security/useLockCodeGate';
import { lockServiceCall, toSecurityModel, type LockCommand } from '../../components/devices/model/security';
import { buildCameraCardModel } from '../../components/widgets/cameraCardModel';
import type { CameraViewerItem } from '../../components/camera/CameraViewer';
import type { CameraPtzDirection } from '../../components/camera/CameraPtzJoystick';
import type { CameraSubscribe } from '../../components/camera/cameraNativeProtocol';
import type { Widget } from '../../types/dashboardModels';
import { PageFrame } from '../../components/ui/PageFrame';
import { PageHeader, PageHeaderButton } from '../../components/ui/PageHeader';
import { SecuritySettings } from './SecuritySettings';
import { SecurityCodesPage } from './SecurityCodesPage';
import { SubPage } from '../../components/ui/SubPage';
import { GlassList } from '../../components/ui/GlassList';
import { GlassListRow } from '../../components/ui/GlassListRow';
import { GlassButton } from '../../components/ui/GlassButton';
import { GlassSheet } from '../../components/ui/GlassSheet';
import { GlassTiles } from '../../components/ui/GlassTiles';
import { GlassHoldButton } from '../../components/ui/GlassHoldButton';
import { GlassCameraTile } from '../../components/ui/GlassCameraTile';
import { WindowIcon } from '../../components/ui/glassIcons';
import { SHIELD_TONE_BY_KIND, SecurityShield } from './SecurityShield';
import {
  cameraIdsOf,
  entityChangedTime,
  entityUpdatedTime,
  formatClock,
  listedActivity,
  locksOf,
  modeDefinition,
  openingsOf,
  protectedSensorIds,
  resolveSecurityAlarmId,
  resolveShieldView,
  sensorsOf,
  sensorStateKey,
  supportedModes,
  supportsTrigger,
  triggerCause,
  type ActivityEvent,
  type SensorItem,
  type SecurityMode,
  type ShieldView,
} from './securityPageModel';
import { useSecurityActivity, type ActivitySource, type SecurityApiCall } from './useSecurityActivity';
import './security.css';

const GlassCodeSheet = React.lazy(() => import('../../components/ui/GlassCodeSheet'));
const AlarmCodeSheet = React.lazy(() => import('../../components/security/AlarmCodeSheet'));
const CameraViewer = React.lazy(() => import('../../components/camera/CameraViewer'));
// The locks are the cards and the panel of Stanze: they load apart, as the panels do in Stanze.
const SecurityLocks = React.lazy(() => import('./SecurityLocks'));

/** The picture of a camera preview is asked again every 10 s while the page is visible (as before). */
const CAMERA_PREVIEW_REFRESH_MS = 10_000;
/** The phone shows two previews, a wider page three (the third is hidden by CSS on a phone). */
const CAMERA_PREVIEWS = 3;
const OPENINGS_ON_PAGE = 4;
const ACTIVITY_ON_PAGE = 3;

const MODE_ICONS: Record<SecurityMode, React.ReactNode> = {
  armed_away: <LogOut size={21} strokeWidth={2} />,
  armed_home: <House size={21} strokeWidth={2} />,
  armed_night: <Moon size={21} strokeWidth={2} />,
  armed_vacation: <Plane size={21} strokeWidth={2} />,
  armed_custom_bypass: <SlidersHorizontal size={21} strokeWidth={2} />,
};

export type SecurityPageProps = {
  runtimeMode: DashboardRuntimeMode;
  haConnected: boolean;
  haStates: MockEntityStateMap;
  /** The Alarm cards of the Dashboard: their saved code and passkey. */
  alarmSecurityProfiles?: readonly NonNullable<AlarmSecurityProfile>[];
  /** The Lock cards of the Dashboard: their saved code and passkey. */
  lockSecurityProfiles?: readonly LockSecurityProfile[];
  cameraPtzEntityIds?: readonly string[];
  deviceAuthUser?: Partial<AuthUserContext> | null;
  onCallService?: (domain: string, service: string, data: Record<string, unknown>) => Promise<boolean>;
  /** The websocket of Home Assistant: the history for the activity. */
  onCallApi?: SecurityApiCall;
  onSubscribeApi?: CameraSubscribe;
  onCameraPtzMove?: (entityId: string, direction: CameraPtzDirection) => void;
  onCameraPtzStop?: (entityId: string) => void;
  onNavigate: (path: string) => void;
  navigationRoute?: string;
};

/**
 * Sicurezza (docs/design/app/sicurezza.html): the shield with the state of the central and its main
 * command, the doors and windows, the locks, the cameras and the activity of the day, and at the
 * bottom the emergency row. Arming goes through the Modes sheet, which is its confirmation; disarming
 * asks a short confirmation, or the code when one is needed. The command flow is the one of
 * useAlarmCommand. Only what Home Assistant exposes.
 */
export function SecurityPage({
  runtimeMode,
  haConnected,
  haStates,
  alarmSecurityProfiles = [],
  lockSecurityProfiles = [],
  cameraPtzEntityIds = [],
  deviceAuthUser = null,
  onCallService,
  onCallApi,
  onSubscribeApi,
  onCameraPtzMove,
  onCameraPtzStop,
  onNavigate,
  navigationRoute = '/security',
}: SecurityPageProps) {
  const { t, locale } = useI18n();
  const canControl = useCan('security.control');
  const canControlLocks = useCan('access.control');
  const canManage = useCan('security.manage');
  /** The subpage open (sicurezza.html: Sensori, Telecamere, Attività): in the page, as in Casa. */
  const [subPageId, setSubPageId] = React.useState<'sensors' | 'cameras' | 'activity' | null>(null);
  const routePath = navigationRoute.split(/[?#]/, 1)[0].replace(/\/+$/, '').toLowerCase();
  const routedSubPage = routePath === '/security/settings' ? 'settings' : routePath === '/security/codes' ? 'codes' : null;
  const live = runtimeMode === 'real' && haConnected;

  // The ‹ only when Sicurezza is not in the bar of this device: then it came from Casa.
  const inBar = useInNavigationBar('security');

  // ---------- The central and its command flow ----------
  const [chosenAlarm, setChosenAlarm] = React.useState(readSecurityCenterAlarm);
  // A choice made in the settings (central, sensors, cameras): the page reads them again.
  const [, setSelectionVersion] = React.useState(0);
  const reloadSelection = () => {
    setChosenAlarm(readSecurityCenterAlarm());
    setSelectionVersion((version) => version + 1);
  };
  const alarmId = resolveSecurityAlarmId(haStates, chosenAlarm);
  const alarmEntity = alarmId ? haStates[alarmId] : undefined;
  const alarmProfile = alarmSecurityProfiles.find((profile) => profile.entityId === alarmId) ?? null;
  // The same fallback as before: a passkey made on this page keeps working.
  const deviceAuth = useDeviceAuth(
    deviceAuthUser ?? { id: alarmId || 'security_dashboard', name: 'security_dashboard', displayName: 'Security Dashboard' },
  );
  const alarm = useAlarmCommand({
    entityId: alarmId ?? '',
    entity: alarmEntity,
    haConnected,
    runtimeMode,
    commandsBlocked: !canControl,
    profile: alarmProfile,
    deviceAuth,
    onCallService,
  });

  const modes = supportedModes(alarmEntity);
  const [armMode, setArmMode] = React.useState<SecurityMode | null>(null);
  const chosenMode = modes.find((mode) => mode.state === armMode)?.state ?? modes[0]?.state ?? null;
  const [modesOpen, setModesOpen] = React.useState(false);
  const [confirmDisarm, setConfirmDisarm] = React.useState<'disarm' | 'cancel' | null>(null);
  const exitSeconds = resolveAlarmExitDelaySeconds(alarmEntity?.rawAttributes);

  const view: ShieldView = resolveShieldView({
    hasAlarm: Boolean(alarmId),
    liveState: `${alarmEntity?.state ?? ''}`,
    shieldState: alarm.resolvedShieldState,
    countdownSeconds: alarm.hasActiveArmingDelay ? alarm.delayRemainingSeconds : null,
  });
  // The colour of the state is the colour of the page (Dynamic background), not of a box.
  useAmbient(resolveShieldAmbient(SHIELD_TONE_BY_KIND[view.kind]));

  // ---------- Doors and windows, locks, cameras ----------
  const sensorIds = protectedSensorIds(haStates, locale);
  const openings = openingsOf(haStates, sensorIds, locale);
  const sensors = sensorsOf(haStates, sensorIds, locale);
  const openNow = openings.filter((item) => item.open);
  const locks = locksOf(haStates, locale);
  const cameraIds = cameraIdsOf(haStates, locale);
  const cameras: CameraViewerItem[] = cameraIds.map((entityId) => {
    const entity = haStates[entityId];
    const model = buildCameraCardModel({ id: `security-camera-${entityId}`, kind: 'camera', entityId, title: '', status: entity?.state ?? 'unavailable' } as Widget, entity);
    const friendly = entity?.rawAttributes?.friendly_name;
    return {
      entityId,
      name: typeof friendly === 'string' && friendly.trim() ? friendly.trim() : model.title || entityId,
      statusLabel: model.statusLabel,
      subtitle: model.subtitle,
      streamUrl: model.streamUrl,
      snapshotUrl: model.imageUrl,
      isOffline: !model.isAvailable,
      supportsPtz: cameraPtzEntityIds.includes(entityId),
    };
  });
  const [cameraOpen, setCameraOpen] = React.useState<string | null>(null);

  // ---------- Locks: the same rule as everywhere (utils/lockSecurityPolicy) ----------
  const [lockMessage, setLockMessage] = React.useState('');
  const commandLock = async (entityId: string, command: LockCommand, code?: string) => {
    const model = toSecurityModel(entityId, haStates[entityId]);
    if (!model || !live || !onCallService) return false;
    const call = lockServiceCall(model, command, code);
    const done = await onCallService(call.domain, call.service, call.data).catch(() => false);
    setLockMessage(done ? '' : t('home.security.unauthorized'));
    return done;
  };
  const lockGate = useLockCodeGate({
    states: haStates,
    profiles: lockSecurityProfiles,
    deviceAuthUser,
    // The ring of the card and of the panel, as in Stanze: holding it is the confirmation.
    confirmedByGesture: true,
    run: commandLock,
    onBlocked: setLockMessage,
  });

  // ---------- Activity ----------
  const activitySources: ActivitySource[] = React.useMemo(
    () => [
      ...(alarmId ? [{ entityId: alarmId, kind: 'alarm' as const, name: t('securityPage.activity.alarm') }] : []),
      ...locks.map((lock) => ({ entityId: lock.entityId, kind: 'lock' as const, name: lock.name })),
      ...sensors.map((item) => ({ entityId: item.entityId, kind: item.kind === 'contact' ? ('opening' as const) : ('sensor' as const), name: item.name })),
    ],
    // The list of devices, not their states: read again only when it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [alarmId, locks.map((lock) => lock.entityId).join('|'), sensorIds.join('|'), t],
  );
  // Read again when the alarm goes off, to say why.
  const history = useSecurityActivity(activitySources, onCallApi, live, view.kind === 'triggered' ? 'triggered' : '');
  const activity = history === null ? null : listedActivity(history);
  const cause = view.kind === 'triggered' && history ? triggerCause(history, entityChangedTime(alarmEntity)) : null;

  // ---------- Commands ----------
  const commandsOn = canControl && alarm.alarmCommandsAvailable;
  const modeLabel = (state: string) => {
    const mode = modeDefinition(state);
    return mode ? t(mode.label) : alarm.alarmStateLabel(state);
  };
  const askDisarm = (kind: 'disarm' | 'cancel') => {
    const requirement = alarm.requirementFor('disarmed');
    // A code or the passkey: the code sheet is the confirmation. Nothing: a short sheet asks.
    if (requirement.needsCodeInput || requirement.allowsDeviceAuth) alarm.beginAlarmStateChange('disarmed');
    else setConfirmDisarm(kind);
  };
  const arm = () => {
    if (!chosenMode) return;
    setModesOpen(false);
    alarm.beginAlarmStateChange(chosenMode);
  };

  // ---------- The shield ----------
  const time = (value: number | null) => (value === null ? null : formatClock(value, locale));
  const changed = time(entityChangedTime(alarmEntity));
  const shieldIcon = (() => {
    const size = 56;
    switch (view.kind) {
      case 'armed':
        return <ShieldCheck size={size} strokeWidth={1.8} />;
      case 'arming':
      case 'entry':
        return <Timer size={size} strokeWidth={1.8} />;
      case 'triggered':
        return <BellRing size={size} strokeWidth={1.8} />;
      case 'none':
        return <ShieldOff size={size} strokeWidth={1.8} />;
      default:
        return <Shield size={size} strokeWidth={1.8} />;
    }
  })();
  const openingsDetail =
    openNow.length === 0
      ? t('securityPage.detail.allClosed')
      : openNow.length === 1
        ? t('securityPage.detail.oneOpen', { name: openNow[0].name })
        : t('securityPage.detail.manyOpen', { count: openNow.length });
  const shieldText: { title: string; detail?: string } = (() => {
    switch (view.kind) {
      case 'none':
        return { title: t('securityPage.shield.noAlarm'), detail: t('securityPage.shield.noAlarmDetail') };
      case 'unavailable': {
        const updated = time(entityUpdatedTime(alarmEntity));
        return { title: t('securityPage.shield.unavailable'), detail: updated ? t('securityPage.detail.lastUpdate', { time: updated }) : undefined };
      }
      case 'arming':
        return {
          title: view.seconds !== null ? t('securityPage.shield.exitIn', { seconds: view.seconds }) : t('securityPage.shield.arming'),
          detail: t('securityPage.detail.arming'),
        };
      case 'entry':
        return {
          title: view.seconds !== null ? t('securityPage.shield.entryIn', { seconds: view.seconds }) : t('securityPage.shield.entryNow'),
          detail: t('securityPage.detail.entry'),
        };
      case 'disarming':
        return { title: t('securityPage.shield.disarming') };
      case 'triggered':
        return {
          title: t('securityPage.shield.triggered'),
          detail: cause
            ? t('securityPage.detail.triggeredBy', { name: cause.name, time: formatClock(cause.at, locale) })
            : changed
              ? t('securityPage.detail.since', { time: changed })
              : undefined,
        };
      case 'armed':
        return {
          title: t('securityPage.shield.armed'),
          detail: changed ? t('securityPage.detail.armedSince', { mode: modeLabel(view.mode ?? ''), time: changed }) : modeLabel(view.mode ?? ''),
        };
      default:
        return { title: t('securityPage.shield.disarmed'), detail: openingsDetail };
    }
  })();
  // The flow does not take a new command while the central is changing state (useAlarmCommand),
  // except disarming while Home Assistant counts down to leave or to disarm.
  const commandBlocked = !commandsOn || alarm.isAlarmTransitioning;
  const disarmBlocked = !commandsOn || (alarm.isAlarmTransitioning && !alarm.canDisarmWhileCounting);
  const shieldCommand = (() => {
    if (!canControl) return null;
    switch (view.kind) {
      case 'disarmed':
        return (
          <GlassButton variant="pill" disabled={commandBlocked || modes.length === 0} onClick={() => setModesOpen(true)}>
            <Lock size={18} strokeWidth={2.2} aria-hidden="true" />
            {t('securityPage.action.arm')}
          </GlassButton>
        );
      case 'arming':
        return (
          <GlassButton variant="pill" className="is-quiet" disabled={disarmBlocked} onClick={() => askDisarm('cancel')}>
            {t('securityPage.action.cancel')}
          </GlassButton>
        );
      case 'armed':
      case 'entry':
      case 'triggered':
        return (
          <GlassButton variant="pill" className={view.kind === 'armed' ? 'is-quiet' : undefined} disabled={disarmBlocked} onClick={() => askDisarm('disarm')}>
            <LockOpen size={18} strokeWidth={2.2} aria-hidden="true" />
            {t('securityPage.action.disarm')}
          </GlassButton>
        );
      default:
        return null;
    }
  })();

  // ---------- Locks: the card and the panel of Stanze (SecurityLocks) ----------
  // false puts the ring back: nothing is sent without Home Assistant or without access.control.
  const requestLock = (entityId: string, name: string, command: LockCommand) => {
    if (!canControlLocks || !live) return false;
    setLockMessage('');
    return lockGate.request(entityId, name, command) ? undefined : false;
  };

  // ---------- Sensors ----------
  /** A window has the window of the prototype (WindowIcon, as /dev/pagina); a door, a garage, an opening the door. */
  const openingIcon = (entityId: string, open: boolean) =>
    `${haStates[entityId]?.rawAttributes?.device_class ?? ''}`.toLowerCase() === 'window' ? (
      <WindowIcon size={18} strokeWidth={2.2} />
    ) : open ? (
      <DoorOpen size={18} strokeWidth={2.2} />
    ) : (
      <DoorClosed size={18} strokeWidth={2.2} />
    );
  const sensorValue = (item: SensorItem) => t(sensorStateKey(item));
  const sensorIcon = (item: SensorItem) => {
    if (item.kind === 'contact') return openingIcon(item.entityId, item.active);
    if (item.kind === 'motion') return <PersonStanding size={18} strokeWidth={2.2} />;
    if (item.kind === 'leak') return <Droplets size={18} strokeWidth={2.2} />;
    if (item.kind === 'vibration') return <Vibrate size={18} strokeWidth={2.2} />;
    return <ShieldAlert size={18} strokeWidth={2.2} />;
  };
  /** Open, wet or on: something to look at (a movement is not, by itself). */
  const sensorWarns = (item: SensorItem) => item.active && item.kind !== 'motion' && item.kind !== 'vibration';
  const sensorRow = (item: SensorItem) => (
    <GlassListRow
      key={item.entityId}
      title={item.name}
      icon={sensorIcon(item)}
      iconShape="square"
      className={sensorWarns(item) ? 'security-row-open' : undefined}
      value={sensorValue(item)}
    />
  );
  const sensorCount = sensorIds.length === 1 ? t('securityPage.sensors.one') : t('securityPage.sensors.many', { count: sensorIds.length });
  const cameraCount = cameras.length === 1 ? t('securityPage.cameras.one') : t('securityPage.cameras.many', { count: cameras.length });
  const cameraTile = (camera: CameraViewerItem) => (
    <GlassCameraTile
      key={camera.entityId}
      name={camera.name}
      imageUrl={camera.snapshotUrl}
      statusLabel={camera.isOffline ? t('securityPage.cameras.offline') : t('securityPage.cameras.live')}
      live={!camera.isOffline}
      offline={camera.isOffline}
      refreshMs={CAMERA_PREVIEW_REFRESH_MS}
      ariaLabel={t('securityPage.cameras.open', { name: camera.name })}
      onPress={() => setCameraOpen(camera.entityId)}
    />
  );

  // ---------- Activity rows ----------
  const activityRow = (event: ActivityEvent) => {
    let title = event.name;
    let note: string;
    let icon: React.ReactNode;
    let warn = false;
    if (event.kind === 'alarm') {
      title = t('securityPage.activity.alarm');
      if (event.state === 'triggered') {
        note = t('securityPage.activity.triggered');
        icon = <BellRing size={18} strokeWidth={2.2} />;
        warn = true;
      } else if (event.state === 'disarmed') {
        note = t('securityPage.activity.disarmed');
        icon = <Shield size={18} strokeWidth={2.2} />;
      } else {
        note = t('securityPage.activity.armed', { mode: modeLabel(event.state) });
        icon = <ShieldCheck size={18} strokeWidth={2.2} />;
      }
    } else if (event.kind === 'lock') {
      const locked = event.state === 'locked';
      note = `${t('securityPage.activity.lock')} · ${t(event.state === 'jammed' ? 'securityPage.locks.jammed' : locked ? 'securityPage.locks.locked' : 'securityPage.locks.unlocked')}`;
      icon = locked ? <Lock size={18} strokeWidth={2.2} /> : <LockOpen size={18} strokeWidth={2.2} />;
      warn = event.state === 'jammed';
    } else {
      const open = event.state === 'on';
      note = `${t('securityPage.activity.opening')} · ${t(open ? 'securityPage.openings.open' : 'securityPage.openings.closed')}`;
      icon = openingIcon(event.entityId, open);
    }
    return (
      <GlassListRow
        key={event.id}
        title={title}
        note={note}
        icon={icon}
        iconShape="square"
        tone={warn ? undefined : 'security'}
        className={warn ? 'security-row-alarm' : undefined}
        value={<time dateTime={new Date(event.at).toISOString()}>{formatClock(event.at, locale)}</time>}
      />
    );
  };

  // ---------- The code sheet of the alarm ----------
  const auth = alarm.auth;
  const pendingLabel = (() => {
    const state = auth.pendingAlarmState ?? '';
    if (state === 'disarmed') return t('securityPage.action.disarm');
    if (state === 'triggered') return t('securityPage.sheet.triggerTitle');
    return t('securityPage.sheet.armAction', { mode: modeLabel(state) });
  })();

  const showSos = canControl && Boolean(alarmId) && supportsTrigger(alarmEntity) && view.kind !== 'triggered';
  const feedback = alarm.commandFeedback || lockMessage;
  const activeCamera = cameraOpen ? cameras.find((camera) => camera.entityId === cameraOpen) ?? null : null;

  const closeSubPage = () => {
    if (routedSubPage) onNavigate(routedSubPage === 'codes' ? '/security/settings' : '/security');
    else setSubPageId(null);
  };
  const subPage =
    routedSubPage === 'codes' && canManage ? (
      <SubPage key="security-codes" title={t('securityPage.settings.codes')} onClose={closeSubPage}>
        <SecurityCodesPage
          haStates={haStates}
          alarmCards={alarmSecurityProfiles.filter((profile) => profile.widgetId).map((profile) => ({
            widgetId: profile.widgetId!,
            entityId: profile.entityId,
            requireDeviceConfirmation: profile.requireDeviceConfirmation ?? false,
          }))}
          deviceAuthUser={deviceAuthUser}
          onOpenProfileSecurity={() => onNavigate('/settings/profile/security')}
        />
      </SubPage>
    ) : routedSubPage === 'settings' && canManage ? (
      <SubPage key="security-settings" title={t('securityPage.settings.title')} detail={t('securityPage.settings.detail')} onClose={closeSubPage}>
        <SecuritySettings haStates={haStates} alarmId={alarmId} onChange={reloadSelection} onNavigate={onNavigate} onCallApi={onCallApi} online={live} />
      </SubPage>
    ) : subPageId === 'sensors' ? (
      <SubPage key="security-sensors" title={t('securityPage.sensors.title')} detail={sensorCount} onClose={closeSubPage}>
        <GlassList ariaLabel={t('securityPage.sensors.title')} footer={canManage ? t('securityPage.sensors.foot') : undefined}>
          {sensors.map(sensorRow)}
        </GlassList>
      </SubPage>
    ) : subPageId === 'cameras' ? (
      <SubPage key="security-cameras" title={t('securityPage.cameras.title')} detail={cameraCount} onClose={closeSubPage}>
        <div className="page-section">
          <div className="page-tiles is-fill">{cameras.map(cameraTile)}</div>
          <p className="glass-list-footer">{t('securityPage.cameras.foot')}</p>
        </div>
      </SubPage>
    ) : subPageId === 'activity' ? (
      <SubPage key="security-activity" title={t('securityPage.activity.title')} detail={t('securityPage.activity.detail')} onClose={closeSubPage}>
        <GlassList ariaLabel={t('securityPage.activity.title')} footer={t('securityPage.activity.foot')}>
          {activity === null ? null : activity.length ? activity.map(activityRow) : <GlassListRow title={t('securityPage.activity.none')} />}
        </GlassList>
      </SubPage>
    ) : null;

  return (
    <PageFrame fn="security" className="security-page" subPage={subPage}>
      <div className="page-wrap" data-testid="security-page">
        <PageHeader
          title={t('securityPage.title')}
          onBack={inBar ? undefined : () => onNavigate('/casa')}
          backLabel={t('securityPage.backToCasa')}
          tools={
            canManage ? (
              <PageHeaderButton label={t('securityPage.settings.open')} icon={<SettingsIcon size={20} strokeWidth={2.4} />} onClick={() => onNavigate('/security/settings')} />
            ) : undefined
          }
        />

        <div className="page-columns">
          <div className="security-top-main">
            <SecurityShield kind={view.kind} icon={shieldIcon} title={shieldText.title} detail={shieldText.detail}>
              {shieldCommand}
            </SecurityShield>
            {feedback ? (
              <p className="security-feedback" role="status" data-testid="security-feedback">
                {feedback}
              </p>
            ) : null}
          </div>

          {sensors.length ? (
            <GlassList
              title={openings.length ? t('securityPage.openings.title') : t('securityPage.sensors.title')}
              detail={
                !openings.length
                  ? sensorCount
                  : openNow.length === 0
                    ? t('securityPage.openings.allClosed')
                    : openNow.length === 1
                      ? t('securityPage.openings.oneOpen')
                      : t('securityPage.openings.manyOpen', { count: openNow.length })
              }
              allRow={{ label: t('securityPage.openings.all'), count: sensorIds.length, onPress: () => setSubPageId('sensors') }}
              className="security-openings"
            >
              {/* Without doors and windows among those shown, the preview is the first of the sensors: never the row "Tutti" alone. */}
              {!openings.length ? sensors.slice(0, OPENINGS_ON_PAGE).map(sensorRow) : null}
              {openings.slice(0, OPENINGS_ON_PAGE).map((item) => (
                <GlassListRow
                  key={item.entityId}
                  title={item.name}
                  icon={openingIcon(item.entityId, item.open)}
                  iconShape="square"
                  className={item.open ? 'security-row-open' : undefined}
                  value={!item.available ? t('securityPage.locks.unavailable') : t(item.open ? 'securityPage.openings.open' : 'securityPage.openings.closed')}
                />
              ))}
            </GlassList>
          ) : null}
        </div>

        {locks.length ? (
          <section className="page-section" aria-labelledby="security-locks-title">
            <div className="glass-list-head">
              <h2 id="security-locks-title" className="glass-list-title">
                {t('securityPage.locks.title')}
              </h2>
            </div>
            <React.Suspense fallback={<GlassSkeleton shape="tiles" count={locks.length} className="is-wide security-locks" />}>
              <SecurityLocks locks={locks} haStates={haStates} live={live} onCallApi={onCallApi} onCallService={onCallService} onLockCommand={requestLock} />
            </React.Suspense>
          </section>
        ) : null}

        {cameras.length ? (
          <section className="page-section" aria-labelledby="security-cameras-title">
            <div className="glass-list-head">
              <h2 id="security-cameras-title" className="glass-list-title">
                {t('securityPage.cameras.title')}
              </h2>
              <button type="button" className="glass-list-more" onClick={() => setSubPageId('cameras')}>
                {t('securityPage.more.cameras')}
                <ChevronRight size={17} strokeWidth={2.4} aria-hidden="true" />
              </button>
            </div>
            <div className="page-tiles is-media security-cameras">
              {cameras.slice(0, CAMERA_PREVIEWS).map(cameraTile)}
            </div>
          </section>
        ) : null}

        {/* Only once the history of Home Assistant was read: never an empty box. */}
        {live && activitySources.length && activity !== null ? (
          <GlassList
            title={t('securityPage.activity.title')}
            more={{ label: t('securityPage.more.activity'), onPress: () => setSubPageId('activity') }}
            className="security-activity"
          >
            {activity.length ? (
              activity.slice(0, ACTIVITY_ON_PAGE).map(activityRow)
            ) : (
              <GlassListRow title={t('securityPage.activity.none')} />
            )}
          </GlassList>
        ) : null}

        {showSos ? (
          <GlassHoldButton
            danger
            label={t('securityPage.sos.label')}
            note={t('securityPage.sos.note')}
            disabled={commandBlocked}
            onConfirm={() => alarm.beginAlarmStateChange('triggered')}
          />
        ) : null}
      </div>

      {/* Arming: the Modes sheet is its confirmation. */}
      <GlassSheet
        isOpen={modesOpen}
        onClose={() => setModesOpen(false)}
        title={t('securityPage.sheet.armTitle')}
        detail={t('securityPage.sheet.armDetail')}
        action={chosenMode ? { label: t('securityPage.sheet.armAction', { mode: modeLabel(chosenMode) }), icon: <Lock size={18} strokeWidth={2.2} />, onPress: arm } : undefined}
        note={exitSeconds ? t('securityPage.sheet.exitNote', { seconds: Math.round(exitSeconds) }) : undefined}
      >
        <GlassTiles
          size="choice"
          ariaLabel={t('securityPage.sheet.modes')}
          value={chosenMode}
          onChange={(value) => setArmMode(value)}
          options={modes.map((mode) => ({ value: mode.state, label: t(mode.label), note: t(mode.note), icon: MODE_ICONS[mode.state] }))}
        />
        {openNow.length ? (
          <p className="security-sheet-warn" role="note">
            {t('securityPage.sheet.openWarning', { names: openNow.map((item) => item.name).join(', ') })}
          </p>
        ) : null}
      </GlassSheet>

      {/* Disarming with no code: a short confirmation. */}
      <GlassSheet
        isOpen={confirmDisarm !== null}
        onClose={() => setConfirmDisarm(null)}
        title={t(confirmDisarm === 'cancel' ? 'securityPage.sheet.cancelTitle' : 'securityPage.sheet.disarmTitle')}
        action={{
          label: t('securityPage.action.disarm'),
          icon: <LockOpen size={18} strokeWidth={2.2} />,
          onPress: () => {
            setConfirmDisarm(null);
            alarm.beginAlarmStateChange('disarmed');
          },
        }}
      >
        {null}
      </GlassSheet>

      {auth.isOpen ? (
        <React.Suspense fallback={<GlassSheetSkeleton title={pendingLabel} onClose={auth.close} />}>
          {/* The one code sheet of the alarm, the same as the Alarm panel and card of the Dashboard. */}
          <AlarmCodeSheet auth={auth} title={pendingLabel} />
        </React.Suspense>
      ) : null}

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

      {activeCamera ? (
        <React.Suspense fallback={<GlassCameraViewerSkeleton title={activeCamera.name} onClose={() => setCameraOpen(null)} />}>
          <CameraViewer
            isOpen
            cameras={cameras}
            activeEntityId={activeCamera.entityId}
            onActiveEntityChange={setCameraOpen}
            onClose={() => setCameraOpen(null)}
            nativeApi={onCallApi ? { callApi: onCallApi, subscribeApi: onSubscribeApi, connected: live } : undefined}
            commandsEnabled={live}
            onPtzMove={onCameraPtzMove}
            onPtzStop={onCameraPtzStop}
          />
        </React.Suspense>
      ) : null}
    </PageFrame>
  );
}

export default SecurityPage;

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BellRing, DoorClosed, Home, Lock, LockOpen, Moon, Plane, RectangleVertical, Shield, ShieldCheck, ShieldPlus, Timer, type LucideIcon } from 'lucide-react';
import { usePanelsTranslations } from '../../../i18n/panelsTranslations';
import { useI18n } from '../../../i18n/I18nProvider';
import { useCan } from '../../../security/AccessControlProvider';
import type { MockEntityStateMap } from '../../../types/ha';
import { GlassButton } from '../../ui/GlassButton';
import { GlassHoldButton } from '../../ui/GlassHoldButton';
import { GlassList } from '../../ui/GlassList';
import { GlassListRow } from '../../ui/GlassListRow';
import { GlassSheetSkeleton } from '../../ui/GlassSheetSkeleton';
import { SecurityShield } from '../../../pages/security/SecurityShield';
import type { ShieldKind } from '../../../pages/security/securityPageModel';
import { GlassCameraViewerSkeleton } from '../../ui/GlassCameraViewerSkeleton';
import { normalizeAlarmState } from '../../../utils/alarmUtils';
import type { AlarmActionAuthOptions } from '../../../utils/alarmSecurityPolicy';
import { useAlarmAuthorization, type AlarmAuthorization, type AlarmDeviceAuth } from '../../security/useAlarmAuthorization';
import { buildCameraCardModel } from '../../widgets/cameraCardModel';
import type { Widget } from '../../../types/dashboardModels';
import {
  alarmCanTrigger,
  alarmExitDelay,
  alarmHouseOf,
  alarmModesOf,
  alarmTriggerZone,
  camerasInArea,
  findAlarmEntityId,
  secondsLeft,
  type AlarmModeId,
  type HouseEntity,
} from '../model/panelRules';
import { entityChangedAt, formatPanelSpan } from '../model/panelTime';
import { useEntityRegistry } from './panelData';
import { usePanelServices } from './panelServicesContext';
import { PanelFrame } from './shell/PanelFrame';
import type { PanelLive } from './shell/PanelShell';
import '../theme/panelLive.css';
import '../theme/panels.css';

const AlarmCodeSheet = React.lazy(() => import('../../security/AlarmCodeSheet'));

/** What a command returns: false when it did not go. */
export type AlarmActionResult = boolean | void | Promise<boolean | void>;

/** The command of each state the panel can ask. */
const COMMAND_OF_STATE: Record<string, keyof AlarmPanelCommands> = {
  disarmed: 'disarm',
  armed_home: 'home',
  armed_away: 'away',
  armed_night: 'night',
  armed_vacation: 'vacation',
  armed_custom_bypass: 'custom_bypass',
  triggered: 'trigger',
};

/** How it was authorised, told to the command so that the Dashboard does not ask it again. */
const authOptionsOf = (how: AlarmAuthorization): AlarmActionAuthOptions | undefined =>
  how === 'code' ? { manualCodeVerified: true } : how === 'device' ? { deviceAuthVerified: true } : undefined;

/*
 * The alarm: its modes, what is open before arming it, the time to leave, and
 * when it goes off what to do. Every command goes through the same gate as
 * before (code, device authorization, attempts, audit); a mode the entity does
 * not declare is not shown, and without permission only the state stays.
 */

const CameraViewer = React.lazy(() => import('../../camera/CameraViewer').then((module) => ({ default: module.CameraViewer })));

type AlarmCommand = (code?: string, options?: AlarmActionAuthOptions) => AlarmActionResult;

export type AlarmPanelModel = {
  name: string;
  state: string;
  status?: string;
  codeArmRequired?: boolean;
  unlockCode?: string;
  localExtraCode?: string;
  requireAuthToDisarm?: boolean;
  supportedFeatures?: number;
  activityLogLimit?: number;
  activityTimeline?: Array<{ id: string; text: string }>;
  rawAttributes?: Record<string, unknown>;
};

export type AlarmPanelCommands = {
  disarm: AlarmCommand;
  home: AlarmCommand;
  away: AlarmCommand;
  night: AlarmCommand;
  vacation: AlarmCommand;
  custom_bypass: AlarmCommand;
  trigger: AlarmCommand;
};

export type AlarmPanelProps = {
  alarm: AlarmPanelModel;
  haStates: MockEntityStateMap;
  commands: AlarmPanelCommands;
  onAuthorizeDeviceAuth?: (label: string) => Promise<boolean>;
  /** Opens the whole Security page; without it (tests, the lab) the link is not shown. */
  onOpenSecurity?: () => void;
  closeLabel?: string;
  live?: PanelLive;
  onClose: () => void;
};

const MODE_LOOK: Record<AlarmModeId, { Icon: LucideIcon; rgb: string; label: 'amModeHome' | 'amModeAway' | 'amModeNight' | 'amModeVacation' | 'amModeCustom' }> = {
  home: { Icon: Home, rgb: '10 132 255', label: 'amModeHome' },
  away: { Icon: Shield, rgb: '31 157 76', label: 'amModeAway' },
  night: { Icon: Moon, rgb: '94 92 230', label: 'amModeNight' },
  vacation: { Icon: Plane, rgb: '200 120 20', label: 'amModeVacation' },
  custom_bypass: { Icon: ShieldPlus, rgb: '20 140 160', label: 'amModeCustom' },
};

const ALERT_RGB = '255 69 58';
/** In the panel: the first doors and windows and the last events; the rest is on the Security page. */
const CONTACTS_SHOWN = 4;
const EVENTS_SHOWN = 3;

const modeOfState = (state: string | undefined): AlarmModeId | null => {
  const mode = state?.replace(/^armed_/, '');
  return mode && mode in MODE_LOOK && state?.startsWith('armed_') ? (mode as AlarmModeId) : null;
};

const clock = (time: number, locale: string) => new Date(time).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });

const namesOf = (items: HouseEntity[]) => items.map((item) => item.name).join(', ');

export function AlarmPanel({ alarm, haStates, commands, onAuthorizeDeviceAuth, onOpenSecurity, closeLabel, live, onClose }: AlarmPanelProps) {
  const pt = usePanelsTranslations();
  const { locale, t } = useI18n();
  const canControl = useCan('security.control');
  const services = usePanelServices();
  const registry = useEntityRegistry();
  const state = normalizeAlarmState(alarm.state || alarm.status);
  const attributes = alarm.rawAttributes;
  const [askingMode, setAskingMode] = useState<AlarmModeId | null>(null);
  const [chosenMode, setChosenMode] = useState<AlarmModeId | null>(null);
  const [silenced, setSilenced] = useState(false);
  const [cameraId, setCameraId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // The passkey of the device as the Dashboard gives it: its check also says whether it can be used.
  const deviceAuth = useMemo<AlarmDeviceAuth>(
    () => ({
      isEnrolled: true,
      isBiometricAvailable: async () => Boolean(onAuthorizeDeviceAuth),
      authenticate: (label) => (onAuthorizeDeviceAuth ? onAuthorizeDeviceAuth(label) : Promise.resolve(false)),
    }),
    [onAuthorizeDeviceAuth],
  );

  const triggered = state === 'triggered';
  const arming = state === 'arming';
  const pending = state === 'pending';
  const disarming = state === 'disarming';
  const unavailable = state === 'unavailable' || state === 'unknown';
  const moving = arming || pending || disarming;

  const entityId = findAlarmEntityId(haStates, attributes);
  // What a command asks, the same as /security and the Alarm card (useAlarmAuthorization).
  const authorization = useAlarmAuthorization({
    target: {
      entityId: entityId ?? alarm.name,
      attributes,
      codeArmRequired: alarm.codeArmRequired,
      profile: { entityId: entityId ?? alarm.name, unlockCode: alarm.unlockCode, localExtraCode: alarm.localExtraCode, requireDeviceConfirmation: alarm.requireAuthToDisarm },
      auditContext: alarm.name || t('alarm.fallback'),
    },
    deviceAuth,
    run: async (nextState, haCode, how) => {
      const command = COMMAND_OF_STATE[nextState];
      if (!command) return false;
      const done = await commands[command](haCode, authOptionsOf(how));
      return done !== false;
    },
    available: !(state === 'unavailable' || state === 'unknown'),
  });
  const areaOf = registry?.entityAreaByEntityId ?? null;
  const area = entityId ? areaOf?.[entityId] ?? null : null;
  const house = alarmHouseOf(haStates, areaOf, area);
  const openDoors = house.doors.filter((item) => item.on);
  const openWindows = house.windows.filter((item) => item.on);
  const openings = [...openDoors, ...openWindows];
  const sirensOn = house.sirens.filter((item) => item.on);

  const zone = triggered ? alarmTriggerZone(attributes, haStates) : null;
  const zoneArea = zone?.entityId ? areaOf?.[zone.entityId] ?? null : null;
  const cameras = triggered ? camerasInArea(haStates, areaOf, zoneArea ?? area) : [];

  const changedAt = entityChangedAt(entityId ? haStates[entityId] : undefined);
  const seenAt = useRef(now);
  useEffect(() => {
    if (arming) seenAt.current = Date.now();
  }, [arming]);
  const delay = arming ? alarmExitDelay(attributes) : null;
  const ticking = delay !== null || (triggered && sirensOn.length > 0);
  useEffect(() => {
    if (!ticking) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [ticking]);
  const left = delay !== null ? secondsLeft(delay, changedAt ?? seenAt.current, now) : null;

  const modes = alarmModesOf(alarm.supportedFeatures);
  const armMode = modeOfState(state) ?? (arming ? modeOfState(String(attributes?.next_state ?? attributes?.arm_mode ?? '')) : null);
  const tint = triggered ? ALERT_RGB : armMode ? MODE_LOOK[armMode].rgb : null;

  const disarm = () => authorization.request('disarmed');
  const arm = (mode: AlarmModeId) => authorization.request(`armed_${mode}`);
  /** The command the code sheet confirms. */
  const sheetTitle = (() => {
    const asked = authorization.auth.pendingAlarmState ?? '';
    if (asked === 'disarmed') return t('securityPage.action.disarm');
    if (asked === 'triggered') return t('securityPage.sheet.triggerTitle');
    const mode = modeOfState(asked);
    return mode ? t('securityPage.sheet.armAction', { mode: pt(MODE_LOOK[mode].label) }) : t('securityPage.action.arm');
  })();

  const pickMode = (mode: AlarmModeId) => {
    if (openings.length > 0) {
      setAskingMode(mode);
      return;
    }
    arm(mode);
  };

  const silence = async () => {
    if (!services) return;
    const done = await services.callService('siren', 'turn_off', { entity_id: sirensOn.map((item) => item.entityId) });
    if (done) setSilenced(true);
  };

  const spanWords = { min: pt('spanMin'), hour: pt('spanHour'), day: pt('spanDay') };

  const subtitle = [
    openWindows.length === 1 ? pt('amSubOpenWindow') : openWindows.length > 1 ? pt('amSubOpenWindows', { n: openWindows.length }) : null,
    openDoors.length === 1 ? pt('amSubOpenDoor') : openDoors.length > 1 ? pt('amSubOpenDoors', { n: openDoors.length }) : null,
  ].filter(Boolean).join(' · ') || (house.doors.length + house.windows.length > 0 ? pt('amSubClosed') : '');
  const timeline = (alarm.activityTimeline ?? []).slice(0, Math.max(1, alarm.activityLogLimit ?? 6));

  const cameraItems = cameras.map((id) => {
    const camera = buildCameraCardModel({ entityId: id, title: id, status: haStates[id]?.state } as Widget, haStates[id]);
    return {
      entityId: id,
      name: camera.title,
      statusLabel: camera.statusLabel,
      subtitle: camera.subtitle,
      streamUrl: camera.streamUrl,
      snapshotUrl: camera.imageUrl,
      isOffline: !camera.isAvailable,
    };
  });

  // The shield of the Security page (SecurityShield), with the same words: one look for the alarm everywhere.
  const kind: ShieldKind = unavailable
    ? 'unavailable'
    : triggered
      ? 'triggered'
      : pending
        ? 'entry'
        : arming
          ? 'arming'
          : disarming
            ? 'disarming'
            : armMode
              ? 'armed'
              : 'disarmed';
  const since = changedAt !== null ? clock(changedAt, locale) : null;
  const modeName = (mode: AlarmModeId) => t(`securityPage.mode.${mode === 'custom_bypass' ? 'custom' : mode}`);
  const shieldIcon = (() => {
    const props = { size: 48, strokeWidth: 1.8 } as const;
    if (kind === 'armed') return <ShieldCheck {...props} />;
    if (kind === 'arming' || kind === 'entry') return <Timer {...props} />;
    if (kind === 'triggered') return <BellRing {...props} />;
    return <Shield {...props} />;
  })();
  const shieldTitle =
    kind === 'unavailable'
      ? t('securityPage.shield.unavailable')
      : kind === 'triggered'
        ? t('securityPage.shield.triggered')
        : kind === 'entry'
          ? left !== null ? t('securityPage.shield.entryIn', { seconds: left }) : t('securityPage.shield.entryNow')
          : kind === 'arming'
            ? left !== null ? t('securityPage.shield.exitIn', { seconds: left }) : t('securityPage.shield.arming')
            : kind === 'disarming'
              ? t('securityPage.shield.disarming')
              : kind === 'armed'
                ? t('securityPage.shield.armed')
                : t('securityPage.shield.disarmed');
  const shieldDetail =
    kind === 'triggered'
      ? zone && since ? t('securityPage.detail.triggeredBy', { name: zone.name, time: since }) : since ? t('securityPage.detail.since', { time: since }) : zone?.name
      : kind === 'entry'
        ? t('securityPage.detail.entry')
        : kind === 'arming'
          ? armMode ? t('securityPage.sheet.armAction', { mode: modeName(armMode) }) : t('securityPage.detail.arming')
          : kind === 'armed' && armMode
            ? since ? t('securityPage.detail.armedSince', { mode: modeName(armMode), time: since }) : modeName(armMode)
            : kind === 'disarmed'
              ? openings.length === 0
                ? t('securityPage.detail.allClosed')
                : openings.length === 1
                  ? t('securityPage.detail.oneOpen', { name: openings[0].name })
                  : t('securityPage.detail.manyOpen', { count: openings.length })
              : undefined;
  const chosen = chosenMode && modes.includes(chosenMode) ? chosenMode : modes[0] ?? null;
  const shieldCommand = !canControl ? null : kind === 'disarmed' ? (
    <GlassButton variant="pill" disabled={!chosen} onClick={() => chosen && pickMode(chosen)}>
      <Lock size={18} strokeWidth={2.2} aria-hidden="true" />
      {chosen ? t('securityPage.sheet.armAction', { mode: modeName(chosen) }) : t('securityPage.action.arm')}
    </GlassButton>
  ) : kind === 'arming' ? (
    <GlassButton variant="pill" className="is-quiet" onClick={disarm}>
      {t('securityPage.action.cancel')}
    </GlassButton>
  ) : kind === 'armed' || kind === 'entry' || kind === 'triggered' ? (
    <GlassButton variant="pill" className={kind === 'armed' ? 'is-quiet' : undefined} onClick={disarm}>
      <LockOpen size={18} strokeWidth={2.2} aria-hidden="true" />
      {t('securityPage.action.disarm')}
    </GlassButton>
  ) : null;

  // Doors and windows one by one, the open ones first.
  const contacts = [...house.doors, ...house.windows].sort((one, other) => Number(other.on) - Number(one.on));
  const contactIcon = (item: HouseEntity) => (house.windows.includes(item) ? <RectangleVertical size={18} strokeWidth={2.2} /> : <DoorClosed size={18} strokeWidth={2.2} />);

  return (
    <PanelFrame tintRgb={tint} name={alarm.name} status={subtitle} live={live} closeLabel={closeLabel} onClose={onClose}>
      <div className="alarm-panel">
        <div className="alarm-panel-side">
          <SecurityShield kind={kind} icon={shieldIcon} title={shieldTitle} detail={shieldDetail}>
            {shieldCommand}
          </SecurityShield>

          {triggered ? (
            <div className="alarm-panel-sos" role="alert">
              <span className="dv-t2">{[sirensOn.length > 0 && !silenced && changedAt !== null ? pt('amSirenFor', { time: formatPanelSpan(now - changedAt, spanWords) }) : null, pt('amIfNotYou')].filter(Boolean).join(' ')}</span>
              <span className="dv-pn-actions">
                <a className="dv-pn-pill is-on" href="tel:112">{pt('amCall')}</a>
                {canControl && sirensOn.length > 0 ? (
                  <button type="button" className="dv-pn-pill" disabled={silenced || !services} onClick={() => void silence()}>
                    {silenced ? pt('amSilenced') : pt('amSilence')}
                  </button>
                ) : null}
                {cameraItems.length > 0 ? (
                  <button type="button" className="dv-pn-pill" onClick={() => setCameraId(cameraItems[0].entityId)}>{pt('amSeeCamera')}</button>
                ) : null}
              </span>
            </div>
          ) : null}

          {askingMode && !triggered && openings.length > 0 ? (
            <div className="dv-banner dv-pn-banner" role="alert">
              <RectangleVertical size={18} strokeWidth={2.2} aria-hidden="true" />
              <span>
                <b>{openings.length === 1 ? pt('amWarnOne', { name: openings[0].name }) : pt('amWarnMany', { n: openings.length, names: namesOf(openings) })}</b>
                <span>{pt('amWarnAsk')}</span>
                <span className="dv-pn-actions">
                  <button
                    type="button"
                    className="dv-pn-pill is-on"
                    onClick={() => {
                      arm(askingMode);
                      setAskingMode(null);
                    }}
                  >
                    {pt('amForce')}
                  </button>
                  <button type="button" className="dv-pn-pill" onClick={() => setAskingMode(null)}>{pt('cancel')}</button>
                </span>
              </span>
            </div>
          ) : null}

          {kind === 'disarmed' && canControl && modes.length > 1 ? (
            <GlassList caption={pt('amHowToArm')} ariaLabel={pt('amModesAria')}>
              {modes.map((mode) => {
                const look = MODE_LOOK[mode];
                return (
                  <GlassListRow
                    key={mode}
                    role="radio"
                    title={modeName(mode)}
                    note={t(`securityPage.modeNote.${mode === 'custom_bypass' ? 'custom' : mode}`)}
                    icon={<look.Icon size={18} strokeWidth={2.2} />}
                    iconShape="square"
                    selected={mode === chosen}
                    onPress={() => {
                      setAskingMode(null);
                      setChosenMode(mode);
                    }}
                  />
                );
              })}
            </GlassList>
          ) : null}
        </div>

        <div className="alarm-panel-side">
          {contacts.length > 0 ? (
            <GlassList
              caption={`${t('securityPage.openings.title')} · ${openings.length === 0 ? t('securityPage.openings.allClosed') : openings.length === 1 ? t('securityPage.openings.oneOpen') : t('securityPage.openings.manyOpen', { count: openings.length })}`}
            >
              {contacts.slice(0, CONTACTS_SHOWN).map((item) => (
                <GlassListRow
                  key={item.entityId}
                  title={item.name}
                  icon={contactIcon(item)}
                  iconShape="square"
                  className={item.on ? 'security-row-open' : undefined}
                  value={t(item.on ? 'securityPage.openings.open' : 'securityPage.openings.closed')}
                />
              ))}
            </GlassList>
          ) : null}

          {timeline.length > 0 ? (
            <GlassList caption={t('securityPage.activity.title')}>
              {timeline.slice(0, EVENTS_SHOWN).map((entry) => (
                <GlassListRow key={entry.id} title={entry.text} />
              ))}
            </GlassList>
          ) : null}

          {canControl && alarmCanTrigger(alarm.supportedFeatures) && !triggered ? (
            <GlassHoldButton danger label={t('securityPage.sos.label')} note={t('securityPage.sos.note')} disabled={moving || unavailable} onConfirm={() => authorization.request('triggered')} />
          ) : null}

          {onOpenSecurity ? (
            <GlassButton
              variant="text"
              className="alarm-panel-open"
              onClick={() => {
                onClose();
                onOpenSecurity();
              }}
            >
              {pt('amOpenSecurity')}
            </GlassButton>
          ) : null}
        </div>
      </div>

      {authorization.auth.isOpen ? (
        <React.Suspense fallback={<GlassSheetSkeleton title={sheetTitle} onClose={authorization.auth.close} />}>
          {/* The one code sheet of the alarm, over the panel (decided 2026-11-20). */}
          <AlarmCodeSheet auth={authorization.auth} title={sheetTitle} />
        </React.Suspense>
      ) : null}

      {cameraId ? (
        <React.Suspense fallback={<GlassCameraViewerSkeleton title={cameraItems.find((item) => item.entityId === cameraId)?.name} onClose={() => setCameraId(null)} />}>
          <CameraViewer
            isOpen
            cameras={cameraItems}
            activeEntityId={cameraId}
            onActiveEntityChange={setCameraId}
            onClose={() => setCameraId(null)}
            commandsEnabled={false}
          />
        </React.Suspense>
      ) : null}
    </PanelFrame>
  );
}

export default AlarmPanel;

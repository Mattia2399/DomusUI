import { useState } from 'react';
import {
  BatteryCharging,
  Clock3,
  EyeOff,
  House,
  MonitorSmartphone,
  MoonStar,
  Play,
  PlugZap,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { useKioskCopy, type KioskCopyKey } from '../../i18n/kioskCopy';
import { useScreensaverCopy } from '../../i18n/screensaverCopy';
import { isStandaloneDisplay, supportsFullscreen, supportsWakeLock, type FullscreenStatus, type WakeLockStatus } from '../kiosk/kioskDisplay';
import { startKioskPanel } from '../kiosk/kioskLaunch';
import {
  DEFAULT_KIOSK_START_ROUTE,
  resolveKioskStartRoute,
  saveKioskPreferences,
  useKioskPreferences,
  type KioskPreferences,
} from '../kiosk/kioskPreferences';
import { useKioskSession } from '../kiosk/kioskSession';
import {
  SCREENSAVER_TIMEOUT_MINUTES,
  requestScreensaverPreview,
  saveScreensaverPreferences,
  useScreensaverPreferences,
  type ScreensaverPreferences,
} from '../screensaver/screensaverPreferences';
import type { DevicePowerCallApi, PowerPolicy } from '../../services/devicePowerClient';
import type { MockEntityStateMap } from '../../types/ha';
import { GlassButton } from '../ui/GlassButton';
import { GlassList } from '../ui/GlassList';
import { GlassListRow } from '../ui/GlassListRow';
import { GlassLoader } from '../ui/GlassLoader';
import { GlassNumberInput } from '../ui/GlassNumberInput';
import { GlassSearchField } from '../ui/GlassSearchField';
import { GlassSheet } from '../ui/GlassSheet';
import { GlassSwitch } from '../ui/GlassSwitch';
import { GlassTextInput } from '../ui/GlassTextInput';
import { POWER_STATUS_COPY, powerEntityName, useDevicePowerPolicy } from './useDevicePowerPolicy';

const FULLSCREEN_COPY: Record<FullscreenStatus, KioskCopyKey> = {
  active: 'fullscreenActive',
  inactive: 'fullscreenInactive',
  unsupported: 'fullscreenUnsupported',
  rejected: 'fullscreenRejected',
  standalone: 'fullscreenStandalone',
};

const WAKE_LOCK_COPY: Record<WakeLockStatus, KioskCopyKey> = {
  active: 'wakeLockActive',
  inactive: 'wakeLockInactive',
  released: 'wakeLockReleased',
  unsupported: 'wakeLockUnsupported',
  error: 'wakeLockError',
};

// A long list of entities gets a search field.
const SEARCH_FROM = 8;

type Sheet =
  | { kind: 'start' }
  | { kind: 'panelMore' }
  | { kind: 'after' }
  | { kind: 'shows' }
  | { kind: 'battery' }
  | { kind: 'plug' }
  | { kind: 'range' }
  | { kind: 'powerMore'; policyId?: string; confirm?: boolean };

export type SettingsPanelPageProps = {
  /** The main pages the person can reach now, as the navigation names them. */
  startRoutes: readonly { path: string; label: string }[];
  /** Whether the group Alimentazione is shown: the route rule of device power (device_power.manage). */
  showPower: boolean;
  callApi?: DevicePowerCallApi;
  connected: boolean;
  /** The integration offers device power management (`device_power_v1`). */
  powerSupported: boolean;
  canManagePower: boolean;
  haStates: MockEntityStateMap;
};

/**
 * Impostazioni › Questo dispositivo › Usare come pannello (impostazioni.html, panel): one page for what were the
 * pages Kiosk, Screensaver and Alimentazione e ricarica. Nothing moves where it is saved: Kiosk and screensaver stay
 * in this browser (`domusui.kiosk.v1`, `domusui.screensaver.v1`), the smart charging in Home Assistant, for the
 * client id of this browser. The third level is a sheet; never a sheet over a sheet.
 */
export function SettingsPanelPage({ startRoutes, showPower, callApi, connected, powerSupported, canManagePower, haStates }: SettingsPanelPageProps) {
  const { t } = useI18n();
  const k = useKioskCopy();
  const s = useScreensaverCopy();
  const kiosk = useKioskPreferences();
  const session = useKioskSession();
  const saver = useScreensaverPreferences();
  const [kioskStorageFailed, setKioskStorageFailed] = useState(false);
  const [saverStorageFailed, setSaverStorageFailed] = useState(false);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [query, setQuery] = useState('');
  const power = useDevicePowerPolicy({ callApi, connected, supported: powerSupported, canManage: canManagePower, haStates });
  const c = power.c;

  const updateKiosk = (change: Partial<KioskPreferences>) => setKioskStorageFailed(!saveKioskPreferences({ ...kiosk, ...change }));
  const updateSaver = (change: Partial<ScreensaverPreferences>) => setSaverStorageFailed(!saveScreensaverPreferences({ ...saver, ...change }));
  const open = (next: Sheet) => {
    setQuery('');
    setSheet(next);
  };

  // Kiosk: the start pages, and what this browser can do before the panel starts.
  const routes = startRoutes.length > 0 ? startRoutes : [{ path: DEFAULT_KIOSK_START_ROUTE, label: 'Home' }];
  const startRoute = resolveKioskStartRoute(kiosk.startRoute, routes.map(({ path }) => path));
  const startLabel = routes.find((route) => route.path === startRoute)?.label ?? startRoute;
  const fullscreen: FullscreenStatus = session.active ? session.fullscreen : isStandaloneDisplay() ? 'standalone' : supportsFullscreen() ? 'inactive' : 'unsupported';
  const wakeLock: WakeLockStatus = session.active ? session.wakeLock : supportsWakeLock() ? 'inactive' : 'unsupported';

  const duration = (minutes: number) => s(minutes === 1 ? 'minuteOne' : 'minuteMany', { count: minutes });
  const modeLabel = saver.mode === 'ambient' ? s('ambient') : s('minimal');

  const kioskFooter = kioskStorageFailed
    ? k('storageUnavailable')
    : kiosk.enabled && kiosk.hideNavigation
      ? t('settings.here.panel.exitHidden')
      : t('settings.here.panel.exitVisible');

  const sheetPolicy = sheet?.kind === 'powerMore' && sheet.policyId ? power.others.find((policy) => policy.policyId === sheet.policyId) ?? (power.bound?.policyId === sheet.policyId ? power.bound : null) : null;
  const formNote = power.pending === 'form' ? c('saving') : power.feedback?.at === 'form' ? power.feedback.text : null;

  const entityPicker = (field: 'batteryEntityId' | 'switchEntityId', options: string[]) => {
    const needle = query.trim().toLowerCase();
    const shown = needle ? options.filter((entityId) => entityId.toLowerCase().includes(needle) || powerEntityName(haStates, entityId).toLowerCase().includes(needle)) : options;
    return (
      <>
        {options.length >= SEARCH_FROM ? <GlassSearchField value={query} onChange={setQuery} label={t('settings.here.search')} placeholder={t('settings.here.search')} clearLabel={t('settings.here.clear')} /> : null}
        <GlassList ariaLabel={field === 'batteryEntityId' ? t('settings.here.power.battery') : t('settings.here.power.plug')} footer={power.errorText(field) ?? (field === 'batteryEntityId' ? c('batteryHint') : c('switchHint'))}>
          {shown.length === 0 ? <GlassListRow muted title={c('noEntities')} /> : null}
          {shown.map((entityId) => (
            <GlassListRow
              key={entityId}
              role="radio"
              title={powerEntityName(haStates, entityId)}
              note={entityId}
              selected={power.draft[field] === entityId}
              onPress={() => {
                power.setDraft((current) => ({ ...current, [field]: entityId }));
                setSheet(null);
              }}
            />
          ))}
        </GlassList>
      </>
    );
  };

  const policyStatus = (policy: PowerPolicy) => (policy.enabled ? c(POWER_STATUS_COPY[policy.runtime.status]) : c('inactive'));

  const powerMore = () => {
    if (sheet?.kind !== 'powerMore') return null;
    if (sheet.confirm && sheetPolicy) {
      return (
        <>
          <GlassList caption={c('removeTitle')} ariaLabel={c('removeTitle')} footer={c('removeBody')}>
            <GlassListRow title={sheetPolicy.label ?? c('unnamed')} note={`${sheetPolicy.batteryEntityId} · ${sheetPolicy.switchEntityId}`} icon={<PlugZap size={17} />} iconShape="square" tone="energy" />
          </GlassList>
          <div className="flex gap-2">
            <GlassButton variant="pill" size="compact" className="is-quiet flex-1" onClick={() => setSheet({ kind: 'powerMore' })}>
              {c('cancel')}
            </GlassButton>
            <GlassButton
              variant="pill"
              size="compact"
              className="flex-1"
              onClick={() => {
                power.remove(sheetPolicy);
                setSheet(null);
              }}
            >
              {c('removeConfirm')}
            </GlassButton>
          </div>
        </>
      );
    }
    if (sheetPolicy && sheetPolicy !== power.bound) {
      return (
        <GlassList caption={sheetPolicy.label ?? c('unnamed')} ariaLabel={sheetPolicy.label ?? c('unnamed')} footer={c('existingHint')}>
          <GlassListRow title={c('battery')} value={sheetPolicy.batteryEntityId} />
          <GlassListRow title={c('switchField')} value={sheetPolicy.switchEntityId} />
          <GlassListRow title={c('automation')} value={policyStatus(sheetPolicy)} />
          {!power.bound ? <GlassListRow command title={c('link')} disabled={power.busy} onPress={() => { power.link(sheetPolicy); setSheet(null); }} /> : null}
          <GlassListRow command className="is-danger" title={c('delete')} disabled={power.busy} onPress={() => setSheet({ kind: 'powerMore', policyId: sheetPolicy.policyId, confirm: true })} />
        </GlassList>
      );
    }
    const bound = power.bound;
    return (
      <>
        {power.automationOn ? (
          <GlassTextInput
            label={c('label')}
            value={power.draft.label}
            maxLength={64}
            placeholder={c('labelHint')}
            clearLabel={t('settings.here.clear')}
            describeProblem={() => t('settings.here.tooLong')}
            onCommit={(label) => power.setDraft((current) => ({ ...current, label }))}
          />
        ) : null}
        {power.automationOn ? (
          <GlassList caption={c('statusGroup')} ariaLabel={c('statusGroup')}>
            <GlassListRow title={c('battery')} icon={<BatteryCharging size={17} />} iconShape="square" tone="energy" value={!power.batteryId ? '—' : power.level === null ? c('notAvailable') : `${Math.round(power.level)} %`} />
            <GlassListRow title={c('power')} icon={<PlugZap size={17} />} iconShape="square" tone="warning" value={!power.switchId ? '—' : power.power === null ? c('notAvailable') : power.power ? c('powerOn') : c('powerOff')} />
            <GlassListRow title={c('automation')} note={bound?.runtime.status === 'error' ? c('errorDetail') : undefined} value={power.statusLabel} />
          </GlassList>
        ) : null}
        {power.others.length > 0 ? (
          <GlassList caption={c('existingGroup')} ariaLabel={c('existingGroup')} footer={c('existingHint')}>
            {power.others.map((policy) => (
              <GlassListRow key={policy.policyId} title={policy.label ?? c('unnamed')} note={policyStatus(policy)} opens onPress={() => setSheet({ kind: 'powerMore', policyId: policy.policyId })} />
            ))}
          </GlassList>
        ) : null}
        {bound ? (
          <GlassList ariaLabel={c('remove')}>
            <GlassListRow command className="is-danger" title={c('remove')} disabled={power.busy} onPress={() => setSheet({ kind: 'powerMore', policyId: bound.policyId, confirm: true })} />
          </GlassList>
        ) : null}
      </>
    );
  };

  const sheetTitle =
    sheet?.kind === 'start' ? k('startPage')
      : sheet?.kind === 'panelMore' ? t('settings.here.panel.more')
        : sheet?.kind === 'after' ? t('settings.here.saver.after')
          : sheet?.kind === 'shows' ? t('settings.here.saver.shows')
            : sheet?.kind === 'battery' ? t('settings.here.power.battery')
              : sheet?.kind === 'plug' ? t('settings.here.power.plug')
                : sheet?.kind === 'range' ? t('settings.here.power.range')
                  : t('settings.here.panel.more');

  const powerGroup = () => {
    if (!showPower) return null;
    const caption = t('settings.here.power.group');
    const notice = (title: string, note?: string, retry?: boolean) => (
      <GlassList caption={caption} ariaLabel={caption}>
        <GlassListRow muted title={title} note={note} icon={<BatteryCharging size={17} />} iconShape="square" />
        {retry ? <GlassListRow command title={c('retry')} onPress={() => void power.refresh({ resetDraft: true })} /> : null}
      </GlassList>
    );
    if (!powerSupported || power.load === 'unsupported') return notice(c('unsupportedTitle'), c('unsupportedBody'));
    if (!canManagePower) return notice(c('title'), c('adminOnly'));
    if (!connected || !callApi) return notice(c('title'), c('offline'));
    if (power.load === 'loading') {
      return (
        <GlassList caption={caption} ariaLabel={caption}>
          <GlassListRow title={t('settings.here.power.title')} icon={<BatteryCharging size={17} />} iconShape="square" tone="irrigation" value={<GlassLoader size="sm" label={c('loading')} />} />
        </GlassList>
      );
    }
    if (power.load === 'error' || !power.state) return notice(c('loadError'), undefined, true);
    if (power.state.status !== 'ready') return notice(c('corruptTitle'), c('corruptBody'));
    const bound = power.bound;
    const feedback = power.feedback?.at === 'automation' ? power.feedback : null;
    const note = bound?.enabled && power.level !== null
      ? t('settings.here.power.statusLine', { status: power.statusLabel, level: Math.round(power.level) })
      : power.automationBody;
    const chosen = (entityId: string) => (entityId ? powerEntityName(haStates, entityId) : t('settings.here.power.choose'));
    return (
      <GlassList
        caption={caption}
        ariaLabel={caption}
        footer={
          <span role={feedback ? 'status' : undefined}>
            {feedback?.text ?? [bound ? (bound.enabled ? c('disableNote') : c('enableNote')) : null, t('settings.here.power.note')].filter(Boolean).join(' ')}
          </span>
        }
      >
        <GlassListRow
          title={t('settings.here.power.title')}
          note={note}
          icon={<BatteryCharging size={17} />}
          iconShape="square"
          tone="irrigation"
          value={<GlassSwitch checked={power.automationOn} label={t('settings.here.power.title')} disabled={power.busy} busy={power.pending === 'automation'} onChange={power.setAutomation} />}
        />
        {power.automationOn ? (
          <>
            {/* A choice that cannot be saved says why on its row, also with its sheet closed. */}
            <GlassListRow title={t('settings.here.power.battery')} note={power.errorText('batteryEntityId') ?? undefined} icon={<Sparkles size={17} />} iconShape="square" tone="tool" value={chosen(power.draft.batteryEntityId)} opens onPress={() => open({ kind: 'battery' })} />
            <GlassListRow title={t('settings.here.power.plug')} note={power.errorText('switchEntityId') ?? undefined} icon={<PlugZap size={17} />} iconShape="square" tone="tool" value={chosen(power.draft.switchEntityId)} opens onPress={() => open({ kind: 'plug' })} />
            <GlassListRow
              title={t('settings.here.power.range')}
              note={power.errorText('startThreshold') ?? power.errorText('stopThreshold') ?? undefined}
              icon={<BatteryCharging size={17} />}
              iconShape="square"
              tone="energy"
              value={t('settings.here.power.rangeValue', { start: power.draft.startThreshold || '—', stop: power.draft.stopThreshold || '—' })}
              opens
              onPress={() => open({ kind: 'range' })}
            />
          </>
        ) : null}
        {power.automationOn || power.others.length > 0 || bound ? (
          <GlassListRow title={t('settings.here.panel.more')} icon={<SlidersHorizontal size={17} />} iconShape="square" tone="tool" opens onPress={() => open({ kind: 'powerMore' })} />
        ) : null}
      </GlassList>
    );
  };

  return (
    <div className="flex flex-col gap-[22px]" data-testid="settings-panel">
      <GlassList caption={t('settings.here.panel.group')} ariaLabel={t('settings.here.panel.group')} footer={kioskFooter}>
        <GlassListRow
          title={t('settings.here.panel.openAs')}
          note={t('settings.here.panel.openAsNote')}
          icon={<MonitorSmartphone size={17} />}
          iconShape="square"
          tone="accent"
          value={<GlassSwitch checked={kiosk.enabled} label={t('settings.here.panel.openAs')} onChange={(enabled) => updateKiosk({ enabled })} />}
        />
        {kiosk.enabled ? (
          <>
            <GlassListRow command title={t('settings.here.panel.startNow')} note={k('launchHint')} icon={<Play size={17} />} iconShape="square" tone="accent" onPress={() => startKioskPanel()} />
            <GlassListRow title={k('startPage')} icon={<House size={17} />} iconShape="square" tone="casa" value={startLabel} opens onPress={() => open({ kind: 'start' })} />
            <GlassListRow
              title={k('hideNavigation')}
              note={k('hideNavigationHint')}
              icon={<EyeOff size={17} />}
              iconShape="square"
              tone="app"
              value={<GlassSwitch checked={kiosk.hideNavigation} label={k('hideNavigation')} onChange={(hideNavigation) => updateKiosk({ hideNavigation })} />}
            />
            <GlassListRow title={t('settings.here.panel.more')} icon={<SlidersHorizontal size={17} />} iconShape="square" tone="tool" opens onPress={() => open({ kind: 'panelMore' })} />
          </>
        ) : null}
      </GlassList>

      <GlassList caption={t('settings.here.saver.group')} ariaLabel={t('settings.here.saver.group')} footer={saverStorageFailed ? s('storageUnavailable') : s('deviceNote')}>
        <GlassListRow
          title={t('settings.here.saver.group')}
          note={saver.enabled ? s('onBody', { duration: duration(saver.timeoutMinutes) }) : s('offBody')}
          icon={<MoonStar size={17} />}
          iconShape="square"
          tone="app"
          value={<GlassSwitch checked={saver.enabled} label={t('settings.here.saver.group')} onChange={(enabled) => updateSaver({ enabled })} />}
        />
        {saver.enabled ? (
          <>
            <GlassListRow title={t('settings.here.saver.after')} icon={<Clock3 size={17} />} iconShape="square" tone="tool" value={duration(saver.timeoutMinutes)} opens onPress={() => open({ kind: 'after' })} />
            <GlassListRow
              title={t('settings.here.saver.shows')}
              note={saver.showDate ? t('settings.here.saver.withDate') : undefined}
              icon={<Sparkles size={17} />}
              iconShape="square"
              tone="warning"
              value={modeLabel}
              opens
              onPress={() => open({ kind: 'shows' })}
            />
            <GlassListRow command title={s('preview')} note={s('previewHint')} icon={<Play size={17} />} iconShape="square" tone="app" onPress={() => requestScreensaverPreview(saver)} />
          </>
        ) : null}
      </GlassList>

      {powerGroup()}

      <GlassSheet
        isOpen={sheet !== null}
        onClose={() => setSheet(null)}
        title={sheetTitle}
        note={sheet && ['battery', 'plug', 'range', 'powerMore'].includes(sheet.kind) ? formNote ?? undefined : undefined}
      >
        <div className="flex flex-col gap-[22px]">
          {sheet?.kind === 'start' ? (
            <GlassList ariaLabel={k('startPage')} footer={k('startPageHint')}>
              {routes.map((route) => (
                <GlassListRow
                  key={route.path}
                  role="radio"
                  title={route.label}
                  selected={route.path === startRoute}
                  onPress={() => {
                    updateKiosk({ startRoute: route.path });
                    setSheet(null);
                  }}
                />
              ))}
            </GlassList>
          ) : null}
          {sheet?.kind === 'panelMore' ? (
            <>
              <GlassList ariaLabel={k('displayGroup')}>
                <GlassListRow title={k('keepAwake')} note={k('keepAwakeHint')} value={<GlassSwitch checked={kiosk.keepScreenAwake} label={k('keepAwake')} onChange={(keepScreenAwake) => updateKiosk({ keepScreenAwake })} />} />
                <GlassListRow title={k('fullscreen')} note={k('fullscreenHint')} value={<GlassSwitch checked={kiosk.preferFullscreen} label={k('fullscreen')} onChange={(preferFullscreen) => updateKiosk({ preferFullscreen })} />} />
              </GlassList>
              <GlassList caption={k('statusGroup')} ariaLabel={k('statusGroup')}>
                <GlassListRow title={k('statusFullscreen')} value={k(FULLSCREEN_COPY[fullscreen])} />
                <GlassListRow title={k('statusWakeLock')} value={k(WAKE_LOCK_COPY[wakeLock])} />
              </GlassList>
            </>
          ) : null}
          {sheet?.kind === 'after' ? (
            <GlassList ariaLabel={t('settings.here.saver.after')} footer={s('startAfterHint')}>
              {SCREENSAVER_TIMEOUT_MINUTES.map((minutes) => (
                <GlassListRow
                  key={minutes}
                  role="radio"
                  title={duration(minutes)}
                  selected={saver.timeoutMinutes === minutes}
                  onPress={() => {
                    updateSaver({ timeoutMinutes: minutes });
                    setSheet(null);
                  }}
                />
              ))}
            </GlassList>
          ) : null}
          {sheet?.kind === 'shows' ? (
            <>
              <GlassList ariaLabel={s('mode')}>
                <GlassListRow role="radio" title={s('minimal')} note={s('minimalHint')} selected={saver.mode === 'minimal'} onPress={() => updateSaver({ mode: 'minimal' })} />
                <GlassListRow role="radio" title={s('ambient')} note={s('ambientHint')} selected={saver.mode === 'ambient'} onPress={() => updateSaver({ mode: 'ambient' })} />
              </GlassList>
              <GlassList ariaLabel={s('showDate')}>
                <GlassListRow title={s('showDate')} value={<GlassSwitch checked={saver.showDate} label={s('showDate')} onChange={(showDate) => updateSaver({ showDate })} />} />
              </GlassList>
            </>
          ) : null}
          {sheet?.kind === 'battery' ? entityPicker('batteryEntityId', power.entityOptions.battery) : null}
          {sheet?.kind === 'plug' ? entityPicker('switchEntityId', power.entityOptions.switches) : null}
          {sheet?.kind === 'range' ? (
            <>
              {(['startThreshold', 'stopThreshold'] as const).map((field) => (
                <GlassNumberInput
                  key={field}
                  label={field === 'startThreshold' ? c('startField') : c('stopField')}
                  value={power.draft[field] === '' ? null : Number(power.draft[field])}
                  min={0}
                  max={100}
                  step={1}
                  unit="%"
                  hint={power.errorText(field) ?? (field === 'stopThreshold' ? c('thresholdHint') : undefined)}
                  describeProblem={() => c('errorRange')}
                  onValueChange={(value) => power.setDraft((current) => ({ ...current, [field]: String(value) }))}
                />
              ))}
            </>
          ) : null}
          {powerMore()}
        </div>
      </GlassSheet>
    </div>
  );
}

export default SettingsPanelPage;

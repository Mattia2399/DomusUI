import { useState, type ReactNode } from 'react';
import { Clock, Cpu, DownloadCloud, ExternalLink, HardDrive, House, MemoryStick, Network, Power, RefreshCw, RotateCcw, Server, Thermometer, Wifi } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { useSensitiveActionGate } from '../../security/SensitiveActionGate';
import type { DomusUpdateView } from '../../services/domusUpdate';
import { startDomusUpdate } from '../../services/domusUpdateFlow';
import { preloadDomusUpdateProgress } from '../updates/DomusUpdateNotice';
import { GlassButton } from '../ui/GlassButton';
import { GlassList } from '../ui/GlassList';
import { GlassListRow } from '../ui/GlassListRow';
import { GlassLoader } from '../ui/GlassLoader';
import { GlassSheet } from '../ui/GlassSheet';
import { GlassSwitch } from '../ui/GlassSwitch';

/*
 * Impostazioni › Aggiornamenti e diagnostica (impostazioni.html, "system"): Domus first, then the other
 * updates Home Assistant knows (`update.*`), the health from the sensors that exist, and the restart.
 * Every command shows it is running, how it went, and what failed; installing needs system.manage,
 * restarting ha.restart with the confirmation of the sensitive actions, and the host commands also
 * need the Supervisor.
 */

export type SystemUpdateItem = Readonly<{
  entityId: string;
  title: string;
  installed: string;
  latest: string;
  available: boolean;
  inProgress: boolean;
  percentage: number | null;
  releaseSummary: string | null;
  releaseUrl: string | null;
  supportsBackup: boolean;
  skipped: boolean;
  skippedVersion: string | null;
}>;

export type SystemHealth = Readonly<{
  processor?: { value: string; note?: string; /** The CPU trend, when there are enough points (loaded apart). */ trend?: ReactNode };
  memory?: { value: string; note?: string };
  disk?: { value: string; note?: string };
  temperature?: string;
  ip?: string;
  uptime?: { value: string; note?: string };
  latency?: string;
}>;

type Power = 'restartHa' | 'restartHost' | 'shutdown';

export type SettingsSystemPageProps = {
  connected: boolean;
  updates: readonly SystemUpdateItem[];
  domus: DomusUpdateView;
  health: SystemHealth;
  canInstall: boolean;
  canRestart: boolean;
  /** The Supervisor runs: the host commands exist (get_config components, or its update entity). */
  supervisor: boolean;
  onInstall: (entityId: string, backup: boolean) => Promise<boolean>;
  onSkip: (entityId: string) => Promise<boolean>;
  onClearSkipped: (entityId: string) => Promise<boolean>;
  onRefreshSensors?: () => Promise<boolean>;
  onPower: (action: Power) => Promise<boolean>;
  /** Reloads the page on screen (a newer Domus runs). */
  onReload: () => void;
  /**
   * The update of Domus runs by itself (docs/design/sezioni/aggiornamento.html): download, restart of
   * Home Assistant, the new app. Without it, or without the right to restart, Domus only downloads.
   */
  selfUpdate?: boolean;
};

type Sheet = { kind: 'update'; id: string; step: 'main' | 'confirm' } | { kind: 'skipped' } | { kind: 'upToDate' };
type Notice = { tone: 'ok' | 'error'; text: string } | null;

export function SettingsSystemPage({
  connected,
  updates,
  domus,
  health,
  canInstall,
  canRestart,
  supervisor,
  onInstall,
  onSkip,
  onClearSkipped,
  onRefreshSensors,
  onPower,
  onReload,
  selfUpdate = false,
}: SettingsSystemPageProps) {
  const { t } = useI18n();
  const gate = useSensitiveActionGate();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [sheetNotice, setSheetNotice] = useState<Notice>(null);
  const [backupFirst, setBackupFirst] = useState<Record<string, boolean>>({});

  const domusItem = domus.entityId ? updates.find((item) => item.entityId === domus.entityId) ?? null : null;
  const others = updates.filter((item) => item.entityId !== domus.entityId);
  const available = others.filter((item) => item.available);
  const skipped = updates.filter((item) => item.skipped);
  const upToDate = others.filter((item) => !item.available && !item.skipped);
  const sheetItem = sheet?.kind === 'update' ? updates.find((item) => item.entityId === sheet.id) ?? null : null;

  /** One command: the ring while it runs, then how it went. */
  const run = async (key: string, command: () => Promise<boolean>, done: string, failed: string, inSheet = false) => {
    setBusy(key);
    (inSheet ? setSheetNotice : setNotice)(null);
    let ok = false;
    try {
      ok = await command();
    } catch {
      ok = false;
    }
    (inSheet ? setSheetNotice : setNotice)({ tone: ok ? 'ok' : 'error', text: ok ? done : failed });
    setBusy(null);
    return ok;
  };

  // One confirmation for everything, the restart included: it is asked like any restart.
  const installAndRestart = async (item: SystemUpdateItem) => {
    if (busy || !item.latest) return;
    const allowed = await gate.authorize({
      action: 'restart_home_assistant',
      capability: 'restart_home_assistant',
      title: t('settings.ha.sys.installTitle', { title: 'Domus', version: item.latest }),
      description: t('settings.ha.sys.flow.confirmNote'),
    });
    if (!allowed) return;
    setBusy(`install:${item.entityId}`);
    try {
      await preloadDomusUpdateProgress();
    } catch {
      setBusy(null);
      setSheetNotice({ tone: 'error', text: t('settings.updates.installFailed') });
      return;
    }
    setBusy(null);
    setSheet(null);
    startDomusUpdate(item.latest, domus.installed ?? domus.current);
  };

  const install = async (item: SystemUpdateItem) => {
    const ok = await run(`install:${item.entityId}`, () => onInstall(item.entityId, Boolean(item.supportsBackup && backupFirst[item.entityId])),
      t('settings.ha.sys.installStarted'), t('settings.updates.installFailed'), true);
    if (ok) setSheet({ kind: 'update', id: item.entityId, step: 'main' });
  };

  const power = async (action: Power) => {
    const copy = {
      restartHa: { title: t('settings.system.confirm.restartHaTitle'), body: t('settings.system.confirm.restartHaBody'), done: t('settings.ha.sys.restartDone'), failed: t('settings.system.restartNotStarted') },
      restartHost: { title: t('settings.system.confirm.restartHostTitle'), body: t('settings.system.confirm.restartHostBody'), done: t('settings.system.hostRestartStarted'), failed: t('settings.system.hostRestartNotStarted') },
      shutdown: { title: t('settings.system.confirm.shutdownTitle'), body: t('settings.system.confirm.shutdownBody'), done: t('settings.system.shutdownStarted'), failed: t('settings.system.shutdownNotStarted') },
    }[action];
    if (!canRestart || busy) return;
    const allowed = await gate.authorize({ action: 'restart_home_assistant', capability: 'restart_home_assistant', title: copy.title, description: copy.body });
    if (!allowed) return;
    await run(`power:${action}`, () => onPower(action), copy.done, copy.failed, sheet !== null);
  };

  const noticeLine = (value: Notice) => (value ? (
    <p role={value.tone === 'error' ? 'alert' : 'status'} className={`glass-list-footer ${value.tone === 'error' ? '!text-[color:var(--ui-danger)]' : ''}`}>{value.text}</p>
  ) : null);
  const progressOf = (item: SystemUpdateItem) => (item.percentage !== null
    ? t('settings.updates.progressPercent', { value: Math.round(item.percentage) })
    : t('settings.updates.progress'));
  const openUpdate = (item: SystemUpdateItem, step: 'main' | 'confirm' = 'main') => {
    setSheetNotice(null);
    setSheet({ kind: 'update', id: item.entityId, step });
  };
  const restartRow = canRestart ? (
    <GlassListRow
      command
      title={t('settings.system.restartHa')}
      icon={<RotateCcw size={17} />}
      iconShape="square"
      tone="warning"
      value={busy === 'power:restartHa' ? <GlassLoader size="sm" /> : undefined}
      disabled={!connected || busy !== null}
      onPress={() => void power('restartHa')}
    />
  ) : null;

  // ---- Domus ----------------------------------------------------------------------------------------------
  const domusTitle = t('settings.ha.sys.domusVersion', { version: (domus.available ? domus.latest : domus.current) ?? '—' });
  const domusGroup = (
    <GlassList caption={t('settings.ha.sys.domus')} ariaLabel={t('settings.ha.sys.domus')} footer={domus.viaHacs ? undefined : t('settings.ha.sys.noHacs')}>
      {domusItem ? (
        <GlassListRow
          title={domusTitle}
          note={domusItem.inProgress ? progressOf(domusItem) : domus.available ? domusItem.releaseSummary ?? t('settings.ha.sys.fromTo', { from: domus.installed ?? '—', to: domus.latest ?? '—' }) : undefined}
          icon={<House size={17} />}
          iconShape="square"
          tone="accent"
          value={domusItem.inProgress ? <GlassLoader size="sm" /> : !domus.available ? t('settings.ha.sys.upToDate', { version: domus.current ?? '—' }) : !canInstall ? undefined : undefined}
          action={domus.available && canInstall && !domusItem.inProgress ? { label: t('settings.ha.sys.install'), onPress: () => openUpdate(domusItem, 'confirm') } : undefined}
          onPress={domus.available && canInstall && !domusItem.inProgress ? undefined : () => openUpdate(domusItem)}
          opens={!(domus.available && canInstall && !domusItem.inProgress)}
        />
      ) : (
        <GlassListRow title={domusTitle} icon={<House size={17} />} iconShape="square" tone="accent" />
      )}
      {domus.needsRestart ? (
        <GlassListRow
          title={t('settings.ha.sys.needsRestart')}
          note={t('settings.ha.sys.needsRestartNote', { version: domus.installed ?? '—' })}
          icon={<RotateCcw size={17} />}
          iconShape="square"
          tone="warning"
          value={busy === 'power:restartHa' ? <GlassLoader size="sm" /> : undefined}
          action={canRestart && busy === null ? { label: t('settings.system.confirm.restart'), onPress: () => void power('restartHa') } : undefined}
        />
      ) : null}
      {domus.needsReload ? (
        <GlassListRow
          title={t('settings.ha.sys.reloadReady')}
          note={t('settings.ha.sys.reloadNote', { old: domus.frontend ?? '—', new: domus.installed ?? domus.current ?? '—' })}
          icon={<RefreshCw size={17} />}
          iconShape="square"
          tone="accent"
          action={{ label: t('settings.ha.sys.reload'), onPress: onReload }}
        />
      ) : null}
    </GlassList>
  );

  // ---- the other updates --------------------------------------------------------------------------------------
  const updateRow = (item: SystemUpdateItem) => (
    <GlassListRow
      key={item.entityId}
      title={item.title}
      note={item.inProgress ? progressOf(item) : [t('settings.ha.sys.fromTo', { from: item.installed || '—', to: item.latest }), item.releaseSummary].filter(Boolean).join(' · ')}
      icon={<DownloadCloud size={17} />}
      iconShape="square"
      tone="accent"
      value={item.inProgress ? <GlassLoader size="sm" /> : undefined}
      opens
      onPress={() => openUpdate(item)}
    />
  );
  const installAll = async () => {
    await run('install:all', async () => {
      for (const item of available) {
        if (!(await onInstall(item.entityId, false))) return false;
      }
      return true;
    }, t('settings.system.updatesStarted'), t('settings.updates.installFailed'));
  };

  // ---- health ----------------------------------------------------------------------------------------------------
  const healthRows: ReactNode[] = [
    health.processor ? <GlassListRow key="cpu" title={t('settings.system.processor')} note={health.processor.note} icon={<Cpu size={17} />} iconShape="square" tone="casa" value={health.processor.value} /> : null,
    health.processor?.trend ? <div key="cpu-trend" className="h-10 min-w-0 px-4 pb-3">{health.processor.trend}</div> : null,
    health.memory ? <GlassListRow key="memory" title={t('settings.system.memory')} note={health.memory.note} icon={<MemoryStick size={17} />} iconShape="square" tone="accent" value={health.memory.value} /> : null,
    health.disk ? <GlassListRow key="disk" title={t('settings.system.storage')} note={health.disk.note} icon={<HardDrive size={17} />} iconShape="square" value={health.disk.value} /> : null,
    health.temperature ? <GlassListRow key="temp" title={t('settings.system.temperature')} icon={<Thermometer size={17} />} iconShape="square" tone="warning" value={health.temperature} /> : null,
    health.ip ? <GlassListRow key="ip" title={t('settings.system.localIp')} icon={<Wifi size={17} />} iconShape="square" value={health.ip} /> : null,
    health.uptime ? <GlassListRow key="uptime" title={t('settings.system.uptime')} note={health.uptime.note} icon={<Clock size={17} />} iconShape="square" value={health.uptime.value} /> : null,
    health.latency ? <GlassListRow key="latency" title={t('settings.system.latency')} icon={<Network size={17} />} iconShape="square" value={health.latency} /> : null,
  ].filter(Boolean);

  // ---- the sheet of an update -----------------------------------------------------------------------------------
  const updateSheet = (item: SystemUpdateItem, step: 'main' | 'confirm') => {
    const isDomus = item.entityId === domus.entityId;
    const installing = busy === `install:${item.entityId}`;
    const selfRunning = isDomus && selfUpdate && canRestart;
    if (step === 'confirm') {
      return (
        <>
          <GlassList
            caption={t('settings.ha.sys.installTitle', { title: isDomus ? 'Domus' : item.title, version: item.latest })}
            ariaLabel={t('settings.ha.sys.install')}
            footer={selfRunning ? t('settings.ha.sys.flow.confirmNote') : isDomus ? t('settings.ha.sys.installNoteDomus', { version: item.latest }) : t('settings.ha.sys.installNote')}
          >
            <GlassListRow
              title={isDomus ? t('settings.ha.sys.domusVersion', { version: item.latest }) : item.title}
              note={t('settings.ha.sys.fromTo', { from: item.installed || '—', to: item.latest })}
              icon={isDomus ? <House size={17} /> : <DownloadCloud size={17} />}
              iconShape="square"
              tone="accent"
            />
            {item.supportsBackup && !isDomus ? (
              <GlassListRow
                title={t('settings.updates.backupFirst')}
                note={t('settings.updates.backupFirstHint')}
                value={<GlassSwitch checked={Boolean(backupFirst[item.entityId])} label={t('settings.updates.backupFirst')} onChange={(on) => setBackupFirst((current) => ({ ...current, [item.entityId]: on }))} />}
              />
            ) : null}
          </GlassList>
          {noticeLine(sheetNotice)}
          <div className="flex gap-2">
            <GlassButton variant="pill" size="compact" className="is-quiet flex-1" disabled={installing} onClick={() => setSheet({ kind: 'update', id: item.entityId, step: 'main' })}>
              {t('settings.ha.sys.cancel')}
            </GlassButton>
            <GlassButton variant="pill" size="compact" className="flex-1" pending={installing} disabled={installing || !connected} onClick={() => void (selfRunning ? installAndRestart(item) : install(item))}>
              {installing ? <GlassLoader size="sm" /> : null}
              {selfRunning ? t('settings.ha.sys.flow.installRestart') : t('settings.ha.sys.install')}
            </GlassButton>
          </div>
        </>
      );
    }
    return (
      <>
        <GlassList ariaLabel={item.title}>
          <GlassListRow
            title={item.available ? t('settings.ha.sys.fromTo', { from: item.installed || '—', to: item.latest }) : t('settings.ha.sys.upToDate', { version: item.installed || item.latest })}
            note={item.inProgress ? progressOf(item) : item.releaseSummary ?? undefined}
            icon={<DownloadCloud size={17} />}
            iconShape="square"
            tone="accent"
            value={item.inProgress ? <GlassLoader size="sm" /> : undefined}
          />
          {item.releaseUrl ? (
            <GlassListRow command title={t('settings.updates.releaseNotes')} icon={<ExternalLink size={16} />} iconShape="square" onPress={() => window.open(item.releaseUrl ?? '', '_blank', 'noopener,noreferrer')} />
          ) : null}
          {item.available && !item.inProgress && canInstall ? (
            <GlassListRow command title={t('settings.ha.sys.install')} disabled={!connected || busy !== null} onPress={() => setSheet({ kind: 'update', id: item.entityId, step: 'confirm' })} />
          ) : null}
          {item.available && !item.inProgress && canInstall ? (
            <GlassListRow
              command
              title={t('settings.updates.skipVersion')}
              value={busy === `skip:${item.entityId}` ? <GlassLoader size="sm" /> : undefined}
              disabled={busy !== null}
              onPress={() => void run(`skip:${item.entityId}`, () => onSkip(item.entityId), t('settings.updates.skippedVersion', { version: item.latest }), t('settings.updates.skipFailed'), true)}
            />
          ) : null}
        </GlassList>
        {item.available && !canInstall ? <p className="glass-list-footer">{t('settings.ha.sys.onlyAdmin')}</p> : null}
        {isDomus && domus.needsRestart ? (
          <GlassList caption={t('settings.ha.sys.needsRestart')} ariaLabel={t('settings.ha.sys.needsRestart')} footer={t('settings.ha.sys.needsRestartNote', { version: domus.installed ?? '—' })}>
            {restartRow}
          </GlassList>
        ) : null}
        {noticeLine(sheetNotice)}
      </>
    );
  };

  const sheetTitle = sheet?.kind === 'skipped' ? t('settings.updates.group.skipped')
    : sheet?.kind === 'upToDate' ? t('settings.ha.sys.upToDateTitle')
      : sheetItem ? (sheetItem.entityId === domus.entityId ? 'Domus' : sheetItem.title) : '';

  return (
    <div className="flex flex-col gap-[22px]" data-testid="settings-system">
      {domusGroup}

      <GlassList caption={t('settings.ha.sys.otherUpdates')} ariaLabel={t('settings.ha.sys.otherUpdates')}>
        {others.length === 0 ? <GlassListRow title={t('settings.ha.sys.noUpdates')} muted /> : null}
        {available.map(updateRow)}
        {available.length >= 2 && canInstall ? (
          <GlassListRow
            command
            title={t('settings.system.updateAll', { count: available.length })}
            value={busy === 'install:all' ? <GlassLoader size="sm" /> : undefined}
            disabled={!connected || busy !== null}
            onPress={() => void installAll()}
          />
        ) : null}
        {skipped.length ? (
          <GlassListRow
            title={skipped.length === 1 ? t('settings.system.skippedOne') : t('settings.system.skippedMany', { count: skipped.length })}
            icon={<DownloadCloud size={17} />}
            iconShape="square"
            opens
            onPress={() => setSheet({ kind: 'skipped' })}
          />
        ) : null}
        {upToDate.length ? (
          <GlassListRow
            title={upToDate.length === 1 ? t('settings.system.upToDateCountOne') : t('settings.system.upToDateCountMany', { count: upToDate.length })}
            icon={<DownloadCloud size={17} />}
            iconShape="square"
            opens
            onPress={() => setSheet({ kind: 'upToDate' })}
          />
        ) : null}
      </GlassList>

      {healthRows.length ? (
        <GlassList
          caption={t('settings.system.group.health')}
          ariaLabel={t('settings.system.group.health')}
          captionAction={onRefreshSensors && connected ? {
            label: busy === 'sensors' ? '…' : t('settings.system.refreshSensors'),
            disabled: busy !== null,
            onPress: () => void run('sensors', onRefreshSensors, t('settings.system.sensorsUpdated'), t('settings.system.sensorUpdateFailed')),
          } : undefined}
        >
          {healthRows}
        </GlassList>
      ) : (
        <GlassList caption={t('settings.system.group.health')} ariaLabel={t('settings.system.group.health')}>
          <GlassListRow title={t('settings.system.telemetryUnavailable')} note={t('settings.system.telemetryHint')} icon={<Cpu size={17} />} iconShape="square" muted />
        </GlassList>
      )}

      {canRestart ? (
        <GlassList caption={t('settings.ha.sys.power')} ariaLabel={t('settings.ha.sys.power')}>
          {restartRow}
          {supervisor ? (
            <>
              <GlassListRow
                command
                className="is-danger"
                title={t('settings.system.restartHost')}
                icon={<Server size={17} />}
                iconShape="square"
                tone="danger"
                value={busy === 'power:restartHost' ? <GlassLoader size="sm" /> : undefined}
                disabled={!connected || busy !== null}
                onPress={() => void power('restartHost')}
              />
              <GlassListRow
                command
                className="is-danger"
                title={t('settings.system.shutdown')}
                icon={<Power size={17} />}
                iconShape="square"
                tone="danger"
                value={busy === 'power:shutdown' ? <GlassLoader size="sm" /> : undefined}
                disabled={!connected || busy !== null}
                onPress={() => void power('shutdown')}
              />
            </>
          ) : null}
        </GlassList>
      ) : null}

      {sheet === null ? noticeLine(notice) : null}

      <GlassSheet isOpen={sheet !== null && (sheet.kind !== 'update' || sheetItem !== null)} onClose={() => (busy ? undefined : setSheet(null))} title={sheetTitle}>
        <div className="flex flex-col gap-[22px]">
          {sheet?.kind === 'update' && sheetItem ? updateSheet(sheetItem, sheet.step) : null}
          {sheet?.kind === 'skipped' ? (
            <>
              <GlassList ariaLabel={t('settings.updates.group.skipped')}>
                {skipped.map((item) => (
                  <GlassListRow
                    key={item.entityId}
                    title={item.title}
                    note={t('settings.updates.skippedVersion', { version: item.skippedVersion ?? item.latest })}
                    value={busy === `restore:${item.entityId}` ? <GlassLoader size="sm" /> : undefined}
                    action={canInstall && busy === null ? {
                      label: t('settings.updates.restore'),
                      onPress: () => void run(`restore:${item.entityId}`, () => onClearSkipped(item.entityId), t('settings.updates.available'), t('settings.system.actionFailed'), true),
                    } : undefined}
                  />
                ))}
              </GlassList>
              {noticeLine(sheetNotice)}
            </>
          ) : null}
          {sheet?.kind === 'upToDate' ? (
            <GlassList ariaLabel={t('settings.ha.sys.upToDateTitle')}>
              {upToDate.map((item) => (
                <GlassListRow key={item.entityId} title={item.title} icon={<DownloadCloud size={17} />} iconShape="square" value={item.installed || item.latest} />
              ))}
            </GlassList>
          ) : null}
        </div>
      </GlassSheet>
    </div>
  );
}

export default SettingsSystemPage;

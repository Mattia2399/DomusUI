import React, { useEffect, useState } from 'react';
import clsx from 'clsx';
import { AlertTriangle, CalendarClock, ChevronRight, Clock, Flame, Gauge, Power, Settings as SettingsIcon, Snowflake, ThermometerSun, WifiOff, Check } from 'lucide-react';
import { PageFrame } from '../../components/ui/PageFrame';
import { PageHeader, PageHeaderButton } from '../../components/ui/PageHeader';
import { SubPage } from '../../components/ui/SubPage';
import { GlassList } from '../../components/ui/GlassList';
import { GlassListRow, GlassChoiceRows } from '../../components/ui/GlassListRow';
import { GlassSheet } from '../../components/ui/GlassSheet';
import { GlassButton } from '../../components/ui/GlassButton';
import { GlassInvite } from '../../components/ui/GlassInvite';
import { GlassSkeleton } from '../../components/ui/GlassSkeleton';
import DeferredGlassLoader from '../../components/ui/DeferredGlassLoader';
import { useI18n } from '../../i18n/I18nProvider';
import type { MockEntityStateMap } from '../../types/ha';
import type { HaDeviceRegistryEntry, HaEntityRegistryEntry } from '../../services/haRegistryPresentation';
import type { HaArea } from '../../hooks/useHaLiveConnection';
import { emptyClimateConfig, type ClimateCallApi } from '../../services/climateConfigClient';
import { setHouseIntent } from '../../services/climateStateClient';
import type { ClimateControlMode, ClimateHouseConfig, ClimateOperatingMode } from './climateModel';
import { useClimatePageCopy } from './climatePageCopy';
import { attentionItems, heroView, zoneView, type ZoneView } from './climatePageModel';
import { useClimateRuntime } from './useClimateRuntime';
import { ClimateZoneSheet } from './ClimateZoneSheet';
import { ClimateDayBar, ClimateHours, ClimateLegend } from './ClimateDayBar';
import './climatePage.css';
import { FunctionRestoreRow, useCanResetFunctions, useFunctionBackup } from '../../components/functionReset/FunctionResetSection';

const ClimateProgramsPage = React.lazy(() => import('./ClimateProgramsPage'));
const ClimateSettingsPage = React.lazy(() => import('./ClimateSettingsPage'));
const ClimateSetupWizard = React.lazy(() => import('./setup/ClimateSetupWizard'));

/** The clock of the page: the bar of today and "Ora Comfort" move with it. */
const CLOCK_MS = 30_000;

export type ClimatePageProps = {
  callApi?: ClimateCallApi;
  connected: boolean;
  states: MockEntityStateMap;
  registry: readonly HaEntityRegistryEntry[];
  /** For the guided setup: the rooms of Home Assistant and the room of each device. */
  devices?: readonly HaDeviceRegistryEntry[];
  areas?: readonly HaArea[];
  canManage: boolean;
  canControl: boolean;
  onNavigate: (path: string) => void;
};

type SubPageId = 'programs' | 'settings' | 'settingsPrograms' | null;

/**
 * Clima (docs/design/app/clima.html, approved 2026-12-02): the mode of the house, what needs a look,
 * the rooms and the program of today. A room opens its sheet; "Tutti" the Programs; the gear the
 * settings. Only what the engine does today: "Tutta la casa", "Via" and the activity come with it.
 */
const NO_DEVICES: readonly HaDeviceRegistryEntry[] = [];
const NO_AREAS: readonly HaArea[] = [];

export function ClimatePage({ callApi, connected, states, registry, devices = NO_DEVICES, areas = NO_AREAS, canManage, canControl, onNavigate }: ClimatePageProps) {
  const c = useClimatePageCopy();
  const { locale } = useI18n();
  const runtime = useClimateRuntime({ callApi, connected, states });
  const [now, setNow] = useState(() => new Date());
  const [subPage, setSubPage] = useState<SubPageId>(null);
  const [zoneOpen, setZoneOpen] = useState<string | null>(null);
  const [modeOpen, setModeOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [setupOpen, setSetupOpen] = useState(false);
  const [startAfterSetup, setStartAfterSetup] = useState(false);
  const setupShown = React.useRef(false);
  const canResetFunctions = useCanResetFunctions();
  // The 30-day copy after «Ricomincia da zero»: «Ripristina» where the Climate waits to be configured.
  const climateBackup = useFunctionBackup('climate', runtime.callApi, canManage && canResetFunctions && runtime.config?.state !== undefined);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), CLOCK_MS);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(''), 4000);
    return () => window.clearTimeout(timer);
  }, [message]);

  const config: ClimateHouseConfig | null = runtime.config?.state === 'ready' ? runtime.config.config : null;
  // "Configura" from Casa: a Climate without rooms opens the guided setup once (clima-configurazione.html).
  const needsSetup = canManage && Boolean(runtime.config) && (runtime.config?.state === 'absent' || (runtime.config?.state === 'ready' && !runtime.config.config?.zones.length));
  useEffect(() => {
    if (!needsSetup || setupShown.current) return;
    setupShown.current = true;
    setSetupOpen(true);
  }, [needsSetup]);
  const preview = runtime.state?.preview ?? null;
  const hero = heroView(preview, c, now);
  const attention = config ? attentionItems(config, runtime.state, c) : [];
  const zones = config ? config.zones.map((zone) => zoneView(config, runtime.state, zone.id, c, locale)).filter((view): view is ZoneView => view !== null) : [];

  const stateLine = !config
    ? null
    : hero.tone === 'off'
      ? { kind: 'off', text: c('state.off') }
      : attention.length === 1
        ? { kind: 'warn', text: c('state.one') }
        : attention.length > 1
          ? { kind: 'warn', text: c('state.many', { count: attention.length }) }
          : { kind: 'ok', text: c('state.ok') };

  const changeHouse = async (operating: ClimateOperatingMode, control: ClimateControlMode) => {
    if (!(await runtime.write((revision) => setHouseIntent(runtime.callApi, operating, control, revision)))) setMessage(c('error.conflict'));
  };

  // After the guided setup the house starts heating on its programs, even if an earlier intent left it off.
  useEffect(() => {
    const house = runtime.state?.preview?.house;
    if (!startAfterSetup || runtime.busy || !house) return;
    setStartAfterSetup(false);
    if (house.operatingMode !== 'heating' || house.controlMode !== 'auto') void changeHouse('heating', 'auto');
  });

  const closeSubPage = () => setSubPage(null);
  const settingsConfig: ClimateHouseConfig | null = runtime.config && (runtime.config.state === 'ready' || runtime.config.state === 'absent') ? (runtime.config.config ?? emptyClimateConfig()) : null;
  const subPageNode =
    (subPage === 'programs' || subPage === 'settingsPrograms') && config ? (
      <React.Suspense key="climate-programs" fallback={null}>
        <ClimateProgramsPage config={config} canManage={canManage} busy={runtime.busy} c={c} locale={locale} now={now} onSave={runtime.save} onClose={() => setSubPage(subPage === 'settingsPrograms' ? 'settings' : null)} />
      </React.Suspense>
    ) : subPage === 'settings' && canManage && settingsConfig ? (
      <React.Suspense key="climate-settings" fallback={<DeferredGlassLoader fn="climate" />}>
        <ClimateSettingsPage
          config={settingsConfig}
          callApi={runtime.callApi}
          states={states}
          registry={registry}
          busy={runtime.busy}
          onSave={runtime.save}
          onOpenPrograms={config && config.zones.length ? () => setSubPage('settingsPrograms') : undefined}
          onClose={closeSubPage}
          onReset={() => {
            // After «Ricomincia da zero» the guided setup opens only from «Configura ora».
            setupShown.current = true;
            setSubPage(null);
            runtime.reload();
          }}
          onRestored={runtime.reload}
          onConfigure={() => setSetupOpen(true)}
        />
      </React.Suspense>
    ) : null;

  const header = (
    <PageHeader
      title={c('title')}
      detail={
        stateLine ? (
          <span className="climate-state" data-state={stateLine.kind}>
            {stateLine.text}
          </span>
        ) : undefined
      }
      onBack={() => onNavigate('/casa')}
      backLabel={c('back')}
      tools={canManage ? <PageHeaderButton label={c('settings.open')} icon={<SettingsIcon size={20} strokeWidth={2.4} />} onClick={() => setSubPage('settings')} /> : undefined}
    />
  );

  let body: React.ReactNode;
  if (runtime.loading && !runtime.config) {
    body = <GlassSkeleton shape="tiles" count={4} label={c('title')} />;
  } else if (runtime.failed || !runtime.config || (runtime.config.state !== 'ready' && runtime.config.state !== 'absent')) {
    body = (
      <GlassInvite
        title={c('error.load')}
        text={c('save.failed')}
        icon={<WifiOff size={24} strokeWidth={2.2} />}
        trailing={
          <GlassButton variant="pill" onClick={runtime.reload}>
            {c('error.retry')}
          </GlassButton>
        }
      />
    );
  } else if (!config || !config.zones.length) {
    body = (
      <>
      <GlassInvite
        title={c('empty.title')}
        text={c(canManage ? 'empty.text' : 'empty.textUse')}
        icon={<ThermometerSun size={24} strokeWidth={2.2} />}
        trailing={
          canManage ? (
            <GlassButton variant="pill" onClick={() => setSetupOpen(true)}>
              {c('empty.action')}
            </GlassButton>
          ) : undefined
        }
      />
      {canManage ? <FunctionRestoreRow fn="climate" callApi={runtime.callApi} backup={climateBackup.backup} onRestored={() => { void climateBackup.reload(); runtime.reload(); }} /> : null}
      </>
    );
  } else {
    body = (
      <>
        <section className="climate-hero page-glass" aria-label={c(hero.titleKey)} data-testid="climate-hero">
          <div className="climate-hero-top">
            <span className="climate-hero-icon" aria-hidden="true">
              {hero.tone === 'heat' ? <Flame size={22} strokeWidth={2.2} /> : hero.tone === 'cool' ? <Snowflake size={22} strokeWidth={2.2} /> : <Power size={22} strokeWidth={2.2} />}
            </span>
            <div className="climate-hero-text">
              <h2 className="climate-hero-title">{c(hero.titleKey)}</h2>
              <p className="climate-hero-line">{hero.line}</p>
            </div>
          </div>
          {canControl ? (
            <div className="climate-hero-actions">
              <GlassButton variant="pill" className="is-quiet" disabled={runtime.busy || !preview} onClick={() => setModeOpen(true)}>
                {c('hero.change')}
              </GlassButton>
            </div>
          ) : null}
        </section>

        {message ? (
          <p className="climate-note" role="status" data-testid="climate-message">
            {message}
          </p>
        ) : null}

        {attention.length ? (
          <GlassList title={c('attention.title')} detail={String(attention.length)}>
            {attention.map((item) => (
              <GlassListRow
                key={`${item.zoneId}-${item.kind}`}
                title={item.title}
                note={item.detail}
                icon={item.kind === 'device' ? <WifiOff size={17} strokeWidth={2.2} /> : <AlertTriangle size={17} strokeWidth={2.2} />}
                iconShape="square"
                tone={item.kind === 'device' ? 'danger' : 'warning'}
                opens
                onPress={() => setZoneOpen(item.zoneId)}
              />
            ))}
          </GlassList>
        ) : null}

        <section className="page-section" aria-labelledby="climate-rooms-title">
          <div className="glass-list-head">
            <h2 id="climate-rooms-title" className="glass-list-title">
              {c('rooms.title')}
            </h2>
            <span className="glass-list-detail">{zones.length}</span>
          </div>
          <div className="page-tiles">
            {zones.map((view) => (
              <ZoneTile key={view.id} view={view} c={c} onOpen={() => setZoneOpen(view.id)} />
            ))}
          </div>
        </section>

        <section className="page-section" aria-labelledby="climate-today-title">
          <div className="glass-list-head">
            <h2 id="climate-today-title" className="glass-list-title">
              {c('today.title')}
            </h2>
            <button type="button" className="glass-list-more" onClick={() => setSubPage('programs')}>
              {c('today.all')}
              <ChevronRight size={17} strokeWidth={2.4} aria-hidden="true" />
            </button>
          </div>
          <div className="climate-day-card page-glass">
            <ClimateDayBar config={config} day={now.getDay()} now={now} label={c('today.title')} />
            <ClimateHours />
            <ClimateLegend config={config} c={c} />
            {!config.schedules.length ? <p className="climate-note">{c('today.empty')}</p> : null}
            {hero.tone !== 'off' && preview?.house.controlMode === 'manual' ? <p className="climate-note">{c('today.paused')}</p> : null}
          </div>
        </section>
      </>
    );
  }

  return (
    <PageFrame fn="climate" className={clsx('climate-page', hero.tone === 'cool' && 'is-cool', hero.tone === 'off' && 'is-off')} subPage={subPageNode}>
      <div className="page-wrap" data-testid="climate-page">
        {header}
        {body}
      </div>

      {config ? (
        <ClimateZoneSheet
          zoneId={zoneOpen}
          config={config}
          runtime={runtime}
          states={states}
          canControl={canControl}
          c={c}
          locale={locale}
          now={now}
          onClose={() => setZoneOpen(null)}
          onMessage={setMessage}
        />
      ) : null}

      <GlassSheet isOpen={modeOpen} onClose={() => setModeOpen(false)} title={c('mode.title')} note={preview?.house.controlMode === 'manual' ? c('mode.manualWarn') : undefined}>
        <div className="climate-sheet" data-tone={hero.tone}>
          <p className="climate-sheet-label">{c('mode.house')}</p>
          <GlassChoiceRows<ClimateOperatingMode>
            ariaLabel={c('mode.house')}
            value={preview?.house.operatingMode ?? 'off'}
            disabled={runtime.busy}
            onChange={(value) => void changeHouse(value, preview?.house.controlMode ?? 'auto')}
            options={[
              { value: 'heating', label: c('mode.heating'), note: c('mode.heatingNote'), icon: <Flame size={18} strokeWidth={2.2} /> },
              { value: 'cooling', label: c('mode.cooling'), note: c('mode.coolingNote'), icon: <Snowflake size={18} strokeWidth={2.2} /> },
              { value: 'off', label: c('mode.off'), note: c('mode.offNote'), icon: <Power size={18} strokeWidth={2.2} /> },
            ]}
          />
          {preview && preview.house.operatingMode !== 'off' ? (
            <>
              <p className="climate-sheet-label">{c('mode.temperature')}</p>
              <GlassChoiceRows<ClimateControlMode>
                ariaLabel={c('mode.temperature')}
                value={preview.house.controlMode}
                disabled={runtime.busy}
                onChange={(value) => void changeHouse(preview.house.operatingMode, value)}
                options={[
                  { value: 'auto', label: c('ctl.auto'), note: c(preview.house.operatingMode === 'cooling' ? 'mode.autoNoteCool' : 'mode.autoNoteHeat'), icon: <CalendarClock size={18} strokeWidth={2.2} /> },
                  { value: 'manual', label: c('ctl.manual'), note: c('mode.manualNote'), icon: <Gauge size={18} strokeWidth={2.2} /> },
                ]}
              />
            </>
          ) : null}
        </div>
      </GlassSheet>
      {setupOpen && runtime.config ? (
        <React.Suspense fallback={null}>
          <ClimateSetupWizard
            house={{ areas, states, registry, devices }}
            busy={runtime.busy}
            onSave={runtime.save}
            onClose={(started) => {
              setSetupOpen(false);
              if (started) {
                setMessage(c('setup.started'));
                setStartAfterSetup(true);
              }
            }}
          />
        </React.Suspense>
      ) : null}
    </PageFrame>
  );
}

function ZoneTile({ view, c, onOpen }: { view: ZoneView; c: ReturnType<typeof useClimatePageCopy>; onOpen: () => void }) {
  return (
    <button type="button" className="climate-zone page-glass" data-off={view.off || undefined} onClick={onOpen} data-testid={`climate-zone-${view.id}`}>
      {view.temporary ? (
        <span className="climate-zone-clock" title={c('zone.temporary')}>
          <Clock size={14} strokeWidth={2.4} aria-label={c('zone.temporary')} />
        </span>
      ) : null}
      <span className="climate-zone-name">{view.name}</span>
      <span className="climate-zone-temp">
        {view.temperature}
        <small>°</small>
      </span>
      <span className="climate-zone-target">
        {view.targetLine.value !== null ? (
          <>
            {c('zone.targetWord')} <b>{view.targetLine.value}</b>
            {view.targetLine.source ? ` · ${view.targetLine.source}` : ''}
          </>
        ) : (
          view.targetLine.source
        )}
      </span>
      {view.device ? (
        <span className="climate-zone-device" data-kind={view.device.kind || undefined}>
          {view.device.icon === 'check' ? <Check size={12} strokeWidth={2.6} aria-hidden="true" /> : view.device.icon === 'down' ? <WifiOff size={12} strokeWidth={2.6} aria-hidden="true" /> : <Gauge size={12} strokeWidth={2.6} aria-hidden="true" />}
          <span>{view.device.text}</span>
        </span>
      ) : null}
      <span className="climate-status" data-status={view.status}>
        {c(`status.${view.status}`)}
      </span>
    </button>
  );
}

export default ClimatePage;

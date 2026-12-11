import React from 'react';
import {
  BarChart3,
  Bell,
  BellRing,
  Box,
  CalendarDays,
  Clock,
  DoorOpen,
  Droplets,
  Euro,
  Leaf,
  Play,
  Plus,
  Rocket,
  ShieldCheck,
  Sun,
  Thermometer,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import type { TranslationKey } from '../../i18n/translations';
import { useAccessControl } from '../../security/AccessControlProvider';
import { canOpenRoute } from '../../navigation/routeAccess';
import { functionLookOf } from '../../navigation/functionIcons';
import { readSecurityCenterAlarm } from '../../services/securityCenterSelection';
import type { MockEntityStateMap } from '../../types/ha';
import type { DashboardRuntimeMode } from '../../security/dashboardAccess';
import { PageFrame } from '../../components/ui/PageFrame';
import { PageHeader, PageHeaderButton } from '../../components/ui/PageHeader';
import { SubPage } from '../../components/ui/SubPage';
import { GlassList } from '../../components/ui/GlassList';
import { GlassListRow, type GlassListTone } from '../../components/ui/GlassListRow';
import { GlassFeatureRow } from '../../components/ui/GlassFeatureRow';
import { GlassButton } from '../../components/ui/GlassButton';
import { GlassInvite } from '../../components/ui/GlassInvite';
import { PageStateLine } from '../../components/ui/PageStateLine';
import { GlassIntroSheet } from '../../components/ui/GlassIntroSheet';
import DeferredGlassLoader from '../../components/ui/DeferredGlassLoader';
import {
  CASA_FUNCTIONS,
  canSetUp,
  climateStatus,
  collectAttention,
  energyStatus,
  irrigationStatus,
  isSoon,
  resolveAlarmEntityId,
  securityStatus,
  wasteStatus,
  type CasaFunctionId,
  type CasaFunctionStatus,
} from './casaModel';
import type { IrrigationEntityState } from '../../components/apps/irrigation/irrigationConfigurationModel';
import { useCasaData, type CasaCallApi } from './useCasaData';
import { isComingSoon } from '../../navigation/comingSoon';
import { useWasteCollection } from './waste/useWasteCollection';
import { WasteSheet } from './waste/WasteSheet';

// The configuration of Rifiuti loads only when it is opened.
const WasteCalendarPage = React.lazy(() => import('./waste/WasteCalendarPage'));
// The guided setup of the Climate opens over Casa (DESIGN.md §5), loaded only then.
const ClimateSetupFromCasa = React.lazy(() => import('../climate/setup/ClimateSetupFromCasa'));
const IrrigationSetupFromCasa = React.lazy(() => import('../../components/apps/irrigation/setup/IrrigationSetupFromCasa'));
const EnergySetupFromCasa = React.lazy(() => import('../consumi/energy/setup/EnergySetupFromCasa'));
// «Ripristina» after «Ricomincia da zero», in the sheet that presents the function.
const FunctionIntroRestore = React.lazy(() =>
  import('../../components/functionReset/FunctionResetSection').then((module) => ({ default: module.FunctionIntroRestore })),
);

export type CasaPageProps = {
  runtimeMode: DashboardRuntimeMode;
  haConnected: boolean;
  haStates: MockEntityStateMap;
  onCallApi: CasaCallApi;
  /** `replace` keeps an address that opened a sheet out of the history (MainBoard navigateWithinDashboard). */
  onNavigate: (path: string, options?: { replace?: boolean }) => void;
  /** The address in view: `?waste=sheet` opens the sheet of Rifiuti, `?waste=calendar` its configuration. */
  navigationRoute?: string;
};

function functionIcon(id: CasaFunctionId, size: number) {
  const Icon = functionLookOf(id).icon;
  return <Icon size={size} strokeWidth={2.2} />;
}

const FUNCTION_TONES: Record<CasaFunctionId, GlassListTone> = {
  security: 'security',
  climate: 'climate',
  energy: 'energy',
  irrigation: 'irrigation',
  waste: 'waste',
};

/** The three points of the sheet that presents each function (casa.html, INTRO; REGOLE-app.md §6). */
const INTRO_POINTS: Record<CasaFunctionId, readonly [LucideIcon, LucideIcon, LucideIcon]> = {
  security: [ShieldCheck, DoorOpen, BellRing],
  climate: [Thermometer, Clock, Leaf],
  energy: [Zap, BarChart3, Euro],
  irrigation: [Droplets, Sun, Play],
  waste: [CalendarDays, Bell, Users],
};

const UNKNOWN: CasaFunctionStatus = { kind: 'unknown' };

type CasaSub = 'all' | 'waste' | null;

/**
 * Casa: the house at a glance (docs/design/app/casa.html, "Planimetria: Non ancora"). The title with
 * one line of state and the round "+" that opens every function; the place of the house, where Domus 3D
 * will show it (text only: it does not exist yet); the active functions as tiles, each opening its
 * page. Rifiuti has no page: its tile opens a sheet, and "Modifica il calendario" its configuration as a
 * subpage. The subpage Funzioni holds the active ones, those to add (each presented by a sheet) and the
 * tools. Only real data.
 */
export function CasaPage({ haConnected, haStates, onCallApi, onNavigate, navigationRoute }: CasaPageProps) {
  const { t, locale } = useI18n();
  const { can } = useAccessControl();
  const allowed = (route: string) => canOpenRoute(route, can);
  const canManageWaste = can('waste.manage');
  const access = {
    climate: allowed('/settings/climate'),
    energy: allowed('/consumi'),
    irrigation: allowed('/irrigation'),
    waste: can('waste.view') || canManageWaste,
  };
  // A function "In arrivo" (Consumi) has no state to read: its backend is not asked until its engine arrives.
  const core = useCasaData(onCallApi, haConnected, { ...access, energy: access.energy && !isSoon('energy'), climate: access.climate && !isSoon('climate') });
  const waste = useWasteCollection(access.waste ? onCallApi : undefined, haConnected);
  const [chosenAlarm] = React.useState(readSecurityCenterAlarm);
  const [now] = React.useState(() => new Date());
  const [sub, setSub] = React.useState<CasaSub>(null);
  const [wasteOpen, setWasteOpen] = React.useState(false);
  const [intro, setIntro] = React.useState<CasaFunctionId | null>(null);
  const [climateSetup, setClimateSetup] = React.useState(false);
  const [irrigationSetup, setIrrigationSetup] = React.useState(false);
  const [energySetup, setEnergySetup] = React.useState(false);
  // The last one presented stays drawn while its sheet closes.
  const [shownIntro, setShownIntro] = React.useState<CasaFunctionId | null>(null);
  const present = (id: CasaFunctionId) => {
    setShownIntro(id);
    setIntro(id);
  };

  const statuses: Record<CasaFunctionId, CasaFunctionStatus> = {
    security: allowed('/security') ? securityStatus(haStates, resolveAlarmEntityId(haStates, chosenAlarm), t) : UNKNOWN,
    climate: access.climate && !isSoon('climate') ? climateStatus(core.climate, t) : UNKNOWN,
    energy: access.energy && !isSoon('energy') ? energyStatus(core.energy, t, locale) : UNKNOWN,
    irrigation: access.irrigation ? irrigationStatus(core.irrigationConfig, core.irrigationState, t) : UNKNOWN,
    waste: access.waste ? wasteStatus(waste.saved, waste.preview, t, locale, now) : UNKNOWN,
  };
  const canConfigure = (id: CasaFunctionId) => (id === 'waste' ? canManageWaste : allowed(CASA_FUNCTIONS.find((fn) => fn.id === id)!.setupRoute));
  const active = CASA_FUNCTIONS.filter((fn) => !isSoon(fn.id) && statuses[fn.id].kind === 'ready');
  // Only what the devices allow and the role may set up; and, "In arrivo", what the role may open.
  const addable = CASA_FUNCTIONS.filter((fn) => statuses[fn.id].kind === 'absent' && canConfigure(fn.id) && canSetUp(fn.id, haStates));
  // Those the role may set up but the devices do not allow yet: shown with what they need, never hidden.
  const needsDevices = CASA_FUNCTIONS.filter((fn) => statuses[fn.id].kind === 'absent' && canConfigure(fn.id) && !canSetUp(fn.id, haStates));
  const toAdd = CASA_FUNCTIONS.filter((fn) => addable.includes(fn) || needsDevices.includes(fn) || (isSoon(fn.id) && allowed(fn.route)));
  // Those Domus Core did not answer for: said, with "Riprova", instead of hidden.
  const unreadable = CASA_FUNCTIONS.filter((fn) => statuses[fn.id].kind === 'error');
  const attention = collectAttention(active.map((fn) => statuses[fn.id]));
  const tools = [
    { id: 'automations', route: '/automations', title: t('casa.tool.automations'), note: isComingSoon('automations') ? t('casa.all.soon') : t('casa.tool.note'), icon: <Rocket size={17} strokeWidth={2.2} /> },
  ].filter((tool) => allowed(tool.route));

  // An address that opens the sheet or the configuration of Rifiuti (WASTE_ROUTES, the old Impostazioni page).
  const query = new URLSearchParams(navigationRoute?.split('?')[1]?.split('#')[0] ?? '');
  const wanted = query.get('waste');
  // The page of a Climate without rooms sends here: its guided setup opens over Casa.
  const wantedSetup = query.get('configure');
  React.useEffect(() => {
    if (wantedSetup !== 'climate' && wantedSetup !== 'irrigation' && wantedSetup !== 'energy') return;
    if (wantedSetup === 'climate' && canConfigure('climate')) setClimateSetup(true);
    if (wantedSetup === 'irrigation' && canConfigure('irrigation')) setIrrigationSetup(true);
    if (wantedSetup === 'energy' && canConfigure('energy')) setEnergySetup(true);
    onNavigate('/casa', { replace: true });
    // Once for each address that asks it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantedSetup]);
  React.useEffect(() => {
    if (wanted !== 'sheet' && wanted !== 'calendar') return;
    if (wanted === 'calendar' && canManageWaste) setSub('waste');
    else setWasteOpen(true);
    onNavigate('/casa', { replace: true });
    // Once for each address that asks it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);

  const stateLine =
    attention.length === 0
      ? t('casa.summary.ok')
      : [attention.length === 1 ? t('casa.summary.one') : t('casa.summary.many', { count: attention.length }), ...attention].join(' · ');
  const activeCount =
    active.length === 0 ? t('casa.functions.none') : active.length === 1 ? t('casa.functions.activeOne') : t('casa.functions.activeMany', { count: active.length });

  /** The page of a function; Rifiuti opens its sheet over Casa. */
  const openFunction = (id: CasaFunctionId) => {
    if (id === 'waste') {
      setWasteOpen(true);
      return;
    }
    setSub(null);
    onNavigate(CASA_FUNCTIONS.find((fn) => fn.id === id)!.route);
  };
  const open = (route: string) => {
    setSub(null);
    onNavigate(route);
  };
  /** "Configura" of the sheet that presents a function. */
  const configure = (id: CasaFunctionId) => {
    setIntro(null);
    // The guided setup opens over Casa: no page under it, and closed it leaves Casa as it was.
    if (id === 'climate') setClimateSetup(true);
    else if (id === 'irrigation') setIrrigationSetup(true);
    else if (id === 'energy') setEnergySetup(true);
    else if (id === 'waste') setSub('waste');
    else open(CASA_FUNCTIONS.find((fn) => fn.id === id)!.setupRoute);
  };

  const introFn = shownIntro ? CASA_FUNCTIONS.find((fn) => fn.id === shownIntro) : null;
  const IntroIcon = shownIntro ? functionLookOf(shownIntro).icon : null;
  const introKey = (suffix: string) => `casa.intro.${shownIntro}.${suffix}` as TranslationKey;

  const subPage =
    sub === 'all' ? (
      <SubPage key="casa-functions" title={t('casa.all.title')} detail={t('casa.all.detail')} onClose={() => setSub(null)} className="casa-all">
        {active.length ? (
          <GlassList caption={t('casa.all.active')} ariaLabel={t('casa.all.active')}>
            {active.map((fn) => {
              const status = statuses[fn.id];
              return (
                <GlassListRow
                  key={fn.id}
                  title={t(fn.nameKey)}
                  note={status.kind === 'ready' ? status.text : undefined}
                  icon={functionIcon(fn.id, 17)}
                  iconShape="square"
                  tone={FUNCTION_TONES[fn.id]}
                  opens
                  onPress={() => openFunction(fn.id)}
                />
              );
            })}
          </GlassList>
        ) : null}
        {unreadable.length ? (
          <GlassList caption={t('casa.all.check')} ariaLabel={t('casa.all.check')}>
            {unreadable.map((fn) => (
              <GlassListRow
                key={fn.id}
                title={t(fn.nameKey)}
                note={t('casa.all.unreadable')}
                icon={functionIcon(fn.id, 17)}
                iconShape="square"
                tone={FUNCTION_TONES[fn.id]}
                action={{ label: t('casa.all.retry'), ariaLabel: t('casa.all.retryName', { name: t(fn.nameKey) }), onPress: core.retry }}
              />
            ))}
          </GlassList>
        ) : null}
        {toAdd.length ? (
          <GlassList caption={t('casa.all.toAdd')} ariaLabel={t('casa.all.toAdd')} footer={t('casa.all.toAddNote')}>
            {toAdd.map((fn) =>
              isSoon(fn.id) ? (
                // Nothing to set up yet: "In arrivo", and its page presents what it will do.
                <GlassListRow
                  key={fn.id}
                  title={t(fn.nameKey)}
                  note={t('casa.all.soon')}
                  icon={functionIcon(fn.id, 17)}
                  iconShape="square"
                  tone={FUNCTION_TONES[fn.id]}
                  opens
                  onPress={() => open(fn.route)}
                />
              ) : needsDevices.includes(fn) ? (
                // Nothing to set up with: what it needs, and no "Configura".
                <GlassListRow
                  key={fn.id}
                  title={t(fn.nameKey)}
                  note={t(`casa.need.${fn.id}` as TranslationKey)}
                  icon={functionIcon(fn.id, 17)}
                  iconShape="square"
                  tone={FUNCTION_TONES[fn.id]}
                />
              ) : (
                <GlassListRow
                  key={fn.id}
                  title={t(fn.nameKey)}
                  note={t(fn.aboutKey)}
                  icon={functionIcon(fn.id, 17)}
                  iconShape="square"
                  tone={FUNCTION_TONES[fn.id]}
                  action={{ label: t('casa.all.configure'), ariaLabel: t('casa.all.configureName', { name: t(fn.nameKey) }), onPress: () => present(fn.id) }}
                />
              ),
            )}
          </GlassList>
        ) : null}
        {tools.length ? (
          <GlassList caption={t('casa.all.tools')} ariaLabel={t('casa.all.tools')}>
            {tools.map((tool) => (
              <GlassListRow
                key={tool.id}
                title={tool.title}
                note={tool.note}
                icon={tool.icon}
                iconShape="square"
                tone="tool"
                opens
                onPress={() => open(tool.route)}
              />
            ))}
          </GlassList>
        ) : null}
        {/* Inside Funzioni: on tablet and desktop it takes the place of the column (REGOLE-app.md §4). */}
        {introFn && IntroIcon ? (
          <GlassIntroSheet
            isOpen={intro !== null}
            onClose={() => setIntro(null)}
            fn={introFn.id}
            icon={<IntroIcon size={40} strokeWidth={2} />}
            title={t(introFn.nameKey)}
            text={t(introKey('text'))}
            points={INTRO_POINTS[introFn.id].map((Icon, index) => ({
              key: String(index),
              icon: <Icon size={28} strokeWidth={2} />,
              title: t(introKey(`p${index + 1}`)),
              text: t(introKey(`p${index + 1}Text`)),
            }))}
            configureLabel={t('casa.intro.configure')}
            onConfigure={() => configure(introFn.id)}
            laterLabel={t('casa.intro.later')}
          >
            <React.Suspense fallback={null}>
              <FunctionIntroRestore
                key={introFn.id}
                fn={introFn.id}
                callApi={onCallApi}
                onRestored={() => {
                  setIntro(null);
                  core.retry();
                  void waste.load();
                }}
              />
            </React.Suspense>
          </GlassIntroSheet>
        ) : null}
      </SubPage>
    ) : sub === 'waste' ? (
      <SubPage key="casa-waste" fn="waste" title={t('waste.edit.title')} detail={t('waste.edit.detail')} onClose={() => setSub(null)} className="casa-waste">
        <React.Suspense fallback={<DeferredGlassLoader fn="waste" />}>
          <WasteCalendarPage waste={waste} connected={haConnected} canManage={canManageWaste} haStates={haStates} callApi={onCallApi} now={now} onReset={() => setSub(null)} />
        </React.Suspense>
      </SubPage>
    ) : null;


  return (
    <PageFrame className="casa-page" subPage={subPage}>
      <div className="page-wrap" data-testid="casa-page">
        <PageHeader
          title={t('casa.title')}
          detail={
            <PageStateLine tone={attention.length ? 'warn' : 'ok'} testId="casa-summary">
              {stateLine}
            </PageStateLine>
          }
          tools={<PageHeaderButton label={t('casa.all.open')} icon={<Plus size={20} strokeWidth={2.4} />} onClick={() => setSub('all')} />}
        />

        {/* Domus 3D does not exist yet: its "Prova ora" is drawn, and off until it does (decided 2026-11-13). */}
        <GlassInvite
          className="casa-invite"
          title={t('casa.invite.title')}
          text={t('casa.invite.text')}
          icon={<Box size={26} strokeWidth={2} />}
          trailing={
            <GlassButton variant="pill" size="compact" disabled>
              {t('casa.invite.try')}
            </GlassButton>
          }
        />

        <section className="page-section" aria-labelledby="casa-functions-title">
          <div className="glass-list-head">
            <h2 id="casa-functions-title" className="glass-list-title">
              {t('casa.functions.title')}
            </h2>
            <span className="glass-list-detail">{activeCount}</span>
          </div>
          {active.length ? (
            <div className="page-tiles">
              {active.map((fn) => {
                const status = statuses[fn.id];
                return (
                  <GlassFeatureRow
                    key={fn.id}
                    shape="tile"
                    title={t(fn.nameKey)}
                    status={status.kind === 'ready' ? status.text : undefined}
                    warn={status.kind === 'ready' && status.warn}
                    icon={functionIcon(fn.id, 19)}
                    tone={FUNCTION_TONES[fn.id]}
                    onPress={() => openFunction(fn.id)}
                  />
                );
              })}
            </div>
          ) : null}
        </section>
      </div>

      {access.waste ? (
        <WasteSheet
          isOpen={wasteOpen}
          onClose={() => setWasteOpen(false)}
          waste={waste}
          connected={haConnected}
          now={now}
          onEdit={
            canManageWaste
              ? () => {
                  setWasteOpen(false);
                  setSub('waste');
                }
              : undefined
          }
        />
      ) : null}

      {climateSetup ? (
        <React.Suspense fallback={null}>
          <ClimateSetupFromCasa
            callApi={onCallApi}
            connected={haConnected}
            states={haStates}
            onClose={() => setClimateSetup(false)}
            onStarted={() => {
              setClimateSetup(false);
              open(CASA_FUNCTIONS.find((fn) => fn.id === 'climate')!.route);
            }}
          />
        </React.Suspense>
      ) : null}
      {irrigationSetup ? (
        <React.Suspense fallback={null}>
          <IrrigationSetupFromCasa
            callApi={onCallApi}
            states={haStates as unknown as Record<string, IrrigationEntityState>}
            onClose={() => setIrrigationSetup(false)}
            onStarted={() => {
              setIrrigationSetup(false);
              open(CASA_FUNCTIONS.find((fn) => fn.id === 'irrigation')!.route);
            }}
          />
        </React.Suspense>
      ) : null}
      {energySetup ? (
        <React.Suspense fallback={null}>
          <EnergySetupFromCasa
            callApi={onCallApi}
            states={haStates}
            onClose={() => setEnergySetup(false)}
            onStarted={() => {
              setEnergySetup(false);
              core.retry();
              open(CASA_FUNCTIONS.find((fn) => fn.id === 'energy')!.route);
            }}
          />
        </React.Suspense>
      ) : null}
    </PageFrame>
  );
}

export default CasaPage;

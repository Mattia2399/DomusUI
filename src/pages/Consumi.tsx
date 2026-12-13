import React from 'react';
import { BarChart3, CalendarDays, Droplets, Euro, Flame, ShieldAlert, Zap, type LucideIcon } from 'lucide-react';
import type { ConsumptionDashboardData, ConsumptionEntityConfig } from '../hooks/useConsumptionConfig';
import { useEnergyCore, type EnergyPageContext } from './consumi/energy/useEnergyCore';
import { EnergiaDetailView } from './consumi/EnergiaDetail';
import { energyNow } from './consumi/energy/energyPageModel';
import { PageFrame, type PageFunction } from '../components/ui/PageFrame';
import { PageHeader } from '../components/ui/PageHeader';
import { PageStateLine } from '../components/ui/PageStateLine';
import { GlassInvite } from '../components/ui/GlassInvite';
import { GlassStatusBadge } from '../components/ui/GlassStatusBadge';
import { GlassFeatureRow } from '../components/ui/GlassFeatureRow';
import { GlassIntroSheet } from '../components/ui/GlassIntroSheet';
import { useI18n } from '../i18n/I18nProvider';
import { useInNavigationBar } from '../navigation/useInNavigationBar';
import { useConsumiCopy, type ConsumiCopyKey } from './consumi/consumiCopy';
// The head and the note of the section are the ones of GlassList.
import '../components/ui/glassList.css';
import './consumi/consumi.css';

type Props = {
  embedded?: boolean;
  suppressBrowserNavigation?: boolean;
  /** The address in view: /consumi/energia, /consumi/acqua and /consumi/gas open the sheet of that source. */
  navigationRoute?: string;
  /** Kept for MainBoard; the sources have no page yet. */
  data?: ConsumptionDashboardData;
  config?: ConsumptionEntityConfig;
  energy?: EnergyPageContext;
  onDetailViewChange?: (isDetailView: boolean) => void;
  /** When given, the ‹ back to Casa (Consumi out of the bar of this device, REGOLE-app.md §3). */
  onNavigate?: (path: string, options?: { replace?: boolean }) => void;
  /** What the engines will say of their source; nobody passes it yet: all three are "In arrivo". */
  readings?: Partial<Record<ConsumiSourceId, ConsumiSourceReading>>;
};

export type ConsumiSourceId = 'energy' | 'water' | 'gas';

type ConsumiSource = {
  id: ConsumiSourceId & PageFunction;
  route: string;
  icon: LucideIcon;
  points: readonly [LucideIcon, LucideIcon, LucideIcon];
};

/** Whether a source works: `soon` until its engine exists, `live` with it (docs/design/app/consumi.html, "Domani"). */
export type ConsumiSourceState = 'soon' | 'setup' | 'live';

/**
 * What a source says. Live: its total of today, under its name. Its value of now (at the right) and the
 * chart of the day (under it) come with the engine; nothing is read from Domus Energy until then.
 */
export type ConsumiSourceReading = { state: 'soon' } | { state: 'setup' } | { state: 'live'; today: string };

/** Without Home Assistant (and in the Demo) none has its engine: Energia comes with the engine of the house (2026-12-11). */
export const CONSUMI_READINGS: Readonly<Record<ConsumiSourceId, ConsumiSourceReading>> = {
  energy: { state: 'soon' },
  water: { state: 'soon' },
  gas: { state: 'soon' },
};

/** Energia, Acqua and Gas, in this order. None has its engine yet: each opens the sheet that presents it. */
export const CONSUMI_SOURCES: readonly ConsumiSource[] = [
  { id: 'energy', route: '/consumi/energia', icon: Zap, points: [Zap, BarChart3, Euro] },
  { id: 'water', route: '/consumi/acqua', icon: Droplets, points: [Droplets, ShieldAlert, Euro] },
  { id: 'gas', route: '/consumi/gas', icon: Flame, points: [Flame, CalendarDays, Euro] },
];

/** The path of an address: MainBoard may pass the whole URL (window.location.href) or a path. */
function pathOf(route: string | undefined) {
  const raw = route ?? (typeof window === 'undefined' ? '' : window.location.pathname);
  let path = raw;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) {
    try {
      path = new URL(raw).pathname;
    } catch {
      path = '';
    }
  }
  return path.split(/[?#]/, 1)[0].replace(/\/+$/, '').toLowerCase();
}

/** The source an address asks for, or null (the page alone). */
export function consumiSourceOfRoute(route: string | undefined): ConsumiSourceId | null {
  const path = pathOf(route);
  return CONSUMI_SOURCES.find((source) => path === source.route)?.id ?? null;
}

/**
 * Consumi: the door to what the house uses, Energia, Acqua and Gas (docs/design/app/consumi.html). Their
 * engines and pages do not exist yet (decided 2026-11-27): the page says they are coming, and each row
 * opens the sheet that presents it, with "Disponibile presto" off (REGOLE-app.md §6). Never "Da
 * configurare": there is nothing to set up.
 */
export function Consumi({ suppressBrowserNavigation = false, navigationRoute, onDetailViewChange, onNavigate, readings: given, energy }: Props) {
  const c = useConsumiCopy();
  const { locale } = useI18n();
  const inBar = useInNavigationBar('consumi');
  // In a browser the address is the page's own (back and forward included); in the panel of Home Assistant
  // the page stays on index.html and MainBoard says the route (navigationRoute).
  const [browserPath, setBrowserPath] = React.useState(() => (typeof window === 'undefined' ? '' : window.location.pathname));
  React.useEffect(() => {
    if (suppressBrowserNavigation || typeof window === 'undefined') return;
    const follow = () => setBrowserPath(window.location.pathname);
    window.addEventListener('popstate', follow);
    return () => window.removeEventListener('popstate', follow);
  }, [suppressBrowserNavigation]);
  const routed = consumiSourceOfRoute(suppressBrowserNavigation ? navigationRoute : browserPath);
  // Energia has its engine: its page opens at /consumi/energia when Home Assistant is connected.
  const energyCore = useEnergyCore(energy);
  const energyLive = energyCore.live;
  const energyPage = routed === 'energy' && energyLive;
  const [open, setOpen] = React.useState<ConsumiSourceId | null>(routed);
  // The last one presented stays drawn while its sheet closes.
  const [shown, setShown] = React.useState<ConsumiSourceId | null>(routed);

  // The page has no detail view of its own any more: the bar of MainBoard stays as on any page.
  React.useEffect(() => {
    onDetailViewChange?.(false);
  }, [onDetailViewChange]);

  // An address of a source (/consumi/acqua) opens its sheet, once for each address that asks it.
  React.useEffect(() => {
    if (!routed || (routed === 'energy' && energyLive)) return;
    setShown(routed);
    setOpen(routed);
  }, [routed, energyLive]);

  const present = (id: ConsumiSourceId) => {
    setShown(id);
    setOpen(id);
  };
  const close = () => {
    setOpen(null);
    // Back to /consumi, so that a reload does not open the sheet again.
    if (!routed) return;
    if (onNavigate) onNavigate('/consumi', { replace: true });
    else if (!suppressBrowserNavigation && typeof window !== 'undefined') {
      window.history.replaceState(window.history.state, '', '/consumi');
    }
    // The page follows the address it has just left for, also when MainBoard changed it: a later back or
    // forward to a source then opens its sheet again.
    if (!suppressBrowserNavigation) setBrowserPath('/consumi');
  };

  const source = shown ? CONSUMI_SOURCES.find((entry) => entry.id === shown) ?? null : null;
  const key = (suffix: string) => `${shown}.${suffix}` as ConsumiCopyKey;

  const go = (path: string, replace = false) => {
    if (onNavigate) onNavigate(path, replace ? { replace: true } : undefined);
    else if (!suppressBrowserNavigation && typeof window !== 'undefined') {
      window.history[replace ? 'replaceState' : 'pushState'](window.history.state, '', path);
      setBrowserPath(path);
    }
  };
  const energyReading: ConsumiSourceReading | null = !energyLive || !energyCore.state
    ? null
    : !energyCore.state.configured
      ? { state: 'setup' }
      : (() => {
          const total = energyNow(energyCore.state).total;
          return { state: 'live', today: total === null ? c('live.ready') : c('live.now', { kw: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(total) }) };
        })();
  const readings = { ...CONSUMI_READINGS, ...(energyReading ? { energy: energyReading } : {}), ...given };

  if (energyPage) {
    return (
      <EnergiaDetailView
        onBack={() => go('/consumi')}
        onConfigure={() => go('/casa?configure=energy')}
        onReset={() => go('/casa')}
        energy={energy}
        energyCore={energyCore}
      />
    );
  }
  const nameOf = (id: ConsumiSourceId) => c(`${id}.name` as ConsumiCopyKey);
  const live = CONSUMI_SOURCES.filter((entry) => readings[entry.id].state === 'live');
  const soon = CONSUMI_SOURCES.filter((entry) => readings[entry.id].state === 'soon');
  const setup = CONSUMI_SOURCES.filter((entry) => readings[entry.id].state === 'setup');
  const list = (ids: readonly ConsumiSourceId[]) => {
    const names = ids.map(nameOf);
    try {
      return new Intl.ListFormat(locale, { type: 'conjunction' }).format(names);
    } catch {
      return names.join(', ');
    }
  };
  // "In arrivo con un prossimo aggiornamento", or "Energia attiva · acqua e gas in arrivo" (consumi.html).
  const stateText = live.length || setup.length
    ? [
        live.length === 0 ? null : live.length === 1 ? c('state.liveOne', { name: nameOf(live[0].id) }) : c('state.liveMany', { names: list(live.map((entry) => entry.id)) }),
        setup.length ? c('state.setupOne', { name: list(setup.map((entry) => entry.id)) }) : null,
        soon.length ? c('state.soonRest', { names: list(soon.map((entry) => entry.id)).toLocaleLowerCase(locale) }) : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : c('state.soon');

  return (
    <PageFrame className="consumi-page">
      <div className="page-wrap" data-testid="consumi-page">
        <PageHeader
          title={c('title')}
          detail={
            <PageStateLine tone={live.length ? 'ok' : 'muted'} testId="consumi-state">
              {stateText}
            </PageStateLine>
          }
          onBack={!inBar && onNavigate ? () => onNavigate('/casa') : undefined}
        />

        {/* Until one source works, the page says what will come here. */}
        {live.length === 0 && setup.length === 0 ? (
          <GlassInvite
            title={c('invite.title')}
            text={c('invite.text')}
            marks={CONSUMI_SOURCES.map((entry) => ({ key: entry.id, icon: <entry.icon size={24} strokeWidth={2.2} />, tone: entry.id }))}
            trailing={<GlassStatusBadge label={c('invite.badge')} meaning="off" />}
          />
        ) : null}

        <section className="page-section" aria-labelledby="consumi-sources-title">
          <div className="glass-list-head">
            <h2 id="consumi-sources-title" className="glass-list-title">
              {live.length ? c('live.title') : c('sectionTitle')}
            </h2>
            {live.length ? (
              <span className="glass-list-detail">{live.length === 1 ? c('live.countOne') : c('live.countMany', { count: live.length })}</span>
            ) : null}
          </div>
          <div className="consumi-sources">
            {CONSUMI_SOURCES.map((entry) => {
              const Icon = entry.icon;
              const name = nameOf(entry.id);
              const reading = readings[entry.id];
              return (
                <GlassFeatureRow
                  key={entry.id}
                  title={name}
                  status={reading.state === 'live' ? reading.today : reading.state === 'setup' ? c('setup.status') : c('soon.status')}
                  icon={<Icon size={19} strokeWidth={2.2} />}
                  tone={entry.id}
                  soft={reading.state === 'soon'}
                  ariaLabel={reading.state === 'live' ? `${name}, ${reading.today}` : c('open', { name })}
                  // A live source opens its page; one to set up or still coming opens the sheet that presents it.
                  onPress={() => (reading.state === 'live' ? go(entry.route) : present(entry.id))}
                />
              );
            })}
          </div>
        </section>
      </div>

      {source ? (
        <GlassIntroSheet
          isOpen={open !== null}
          onClose={close}
          fn={source.id}
          icon={<source.icon size={40} strokeWidth={2} />}
          title={c(key('name'))}
          text={c(key('text'))}
          points={source.points.map((Icon, index) => ({
            key: String(index),
            icon: <Icon size={28} strokeWidth={2} />,
            title: c(key(`p${index + 1}`)),
            text: c(key(`p${index + 1}Text`)),
          }))}
          configureLabel={readings[source.id].state === 'setup' ? c('configure') : c('soon')}
          configureDisabled={readings[source.id].state !== 'setup' || !energy?.canManage}
          onConfigure={() => {
            setOpen(null);
            go('/casa?configure=energy');
          }}
          laterLabel={c('close')}
        />
      ) : null}
    </PageFrame>
  );
}

export default Consumi;

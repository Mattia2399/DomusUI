import React from 'react';
import clsx from 'clsx';
import { BarChart3, Gauge, Refrigerator, Settings as SettingsIcon, WifiOff, Zap } from 'lucide-react';
import { PageFrame } from '../../../components/ui/PageFrame';
import { PageHeader, PageHeaderButton } from '../../../components/ui/PageHeader';
import { GlassList } from '../../../components/ui/GlassList';
import { GlassListRow } from '../../../components/ui/GlassListRow';
import { GlassEmpty } from '../../../components/ui/GlassEmpty';
import { GlassButton } from '../../../components/ui/GlassButton';
import { GlassNotice } from '../../../components/ui/GlassNotice';
import { GlassSheet } from '../../../components/ui/GlassSheet';
import { GlassSkeleton } from '../../../components/ui/GlassSkeleton';
import { useI18n } from '../../../i18n/I18nProvider';
import type { EnergyHistoryResult, EnergyModuleId, EnergyState } from '../../../services/energyCoreClient';
import { EnergyFlows } from './EnergyFlows';
import { EnergyModuleSheet } from './EnergyModuleSheet';
import { EnergyAppliancesSheet, type EnergyAppliancesSource } from './EnergyAppliancesSheet';
import { MODULE_META } from './energyModel';
import { useConsumptionCopy } from '../../../i18n/consumptionCopy';
import { useEnergyPageCopy, type EnergyPageCopy, type EnergyPageCopyKey } from './energyPageCopy';
import {
  barsOf,
  consumptionTrend,
  contractWarning,
  dayMoment,
  dayStory,
  energyNow,
  figuresOf,
  nowSentence,
  totalOf,
  type EnergyBar,
} from './energyPageModel';
import type { EnergyPageData, EnergyRead } from './useEnergyPageData';
import '../../../components/ui/glassList.css';
import './energyPage.css';

/*
 * The Energy page (docs/design/sezioni/energia.html, variant A chosen 2026-12-11): the flows around the
 * house with the power of now, the sentence that says what happens, the contract warning, today's
 * figures, the chart hour by hour and the history. Pure drawing: the numbers come from energyPageModel.
 */

export type EnergyPageProps = {
  state: EnergyState | null;
  data: EnergyPageData;
  live: boolean;
  failed: boolean;
  loading: boolean;
  canManage: boolean;
  onBack: () => void;
  onRetry: () => void;
  onConfigure: () => void;
  onOpenSettings?: () => void;
  /** «Cosa consuma di più»: the plugs and sensors chosen in the settings; absent without Home Assistant. */
  appliances?: EnergyAppliancesSource;
  onEditModule?: (id: EnergyModuleId) => void;
  /** The settings, drawn by PageFrame as a subpage. */
  subPage?: React.ReactNode;
  /** A line that says what has just happened ("Energia avviata"). */
  notice?: string | null;
  onDismissNotice?: () => void;
  /** The clock of the page (tests pass a fixed one). */
  now?: Date;
};

function useClock(fixed: Date | undefined) {
  const [now, setNow] = React.useState(() => fixed ?? new Date());
  React.useEffect(() => {
    if (fixed) {
      setNow(fixed);
      return undefined;
    }
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, [fixed]);
  return now;
}

/** Text between ** is drawn in bold (the numbers of the sentence). */
function Bold({ text }: { text: string }) {
  return (
    <>
      {text.split('**').map((part, index) => (index % 2 ? <b key={index}>{part}</b> : <React.Fragment key={index}>{part}</React.Fragment>))}
    </>
  );
}

export function EnergyPage({ state, data, live, failed, loading, canManage, onBack, onRetry, onConfigure, onOpenSettings, appliances, onEditModule, subPage, notice, onDismissNotice, now: fixed }: EnergyPageProps) {
  const c = useEnergyPageCopy();
  const { c: consumption } = useConsumptionCopy();
  const { locale } = useI18n();
  const now = useClock(fixed);
  const [sheet, setSheet] = React.useState<EnergyModuleId | null>(null);
  const [period, setPeriod] = React.useState<'week' | 'month' | null>(null);
  const [shownPeriod, setShownPeriod] = React.useState<'week' | 'month'>('week');
  const [who, setWho] = React.useState(false);

  const fmt = React.useMemo(() => {
    const one = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const two = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });
    return { kw: (value: number) => one.format(Math.round(value * 10) / 10 || 0), euro: (value: number) => two.format(value), time: (date: Date) => time.format(date) };
  }, [locale]);

  const configured = Boolean(state?.configured);
  const moment = c(`moment.${dayMoment(now)}` as EnergyPageCopyKey);
  const band = state?.tariff?.band ?? null;
  const offline = state?.configured && state.offline_modules.length > 0;
  const detail = configured
    ? offline
      ? <span className="energy-state" data-state="warn">{c('status.offline')}</span>
      : band
        ? c('sub.band', { moment, band })
        : c('sub.live', { moment })
    : undefined;

  const header = (
    <PageHeader
      title={c('title')}
      detail={detail}
      onBack={onBack}
      backLabel={c('back')}
      tools={configured && canManage && onOpenSettings ? <PageHeaderButton label={c('settings')} icon={<SettingsIcon size={20} strokeWidth={2.4} />} onClick={onOpenSettings} /> : undefined}
    />
  );

  let body: React.ReactNode;
  if (!live) {
    body = <GlassEmpty size="page" title={c('offline.title')} note={c('offline.text')} icon={<WifiOff size={24} strokeWidth={2.2} />} />;
  } else if (failed && !state) {
    body = (
      <GlassEmpty
        size="page"
        title={c('error.title')}
        note={c('error.text')}
        icon={<WifiOff size={24} strokeWidth={2.2} />}
        action={<GlassButton variant="pill" onClick={onRetry}>{c('error.retry')}</GlassButton>}
      />
    );
  } else if (!state || (loading && !state.configured)) {
    body = <GlassSkeleton shape="rows" count={4} label={c('title')} />;
  } else if (!state.configured) {
    body = (
      <GlassEmpty
        size="page"
        title={c('empty.title')}
        note={c(canManage ? 'empty.text' : 'empty.textUse')}
        icon={<Zap size={24} strokeWidth={2.2} />}
        tone="energy"
        action={canManage ? <GlassButton variant="pill" onClick={onConfigure}>{c('empty.action')}</GlassButton> : undefined}
      />
    );
  } else {
    const flows = energyNow(state);
    const sentence = nowSentence(flows, band, dayMoment(now));
    const sayParams = {
      kw: fmt.kw(sentence.kw ?? 0),
      home: fmt.kw(sentence.home ?? 0),
      car: fmt.kw(sentence.car ?? 0),
      percent: sentence.percent ?? 0,
    };
    const warning = contractWarning(state);
    const time = fmt.time(now);
    const carOn = flows.has.wallbox && (flows.car ?? 0) > 0.05;
    const hero = (
      <section className="energy-hero page-glass" aria-label={c('flows.label')} data-testid="energy-hero">
        <div className="energy-now">
          <b data-testid="energy-now-kw">{flows.total === null ? '—' : `${fmt.kw(flows.total)} kW`}</b>
          <span>{c(carOn ? 'now.both' : 'now.home', { time })}</span>
        </div>
        <div className="energy-hero-picture">
          <EnergyFlows now={flows} c={c} formatKw={fmt.kw} onOpen={(id) => setSheet(id)} />
        </div>
      </section>
    );
    // A part with energy meters only (kWh, no power now) is not drawn among the flows: the page says why.
    const meterOnly = (Object.keys(state.unsupported_modules ?? {}) as EnergyModuleId[]).map((id) => consumption(MODULE_META[id].label));
    const say = (
      <>
        <p className="energy-say" data-testid="energy-say">
          <Bold text={c(`say.${sentence.key}` as EnergyPageCopyKey, sayParams)} />
        </p>
        {meterOnly.length ? (
          <p className="energy-history-note" role="note">
            {consumption('{modules}: ha solo contatori di energia, senza un sensore di potenza in tempo reale.', { modules: meterOnly.join(', ') })}
          </p>
        ) : null}
      </>
    );
    const alert = warning ? (
      <div className={clsx('energy-alert page-glass', warning.level === 'over' && 'is-over')} role={warning.level === 'over' ? 'alert' : 'status'} data-testid="energy-contract">
        <span className="energy-alert-icon" aria-hidden="true"><Gauge size={17} strokeWidth={2.3} /></span>
        <span className="energy-alert-text">
          <b>{c(warning.level === 'over' ? 'alert.over' : 'alert.near')}</b>
          <span>{c(warning.level === 'over' ? 'alert.overText' : 'alert.nearText', { kw: fmt.kw(warning.kw), limit: fmt.kw(warning.limit) })}</span>
          <span className="energy-meter"><i style={{ width: `${Math.min(100, warning.ratio * 100)}%` }} /></span>
        </span>
      </div>
    ) : null;
    const today = (
      <section className="energy-today" aria-labelledby="energy-today-title">
        <div className="glass-list-head">
          <h2 id="energy-today-title" className="glass-list-title">{c('today.title', { time })}</h2>
        </div>
        <Figures read={data.today} state={state} c={c} fmt={fmt} note="today" />
        <Chart read={data.today} c={c} now={now} hourly showGen={flows.has.solar} />
      </section>
    );
    const history = (
      <GlassList title={c('history.title')} footer={data.week.result?.cost || data.month.result?.cost ? c('history.costNote') : undefined}>
        {(['week', 'month'] as const).map((id) => (
          <HistoryRow key={id} id={id} read={data[id]} c={c} fmt={fmt} onOpen={() => { setShownPeriod(id); setPeriod(id); }} />
        ))}
        {appliances ? (
          <GlassListRow
            title={c('history.devices')}
            note={c('history.devicesNote')}
            icon={<Refrigerator size={17} strokeWidth={2.3} />}
            iconShape="square"
            iconColor="var(--fn-energy)"
            opens
            onPress={() => setWho(true)}
          />
        ) : null}
      </GlassList>
    );
    const historyProblem = historyMessage(data, c);
    body = (
      <>
        {notice ? <GlassNotice placement="inline" icon={<Zap size={17} strokeWidth={2.3} />} tone="energy" title={notice} onDismiss={onDismissNotice} dismissLabel={c('close')} /> : null}
        <div className="energy-cols">
          <div className="energy-col">
            {hero}
            {say}
          </div>
          <div className="energy-col">
            {alert}
            {today}
          </div>
        </div>
        {historyProblem ? <p className="energy-history-note" role="status">{historyProblem}</p> : null}
        {history}
      </>
    );

    return (
      <PageFrame fn="energy" className="energy-page" subPage={subPage}>
        <div className="page-wrap" data-testid="energy-page">
          {header}
          {body}
        </div>
        <EnergyModuleSheet id={sheet} state={state} onClose={() => setSheet(null)} onEdit={onEditModule ? (id) => { setSheet(null); onEditModule(id); } : undefined} />
        <GlassSheet isOpen={period !== null} onClose={() => setPeriod(null)} title={c(shownPeriod === 'week' ? 'history.week' : 'history.month')}>
          <div className="energy-period">
            <Figures read={data[shownPeriod]} state={state} c={c} fmt={fmt} note="period" />
            <Chart read={data[shownPeriod]} c={c} now={now} showGen={flows.has.solar} />
          </div>
        </GlassSheet>
        {appliances ? (
          <EnergyAppliancesSheet
            isOpen={who}
            onClose={() => setWho(false)}
            source={appliances}
            onOpenSettings={onOpenSettings ? () => { setWho(false); onOpenSettings(); } : undefined}
          />
        ) : null}
      </PageFrame>
    );
  }

  return (
    <PageFrame fn="energy" className="energy-page" subPage={subPage}>
      <div className="page-wrap" data-testid="energy-page">
        {header}
        {body}
      </div>
    </PageFrame>
  );
}

type Formats = { kw: (value: number) => string; euro: (value: number) => string; time: (date: Date) => string };

function historyMessage(data: EnergyPageData, c: EnergyPageCopy) {
  const error = data.today.error ?? data.week.error ?? data.month.error;
  if (!error || data.today.result) return null;
  if (error.code === 'unsupported') return c('history.update');
  if (error.code === 'history_unavailable') return c('history.noMeter');
  return c('history.unavailable');
}

function Figures({ read, state, c, fmt, note }: { read: EnergyRead; state: EnergyState; c: EnergyPageCopy; fmt: Formats; note: 'today' | 'period' }) {
  const figures = figuresOf(read.result);
  const hasSolar = Boolean(state.modules.solar);
  const hasBattery = Boolean(state.modules.battery);
  const scheme = read.result?.cost?.scheme ?? state.tariff?.scheme ?? null;
  const value = (number: number | null, digits: 'one' | 'euro' | 'int') =>
    number === null ? '—' : digits === 'euro' ? fmt.euro(number) : digits === 'int' ? String(number) : fmt.kw(number);
  const loading = read.loading && !read.result;
  const items = [
    { key: 'consumed', label: c('fig.consumed'), value: value(figures.consumed, 'one'), unit: 'kWh', note: c(note === 'today' ? 'fig.consumedNote' : 'fig.consumedPeriod') },
    { key: 'sun', label: c('fig.sun'), value: hasSolar ? value(figures.fromSun, 'int') : '0', unit: '%', note: c(hasSolar ? (hasBattery ? 'fig.sunBattery' : 'fig.sunOnly') : 'fig.noSun') },
    {
      key: 'grid',
      label: c('fig.grid'),
      value: value(figures.imported, 'one'),
      unit: 'kWh',
      note: hasSolar && figures.exported !== null ? c('fig.gridExport', { kwh: fmt.kw(figures.exported) }) : c('fig.gridAll'),
    },
    {
      key: 'cost',
      label: c('fig.cost'),
      value: value(figures.cost, 'euro'),
      unit: '€',
      note: figures.cost === null
        ? c('fig.costMissing')
        : !figures.costComplete
          ? c('fig.costPartial')
          : scheme ? c(`fig.cost.${scheme}` as EnergyPageCopyKey) : '',
    },
  ];
  return (
    <div className={clsx('energy-figs', loading && 'is-loading')} aria-busy={loading || undefined}>
      {items.map((item) => (
        <div key={item.key} className="energy-fig page-glass" data-testid={`energy-fig-${item.key}`}>
          <span>{item.label}</span>
          <b>{item.value}<small>{item.unit}</small></b>
          <em>{item.note}</em>
        </div>
      ))}
    </div>
  );
}

function Chart({ read, c, now, hourly = false, showGen }: { read: EnergyRead; c: EnergyPageCopy; now: Date; hourly?: boolean; showGen: boolean }) {
  const bars: EnergyBar[] = barsOf(read.result, hourly ? 24 : 0, now);
  const top = Math.max(0.001, ...bars.map((bar) => Math.max(bar.use ?? 0, showGen ? bar.gen ?? 0 : 0)));
  const ticks = hourly ? ['0', '6', '12', '18', '24'] : axisOfDays(read.result);
  const story = hourly ? dayStory(bars, showGen) : null;
  return (
    <div className="energy-chart page-glass" data-testid={hourly ? 'energy-chart-today' : 'energy-chart-period'}>
      <h3>{story ? c(`chart.${story}` as EnergyPageCopyKey) : c(hourly ? 'chart.title' : 'chart.daysTitle')}</h3>
      <p>{c(story ? (showGen ? 'chart.textHourly' : 'chart.textUseHourly') : showGen ? 'chart.text' : 'chart.textUse')}</p>
      <div className="energy-bars" role="img" aria-label={c('chart.label', { period: c(hourly ? 'chart.title' : 'chart.daysTitle').toLocaleLowerCase() })}>
        {bars.map((bar) => (
          <span key={bar.start} className={clsx('energy-bar', bar.future && 'is-future', bar.current && 'is-current')}>
            {showGen ? <i className="energy-bar-gen" style={{ height: `${((bar.gen ?? 0) / top) * 100}%` }} /> : null}
            <i className="energy-bar-use" style={{ height: `${((bar.use ?? 0) / top) * 100}%` }} />
          </span>
        ))}
      </div>
      <div className="energy-axis" aria-hidden="true">{ticks.map((tick, index) => <span key={`${tick}-${index}`}>{tick}</span>)}</div>
      <div className="energy-legend">
        <span><i className="is-use" />{c('chart.use')}</span>
        {showGen ? <span><i className="is-gen" />{c('chart.gen')}</span> : null}
      </div>
    </div>
  );
}

function axisOfDays(result: EnergyHistoryResult | null) {
  const points = result?.series.consumption?.points ?? [];
  if (points.length < 2) return [];
  const day = (start: string) => String(new Date(start).getDate());
  const middle = points[Math.floor(points.length / 2)];
  return [day(points[0].start), day(middle.start), day(points[points.length - 1].start)];
}

function HistoryRow({ id, read, c, fmt, onOpen }: { id: 'week' | 'month'; read: EnergyRead; c: EnergyPageCopy; fmt: Formats; onOpen: () => void }) {
  const consumed = totalOf(read.result?.summary.consumption);
  const cost = read.result?.cost?.import_cost ?? null;
  const trend = consumptionTrend(read.result);
  const note = read.loading && !read.result
    ? c('history.loading')
    : consumed === null
      ? c('history.empty')
      : cost === null
        ? c('history.valueKwh', { kwh: fmt.kw(consumed) })
        : c('history.value', { kwh: fmt.kw(consumed), cost: fmt.euro(cost) });
  return (
    <GlassListRow
      title={c(id === 'week' ? 'history.week' : 'history.month')}
      note={note}
      icon={<BarChart3 size={17} strokeWidth={2.3} />}
      iconShape="square"
      tone="energy"
      value={trend === null || trend === 0 ? undefined : (
        <span className={clsx('energy-trend', trend < 0 ? 'is-less' : 'is-more')} title={c(trend < 0 ? 'history.trendLess' : 'history.trendMore', { n: Math.abs(trend) })}>
          {trend < 0 ? '−' : '+'}{Math.abs(trend)}%
        </span>
      )}
      opens
      onPress={read.result ? onOpen : undefined}
      disabled={!read.result}
    />
  );
}

export default EnergyPage;

import { Droplets, Settings2, Sprout, type LucideIcon } from 'lucide-react';
import GlassSegmented from '../../ui/GlassSegmented';
import { GlassButton } from '../../ui/GlassButton';
import { GlassList } from '../../ui/GlassList';
import { GlassListRow } from '../../ui/GlassListRow';
import { GlassSkeleton } from '../../ui/GlassSkeleton';
import { GlassLoader } from '../../ui/GlassLoader';
import type { IrrigationConsumptionPeriod, IrrigationConsumptionPoint } from './irrigationConsumptionModel';
import { useI18n } from '../../../i18n/I18nProvider';
import './irrigationConsumption.css';

/*
 * Consumi of Irrigazione: docs/design/irrigazione/irrigazione-prototipo.html (pUsage). The total in large
 * type with its comparison, the bars of the period in the colour of the function (the last one full), and
 * "Per zona" with the icon of each zone. The note on leaks of the prototype comes with the flow of the
 * zones (Irrigazione 2.0): the Core does not measure it yet.
 */

type ConsumptionStatus = 'loading' | 'available' | 'empty' | 'insufficient' | 'error' | 'offline';

export type IrrigationZoneConsumption = {
  id: string;
  name: string;
  liters: number | null;
  share: number;
  plannedMinutes: number;
};

type IrrigationConsumptionPageProps = {
  period: IrrigationConsumptionPeriod;
  onPeriodChange: (period: IrrigationConsumptionPeriod) => void;
  status: ConsumptionStatus;
  totalLiters: number | null;
  dailyAverageLiters: number | null;
  comparisonPct: number | null;
  points: IrrigationConsumptionPoint[];
  zones: IrrigationZoneConsumption[];
  configuredZones: number;
  plannedMinutes: number;
  dataSourceLabel: string;
  isRefreshing?: boolean;
  isStale?: boolean;
  updatedAt?: number | null;
  isEstimatedBreakdown: boolean;
  /** The icon of a zone, as in Oggi and Programmi. */
  iconOf?: (zoneId: string) => LucideIcon | undefined;
  onOpenSettings?: () => void;
  onManageZones?: () => void;
};

function formatLiters(value: number | null, locale: string, digits = 0) {
  if (value === null || !Number.isFinite(value)) return '—';
  return value.toLocaleString(locale, { maximumFractionDigits: digits });
}

function EmptyConsumption({ status, onOpenSettings }: Pick<IrrigationConsumptionPageProps, 'status' | 'onOpenSettings'>) {
  const { t } = useI18n();
  if (status === 'loading') {
    return <GlassSkeleton shape="chart" className="irr-usage-chart-wait" label={t('irrigation.consumption.loadingChart')} />;
  }
  const title = status === 'insufficient'
    ? t('irrigation.consumption.insufficient')
    : status === 'offline'
      ? t('irrigation.consumption.offline')
      : status === 'error'
        ? t('irrigation.consumption.historyUnavailable')
        : t('irrigation.consumption.connectMeter');
  const description = status === 'insufficient'
    ? t('irrigation.consumption.insufficientDescription')
    : status === 'empty'
      ? t('irrigation.consumption.emptyDescription')
      : t('irrigation.consumption.retryDescription');
  return (
    <div className="irr-usage-empty">
      <Droplets size={24} aria-hidden="true" />
      <b>{title}</b>
      <span>{description}</span>
      {status === 'empty' && onOpenSettings ? (
        <GlassButton variant="pill" className="page-sheet-action is-quiet" onClick={onOpenSettings}>{t('irrigation.consumption.configureMeter')}</GlassButton>
      ) : null}
    </div>
  );
}

export default function IrrigationConsumptionPage({
  period,
  onPeriodChange,
  status,
  totalLiters,
  dailyAverageLiters,
  comparisonPct,
  points,
  zones,
  dataSourceLabel,
  isRefreshing = false,
  isStale = false,
  updatedAt = null,
  isEstimatedBreakdown,
  iconOf,
  onOpenSettings,
  onManageZones,
}: IrrigationConsumptionPageProps) {
  const { locale, t } = useI18n();
  const periodOptions = [
    { value: '7d', label: t('irrigation.consumption.period7') },
    { value: '30d', label: t('irrigation.consumption.period30') },
    { value: '12m', label: t('irrigation.consumption.period12m') },
  ] as const;
  const maxPoint = Math.max(1, ...points.map((point) => point.value)) * 1.12;
  const isInitialLoading = status === 'loading';
  const hasChart = status === 'available' && points.length > 0;
  const updatedLabel = updatedAt ? new Date(updatedAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) : null;
  const comparison = comparisonPct === null
    ? null
    : comparisonPct <= 0
      ? t('irrigation.consumption.lessThan', { pct: Math.abs(comparisonPct) })
      : t('irrigation.consumption.moreThan', { pct: comparisonPct });
  const maxZone = Math.max(1, ...zones.map((zone) => zone.liters ?? 0));
  const statusLine = isRefreshing
    ? t('irrigation.consumption.updatingBackground')
    : isStale
      ? t('irrigation.consumption.latest', { time: updatedLabel ? ` · ${updatedLabel}` : '' })
      : dataSourceLabel;

  return (
    <div className="irr-usage">
      <div className="irr-usage-period">
        <span className="irr-usage-status" role="status">
          {isRefreshing ? <GlassLoader size="sm" /> : null}
          {statusLine}
        </span>
        <GlassSegmented value={period} onChange={onPeriodChange} options={periodOptions} ariaLabel={t('irrigation.consumption.periodA11y')} className="irr-usage-segmented" />
      </div>

      <div className="irr-usage-grid">
        <section className="irr-usage-panel page-glass" aria-label={t('irrigation.usage.water')}>
          {isInitialLoading ? (
            <GlassSkeleton shape="rows" count={1} label={t('irrigation.consumption.loadingValue')} />
          ) : (
            <>
              <p className="irr-usage-big"><b>{formatLiters(totalLiters, locale)}</b><span>{t('irrigation.consumption.liters')}</span></p>
              <p className="irr-usage-line">
                {[comparison, dailyAverageLiters !== null ? t('irrigation.consumption.perDay', { liters: formatLiters(dailyAverageLiters, locale, 1) }) : null].filter(Boolean).join(' · ') || t('irrigation.consumption.selectPeriod')}
              </p>
            </>
          )}
          {hasChart ? (
            <div className="irr-usage-chart" role="img" aria-label={t('irrigation.consumption.chartA11y')}>
              {points.map((point, index) => (
                <div key={point.key} className="irr-usage-bar" title={`${point.label}: ${formatLiters(point.value, locale, 1)} L`}>
                  <span className="irr-usage-bar-track">
                    <i className={index === points.length - 1 ? 'is-last' : undefined} style={{ height: `${Math.max(3, (point.value / maxPoint) * 100)}%` }} />
                  </span>
                  <small>{point.label}</small>
                </div>
              ))}
            </div>
          ) : (
            <EmptyConsumption status={status} onOpenSettings={onOpenSettings} />
          )}
        </section>

        <section className="irr-usage-panel page-glass" aria-labelledby="irr-usage-zones">
          <h2 id="irr-usage-zones" className="irr-usage-title">{t('irrigation.consumption.perZone')}</h2>
          {zones.length ? zones.map((zone) => {
            const Icon = iconOf?.(zone.id) ?? Sprout;
            const width = zone.liters === null ? zone.share : (zone.liters / maxZone) * 100;
            return (
              <div key={zone.id} className="irr-usage-zone">
                <Icon size={18} aria-hidden="true" />
                <span className="irr-usage-zone-name">
                  <b>{zone.name}</b>
                  <span className="irr-usage-zone-track"><i style={{ width: `${Math.max(width > 0 ? 3 : 0, width)}%` }} /></span>
                </span>
                <span className="irr-usage-zone-value">{zone.liters === null ? `${zone.share}%` : `${formatLiters(zone.liters, locale)} L`}</span>
              </div>
            );
          }) : (
            <div className="irr-usage-empty">
              <Sprout size={24} aria-hidden="true" />
              <b>{t('irrigation.consumption.configureZones')}</b>
              <span>{t('irrigation.consumption.breakdownHere')}</span>
              {onManageZones ? <GlassButton variant="pill" className="page-sheet-action is-quiet" onClick={onManageZones}>{t('irrigation.consumption.configureZones')}</GlassButton> : null}
            </div>
          )}
          {isEstimatedBreakdown && zones.length ? <p className="irr-usage-foot">{t('irrigation.consumption.estimateNote')}</p> : null}
        </section>
      </div>

      <GlassList footer={onOpenSettings ? undefined : t('irrigation.consumption.adminOnly')}>
        <GlassListRow title={t('irrigation.consumption.sources')} note={dataSourceLabel} icon={<Settings2 size={17} />} iconShape="square" tone="irrigation"
          opens={Boolean(onOpenSettings)} disabled={!onOpenSettings} onPress={onOpenSettings} />
      </GlassList>
    </div>
  );
}

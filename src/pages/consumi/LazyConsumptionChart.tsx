import { lazy, Suspense, type ReactNode } from 'react';
import { LazyLoadErrorBoundary } from '../../components/common/LazyLoadBoundary';
import { useI18n } from '../../i18n/I18nProvider';
import { useConsumptionCopy } from '../../i18n/consumptionCopy';
import { GlassSkeleton } from '../../components/ui/GlassSkeleton';
import type * as ChartModule from './consumptionCharts';
import './lazyConsumptionChart.css';

/*
 * Where a Water or Gas chart goes: the space the card already reserves holds
 * the outline of the chart while the charts load, and the reload offer of the
 * other on-demand screens if they cannot (browsers keep a failed import
 * failed), so the rest of the page never waits for the chart library or
 * breaks with it. Consumption fetches the charts when a Water or Gas card is
 * pointed at, touched or focused (preloadConsumptionCharts), never on its own:
 * Consumption and Energy start without the chart library.
 */

type Charts = typeof ChartModule;
type Render = (charts: Charts) => ReactNode;
export type ChartOutline = 'bars' | 'ring' | 'line';

const loadConsumptionCharts = () => import('./consumptionCharts');

/** Fetch the charts before a detail asks for them; a failure is left to the detail. */
export function preloadConsumptionCharts() {
  void loadConsumptionCharts().catch(() => undefined);
}

const LoadedChart = lazy(() => loadConsumptionCharts().then((charts) => ({
  default: ({ render }: { render: Render }) => <div className="lcc-enter">{render(charts)}</div>,
})));

export function LazyConsumptionChart({
  children,
  outline = 'bars',
  onReload = () => window.location.reload(),
}: {
  children: Render;
  /** The shape the chart will have, drawn while it loads. */
  outline?: ChartOutline;
  onReload?: () => void;
}) {
  const { t } = useI18n();
  const { c } = useConsumptionCopy();

  return (
    <LazyLoadErrorBoundary
      failure={(
        <div
          role="alert"
          className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-2xl border border-[color:var(--ui-border)] px-4 text-center text-sm text-[color:var(--ui-text-secondary)]"
        >
          <p>{c('Grafico non caricato')}</p>
          <button
            type="button"
            onClick={onReload}
            className="glass-button inline-flex min-h-11 items-center justify-center rounded-full px-5 text-sm font-semibold"
          >
            {t('route.loadError.reload')}
          </button>
        </div>
      )}
    >
      <Suspense
        fallback={(
          <GlassSkeleton shape="chart" chartOutline={outline} className="lcc-skeleton" label={c('Caricamento del grafico…')} />
        )}
      >
        <LoadedChart render={children} />
      </Suspense>
    </LazyLoadErrorBoundary>
  );
}

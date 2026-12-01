import clsx from 'clsx';
import { useI18n } from '../../i18n/I18nProvider';
import './pageKit.css';
import './glassSkeleton.css';

/**
 * - `rows`: the rows of a grouped list, each with its square icon (GlassList);
 * - `tiles`: the tiles of a page (page-tiles);
 * - `chart`: a chart with bars, a line or a ring;
 * - `card`: a card, as tall as the place it waits in.
 */
export type GlassSkeletonShape = 'rows' | 'tiles' | 'chart' | 'card';

export type GlassSkeletonProps = {
  shape: GlassSkeletonShape;
  /** Keep the outline of a line or ring chart while its data arrives. */
  chartOutline?: 'bars' | 'ring' | 'line';
  /** How many rows or tiles: 3 rows, 4 tiles by default. */
  count?: number;
  /** The name for the screen reader; "Caricamento" by default. Never shown. */
  label?: string;
  className?: string;
};

const CHART_BARS = [46, 72, 58, 88, 64, 40, 76];

/**
 * What waits inside a page, a panel or a sheet (REGOLE-app.md §10): the shape of the content in grey,
 * slowly pulsing; still with "Riduci movimento". Never the rings of a page.
 */
export function GlassSkeleton({ shape, chartOutline = 'bars', count, label, className }: GlassSkeletonProps) {
  const { t } = useI18n();
  const name = label ?? t('common.loading');
  const common = {
    role: 'status' as const,
    'aria-label': name,
    'aria-busy': true,
    'data-shape': shape,
  };

  if (shape === 'rows') {
    return (
      <div {...common} className={clsx('glass-skeleton glass-skeleton-list', className)}>
        {Array.from({ length: count ?? 3 }, (_, index) => (
          <span key={index} className="glass-skeleton-row" aria-hidden="true">
            <span className="glass-skeleton-bone glass-skeleton-icon" />
            <span className="glass-skeleton-lines">
              <span className="glass-skeleton-bone glass-skeleton-line" />
              <span className="glass-skeleton-bone glass-skeleton-line is-short" />
            </span>
          </span>
        ))}
      </div>
    );
  }

  if (shape === 'tiles') {
    return (
      <div {...common} className={clsx('glass-skeleton page-tiles', className)}>
        {Array.from({ length: count ?? 4 }, (_, index) => (
          <span key={index} className="glass-skeleton-bone glass-skeleton-tile" aria-hidden="true" />
        ))}
      </div>
    );
  }

  if (shape === 'chart') {
    return (
      <div {...common} data-outline={chartOutline} className={clsx('glass-skeleton glass-skeleton-chart', className)}>
        {chartOutline === 'ring' ? (
          <span className="glass-skeleton-bone glass-skeleton-chart-ring" aria-hidden="true" />
        ) : chartOutline === 'line' ? (
          <svg className="glass-skeleton-chart-line" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
            <path d="M2 30 C 14 24, 20 12, 32 16 S 50 32, 62 22 S 82 6, 98 12" vectorEffect="non-scaling-stroke" />
          </svg>
        ) : CHART_BARS.map((height, index) => (
          <span key={index} className="glass-skeleton-bone glass-skeleton-bar" style={{ height: `${height}%` }} aria-hidden="true" />
        ))}
      </div>
    );
  }

  return <div {...common} className={clsx('glass-skeleton glass-skeleton-bone glass-skeleton-card', className)} />;
}

export default GlassSkeleton;

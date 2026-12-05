import { Lightbulb, PencilLine } from 'lucide-react';
import { GlassButton } from '../ui/GlassButton';
import { GlassSheet } from '../ui/GlassSheet';
import DeferredGlassLoader from '../ui/DeferredGlassLoader';
import { GlassSkeleton } from '../ui/GlassSkeleton';
import { PanelHero } from '../devices/panels/shell/PanelHero';
import { PanelSheet } from '../devices/panels/shell/PanelSheet';
import { PanelShell } from '../devices/panels/shell/PanelShell';
import { useI18n } from '../../i18n/I18nProvider';

export const DASHBOARD_SIDEBAR_WIDTH_CLASS =
  'w-[clamp(17.5rem,46vw,22.5rem)] md:w-[clamp(18rem,34vw,24rem)] lg:w-[clamp(18rem,28vw,23rem)] xl:w-[clamp(18.5rem,25vw,24rem)] h-full min-h-0 shrink-0';

type DashboardSidebarPlaceholderProps = {
  /** Below 1024 px: no column; a device that is opening shows its skeleton in a sheet (phone) or a window (tablet). */
  isCompactViewport: boolean;
  /** Between 768 and 1023 px the panel opens as a window in the middle (dashboard-modifica.html). */
  presentation?: 'sheet' | 'window';
  loading?: boolean;
  title?: string;
  onClose?: () => void;
};

export function DashboardSidebarSkeleton() {
  const { t } = useI18n();
  return (
    <aside className="context-sidebar relative h-full min-h-0 w-full shrink-0 overflow-hidden">
      <div className="dv-panel-frame h-full">
        <PanelShell
          header={<GlassSkeleton shape="rows" count={1} label={t('home.sidebar.opening')} />}
          hero={
            <PanelHero>
              <GlassSkeleton shape="card" className="panel-hero-empty" label={t('home.sidebar.opening')} />
            </PanelHero>
          }
        />
      </div>
    </aside>
  );
}

/**
 * The column with nothing selected while the Dashboard is being edited (dashboard-modifica.html):
 * where the options of a card or a section appear, and the way to add one.
 */
export function DashboardEditEmptyState({ onAdd }: { onAdd?: () => void }) {
  const { t } = useI18n();
  return (
    <div className="dashboard-edit-empty flex h-full min-h-0 flex-1 flex-col items-center justify-center gap-2.5 p-6 text-center">
      <span className="mb-1 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[color:var(--ui-fill-tertiary)] text-[color:var(--ui-text-secondary)]">
        <PencilLine size={22} aria-hidden="true" />
      </span>
      <p className="m-0 text-[17px] font-semibold text-[color:var(--ui-text-primary)]">{t('home.sidebar.empty')}</p>
      <p className="m-0 max-w-[16rem] text-sm text-[color:var(--ui-text-secondary)]">{t('home.sidebar.editEmptyDescription')}</p>
      {onAdd ? (
        <GlassButton variant="soft" className="mt-1.5 w-full max-w-[15rem] text-[color:var(--ui-accent)]" onClick={onAdd}>
          {t('home.sidebar.addCard')}
        </GlassButton>
      ) : null}
    </div>
  );
}

export function DashboardSidebarPlaceholder({
  isCompactViewport,
  presentation = 'sheet',
  loading = false,
  title,
  onClose,
}: DashboardSidebarPlaceholderProps) {
  const { t } = useI18n();
  if (isCompactViewport) {
    if (loading && title && onClose && presentation === 'window') {
      return (
        <GlassSheet layout="window" isOpen title={title} onClose={onClose}>
          <DashboardSidebarSkeleton />
        </GlassSheet>
      );
    }
    if (loading && title && onClose) {
      return (
        <PanelSheet isOpen title={title} onClose={onClose}>
          <DashboardSidebarSkeleton />
        </PanelSheet>
      );
    }
    return loading ? (
      <DeferredGlassLoader
        label={t('home.sidebar.opening')}
        overlay
      />
    ) : null;
  }

  return (
    <div
      className={`liquid-glass-panel ${DASHBOARD_SIDEBAR_WIDTH_CLASS} overflow-hidden`}
      aria-busy={loading || undefined}
    >
      {loading ? (
        <DashboardSidebarSkeleton />
      ) : (
        <aside className="context-sidebar relative h-full min-h-0 w-full shrink-0 overflow-hidden">
          <div className="context-content-surface flex h-full min-h-0 items-center justify-center rounded-[2rem] p-8 text-center">
            <div>
              <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-[color:var(--ui-border)] bg-[color:var(--ui-fill-tertiary)] text-[color:var(--ui-text-secondary)]">
                <Lightbulb size={22} />
              </span>
              <p className="text-lg font-semibold text-[color:var(--ui-text-primary)]">
                {t('home.sidebar.empty')}
              </p>
              <p className="mt-2 text-sm text-[color:var(--ui-text-secondary)]">
                {t('home.sidebar.emptyDescription')}
              </p>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}

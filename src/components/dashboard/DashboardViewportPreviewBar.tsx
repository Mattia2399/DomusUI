import { Fragment, type ReactNode } from 'react';
import { Monitor, Scan, Smartphone, Tablet } from 'lucide-react';
import type { DashboardGridBreakpoint } from '../../types/widgetTypeLayout';
import GlassSegmentSelect, { type GlassSegmentOption } from '../ui/GlassSegmentSelect';
import { DASHBOARD_VIEWPORT_PREVIEW_MODES, type DashboardViewportPreviewMode } from './dashboardViewport';
import { useI18n } from '../../i18n/I18nProvider';

const PREVIEW_ICONS = {
  auto: Scan,
  desktop: Monitor,
  tablet: Tablet,
  compact: Tablet,
  mobile: Smartphone,
} as const;

type DashboardViewportPreviewBarProps = {
  previewMode: DashboardViewportPreviewMode;
  canvasBreakpoint: DashboardGridBreakpoint;
  onPreviewModeChange: (mode: DashboardViewportPreviewMode) => void;
  availableModes?: readonly DashboardViewportPreviewMode[];
  primaryAction?: ReactNode;
  desktopActions?: ReactNode;
};

export function DashboardViewportPreviewBar({
  previewMode,
  canvasBreakpoint,
  onPreviewModeChange,
  availableModes,
  primaryAction,
  desktopActions,
}: DashboardViewportPreviewBarProps) {
  const { t } = useI18n();
  const options: readonly GlassSegmentOption<DashboardViewportPreviewMode>[] = DASHBOARD_VIEWPORT_PREVIEW_MODES.map((mode) => ({
    value: mode,
    label: t(`home.preview.${mode}`),
    ariaLabel: t(`home.preview.${mode}Aria`),
    title: t(`home.preview.${mode}Title`),
  }));
  const previewOptions = availableModes
    ? options.filter((option) => availableModes.includes(option.value))
    : options;

  return (
    <div
      className="liquid-glass-navigation flex max-w-[calc(100vw-1rem)] items-center gap-1.5 overflow-visible rounded-[1.4rem] p-1.5 shadow-2xl sm:gap-2 sm:rounded-full"
      role="toolbar"
      aria-label={t('home.preview.toolbar')}
    >
      <GlassSegmentSelect
        ariaLabel={t('home.preview.size')}
        options={previewOptions}
        value={previewMode}
        onChange={onPreviewModeChange}
        minOptionWidth="2.25rem"
        className="shrink-0"
        optionClassName="!h-9 !px-2 sm:!px-2.5"
        renderOption={(option) => {
          const Icon = PREVIEW_ICONS[option.value];
          return (
            <span className="flex min-w-0 items-center justify-center gap-1.5">
              <Icon
                className={`h-3.5 w-3.5 shrink-0 ${option.value === 'compact' ? 'rotate-90' : ''}`}
                aria-hidden
              />
              <span className="hidden sm:inline">{option.label}</span>
            </span>
          );
        }}
      />

      <span
        className="liquid-glass-control flex h-9 shrink-0 items-center rounded-full px-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[color:var(--ui-text-secondary)]"
        aria-label={t('home.preview.breakpointAria', { breakpoint: canvasBreakpoint.toUpperCase() })}
        title={t('home.preview.breakpointTitle')}
      >
        <span className="hidden sm:inline">{t('home.preview.view')}&nbsp;</span>
        <strong className="text-[color:var(--ui-text-primary)]">{canvasBreakpoint.toUpperCase()}</strong>
      </span>

      {([
        [primaryAction, 'h-5 w-px shrink-0 bg-[color:var(--ui-separator)]', 'flex min-w-0 items-center'],
        [desktopActions, 'hidden h-5 w-px shrink-0 bg-[color:var(--ui-separator)] lg:block', 'hidden min-w-0 items-center lg:flex'],
      ] as const).map(([action, separatorClass, wrapperClass], index) => action ? (
        <Fragment key={index}>
          <span aria-hidden className={separatorClass} />
          <div className={wrapperClass}>{action}</div>
        </Fragment>
      ) : null)}
    </div>
  );
}

export default DashboardViewportPreviewBar;

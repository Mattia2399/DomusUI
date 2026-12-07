import { ChevronDown, Monitor, Plus, Redo2, Smartphone, Tablet, Undo2 } from 'lucide-react';
import type { DashboardArrangement } from '../dashboard/dashboardArrangement';
import { useI18n } from '../../i18n/I18nProvider';
import { GlassLoader } from './GlassLoader';
import { PageHeader, PageHeaderButton, PageHeaderChip, PageHeaderMenu, PageHeaderPair } from './PageHeader';
import './glassEditBar.css';

/*
 * The header of a page being edited (docs/design/modifica/dashboard-modifica.html): the same row as
 * every PageHeader, with "Modifica" as the title and "Tocca una card per cambiarla" under it.
 * Tools at the right, as many as the screen allows (REGOLE-app.md §2, at most two on a phone):
 * - phone: "+" and Fine (Undo and Redo are in the pill at the bottom);
 * - tablet: Undo and Redo in one capsule, "+" and Fine;
 * - desktop: also the preview menu "Questo schermo / Tablet / Telefono".
 * Under the title, before the hint, the chip "Libera" or "Compatta" opens how the cards are arranged.
 */

export type GlassEditBarPreview = 'auto' | 'tablet' | 'mobile';

export type GlassEditBarProps = {
  size: 'phone' | 'tablet' | 'desktop';
  history: { canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void };
  /** Only on a desktop: how the cards are laid out while editing. */
  preview?: { value: GlassEditBarPreview; onChange: (value: GlassEditBarPreview) => void };
  /** The chip of how the cards are arranged ("Libera" / "Compatta"), under the title. */
  arrangement?: { value: DashboardArrangement; onOpen: () => void; open?: boolean };
  /** What to do now, when the page knows better than the size (a card is chosen). */
  hint?: string;
  /** Fine is saving. */
  busy?: boolean;
  onAdd: () => void;
  onDone: () => void;
  className?: string;
};

export function GlassEditBar({ size, history, preview, arrangement, hint, busy = false, onAdd, onDone, className }: GlassEditBarProps) {
  const { t } = useI18n();
  const previewing = size === 'desktop' && preview && preview.value !== 'auto';
  const detail = previewing
    ? t(preview.value === 'mobile' ? 'dashboard.edit.previewNote.mobile' : 'dashboard.edit.previewNote.tablet')
    : hint ?? t(!arrangement || size === 'desktop' ? 'dashboard.edit.hint' : size === 'phone' ? 'dashboard.edit.hint.short' : 'dashboard.edit.hint.choose');
  const arrangementName = arrangement
    ? t(arrangement.value === 'compact' ? 'builder.arrangement.compact' : 'builder.arrangement.free')
    : '';
  return (
    <PageHeader
      className={['glass-edit-bar', `is-${size}`, className].filter(Boolean).join(' ')}
      headingLevel={2}
      title={t('dashboard.edit.title')}
      detail={arrangement ? (
        <span className="glass-edit-bar-subrow">
          <PageHeaderChip
            className="glass-edit-bar-arrangement"
            icon={<ArrangementIcon arrangement={arrangement.value} />}
            trailingIcon={<ChevronDown />}
            label={t('builder.arrangement.chip', { name: arrangementName })}
            aria-haspopup="dialog"
            aria-expanded={arrangement.open ?? false}
            onClick={arrangement.onOpen}
          >
            {arrangementName}
          </PageHeaderChip>
          <span className="glass-edit-bar-hint">{detail}</span>
        </span>
      ) : detail}
      tools={
        <>
          {size === 'phone' ? null : (
            <PageHeaderPair
              label={t('dashboard.history')}
              first={{ label: t('common.undo'), icon: <Undo2 />, disabled: !history.canUndo, onClick: history.onUndo }}
              second={{ label: t('common.redo'), icon: <Redo2 />, disabled: !history.canRedo, onClick: history.onRedo }}
            />
          )}
          {size === 'desktop' && preview ? (
            <PageHeaderMenu<GlassEditBarPreview>
              label={t('dashboard.edit.preview')}
              value={preview.value}
              onChange={preview.onChange}
              options={[
                { value: 'auto', label: t('dashboard.edit.preview.auto'), icon: <Monitor /> },
                { value: 'tablet', label: t('dashboard.edit.preview.tablet'), icon: <Tablet /> },
                { value: 'mobile', label: t('dashboard.edit.preview.mobile'), icon: <Smartphone /> },
              ]}
            />
          ) : null}
          <PageHeaderButton label={t('dashboard.edit.add')} icon={<Plus />} onClick={onAdd} />
          <PageHeaderChip
            pressed
            disabled={busy}
            icon={busy ? <GlassLoader size="sm" /> : undefined}
            onClick={onDone}
          >
            {t('navigation.edit.exit')}
          </PageHeaderChip>
        </>
      }
    />
  );
}

/** The icon of the chip: four squares, one dashed (Libera) or going up (Compatta). */
function ArrangementIcon({ arrangement }: { arrangement: DashboardArrangement }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="8" height="8" rx="2" />
      <rect x="3" y="13" width="8" height="8" rx="2" />
      {arrangement === 'free' ? (
        <>
          <rect x="13" y="13" width="8" height="8" rx="2" />
          <path d="M14 4h6v6" strokeDasharray="2 2" />
        </>
      ) : (
        <>
          <rect x="13" y="3" width="8" height="8" rx="2" />
          <path d="M17 21v-7m-3 3 3-3 3 3" />
        </>
      )}
    </svg>
  );
}

export default GlassEditBar;

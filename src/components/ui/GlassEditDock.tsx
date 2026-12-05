import React from 'react';
import { Redo2, TriangleAlert, Undo2 } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { GlassConfirmDialog } from './GlassConfirmDialog';
import './glassEditDock.css';

/*
 * The floating pill at the bottom of a page being edited (docs/design/modifica/dashboard-modifica.html):
 * it appears after the first change and says how many there are, with "Annulla tutto". On a phone,
 * where the header has room for two tools only, it also holds Undo and Redo.
 * "Annulla tutto" asks first; the page then goes back to how it was when editing began.
 */

export type GlassEditDockHistory = {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
};

export type GlassEditDockProps = {
  /** How many changes can be undone; at least one is said while the pill is shown. */
  count: number;
  /** Undo and Redo in the pill: only on a phone. */
  history?: GlassEditDockHistory;
  /** False while nothing changed: the pill then holds only the notice, and Redo when there is one. */
  hasChanges?: boolean;
  /** Something to know, in orange, as a newer version waiting in Home Assistant. */
  notice?: { label: string; ariaLabel?: string; onPress: () => void };
  onDiscard: () => void;
};

export function GlassEditDock({ count, history, hasChanges = true, notice, onDiscard }: GlassEditDockProps) {
  const { t } = useI18n();
  const [asking, setAsking] = React.useState(false);
  const changes = Math.max(1, count);
  const changesLabel = changes === 1
    ? t('dashboard.edit.changes.one')
    : t('dashboard.edit.changes.many', { count: changes });
  return (
    <div className="glass-edit-dock-anchor">
      <div className="glass-edit-dock liquid-glass-navigation" role="toolbar" aria-label={t('dashboard.history')}>
        {history && (hasChanges || history.canRedo) ? (
          <>
            <button
              type="button"
              className="glass-edit-dock-icon"
              aria-label={t('common.undo')}
              title={t('dashboard.undo.title')}
              disabled={!history.canUndo}
              onClick={history.onUndo}
            >
              <Undo2 aria-hidden="true" />
            </button>
            <button
              type="button"
              className="glass-edit-dock-icon"
              aria-label={t('common.redo')}
              title={t('dashboard.redo.title')}
              disabled={!history.canRedo}
              onClick={history.onRedo}
            >
              <Redo2 aria-hidden="true" />
            </button>
            <span className="glass-edit-dock-separator" aria-hidden="true" />
          </>
        ) : null}
        {hasChanges ? (
          <span className="glass-edit-dock-count" role="status" aria-live="polite">
            {changesLabel}
          </span>
        ) : null}
        {notice ? (
          <button type="button" className="glass-edit-dock-notice" aria-label={notice.ariaLabel} onClick={notice.onPress}>
            <TriangleAlert aria-hidden="true" />
            <span>{notice.label}</span>
          </button>
        ) : null}
        {hasChanges ? (
          <button type="button" className="glass-edit-dock-discard" onClick={() => setAsking(true)}>
            {t('dashboard.edit.discardAll')}
          </button>
        ) : null}
      </div>
      <GlassConfirmDialog
        isOpen={asking}
        onClose={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          onDiscard();
        }}
        title={changes === 1
          ? t('dashboard.edit.discardTitle.one')
          : t('dashboard.edit.discardTitle.many', { count: changes })}
        description={t('dashboard.edit.discardDescription')}
        confirmLabel={t('dashboard.edit.discardConfirm')}
        cancelLabel={t('dashboard.edit.keepEditing')}
        confirmTone="danger"
        zIndex={240}
      />
    </div>
  );
}

export default GlassEditDock;

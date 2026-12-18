import React from 'react';
import { Copy, Redo2, SlidersHorizontal, Trash2, TriangleAlert, Undo2, X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { GlassConfirmDialog } from './GlassConfirmDialog';
import './glassEditDock.css';

/*
 * The floating pill at the bottom of a page being edited (docs/design/modifica/dashboard-modifica.html):
 * it appears after the first change and says how many there are, with "Annulla tutto". It also holds
 * Undo and Redo, on every screen (15/12/2026: the header keeps one row on a tablet and a desktop).
 * "Annulla tutto" asks first; the page then goes back to how it was when editing began.
 * While a card is chosen on a phone or a tablet (06/12) the pill becomes the bar of that card: its name
 * and three icons, Duplica, Opzioni (its panel) and the bin, which turns red and asks with a second touch.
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
  /** Undo and Redo in the pill. */
  history?: GlassEditDockHistory;
  /** False while nothing changed: the pill then holds only the notice, and Redo when there is one. */
  hasChanges?: boolean;
  /** Something to know, in orange, as a newer version waiting in Home Assistant. */
  notice?: { label: string; ariaLabel?: string; onPress: () => void };
  onDiscard: () => void;
  /** The card chosen on a phone or a tablet: the pill shows it instead of the changes. */
  selection?: GlassEditDockSelection;
  /** Cards chosen with their dot for a new group (raggruppa.html): on every screen, before the rest. */
  pick?: GlassEditDockPick;
};

export type GlassEditDockPick = {
  /** "3 card". */
  label: string;
  ariaLabel: string;
  cancelLabel: string;
  actionLabel: string;
  /** From two cards. */
  canAct: boolean;
  onAct: () => void;
  onCancel: () => void;
};

export type GlassEditDockSelection = {
  id: string;
  name: string;
  onOptions: () => void;
  /** Without it there is no copy (a section). */
  onDuplicate?: () => void;
  /** Without it there is no bin (a section is taken away from its panel). */
  onRemove?: () => void;
};

export function GlassEditDock({ count, history, hasChanges = true, notice, onDiscard, selection, pick }: GlassEditDockProps) {
  const { t } = useI18n();
  const [asking, setAsking] = React.useState(false);
  // The bin asks with a second touch, as "Togli la card dalla Dashboard" in the panel; another card asks again.
  const [removeAsked, setRemoveAsked] = React.useState<string | null>(null);
  const changes = Math.max(1, count);
  const changesLabel = changes === 1
    ? t('dashboard.edit.changes.one')
    : t('dashboard.edit.changes.many', { count: changes });
  if (pick) {
    return (
      <div className="glass-edit-dock-anchor">
        <div className="glass-edit-dock is-pick liquid-glass-navigation" role="toolbar" aria-label={pick.ariaLabel}>
          <button type="button" className="glass-edit-dock-icon" aria-label={pick.cancelLabel} title={pick.cancelLabel} onClick={pick.onCancel}>
            <X aria-hidden="true" />
          </button>
          <span className="glass-edit-dock-name" role="status" aria-live="polite">{pick.label}</span>
          <button type="button" className="glass-edit-dock-act" disabled={!pick.canAct} onClick={pick.onAct}>
            {pick.actionLabel}
          </button>
        </div>
      </div>
    );
  }
  if (selection) {
    const asked = removeAsked === selection.id;
    return (
      <div className="glass-edit-dock-anchor">
        <div className="glass-edit-dock is-selection liquid-glass-navigation" role="toolbar" aria-label={selection.name}>
          {history && (history.canUndo || history.canRedo) ? (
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
              {/* Redo only while there is a step to redo: the name of the card keeps its room. */}
              {history.canRedo ? (
                <button
                  type="button"
                  className="glass-edit-dock-icon"
                  aria-label={t('common.redo')}
                  title={t('dashboard.redo.title')}
                  onClick={history.onRedo}
                >
                  <Redo2 aria-hidden="true" />
                </button>
              ) : null}
              <span className="glass-edit-dock-separator" aria-hidden="true" />
            </>
          ) : null}
          <span className="glass-edit-dock-name">{selection.name}</span>
          {selection.onDuplicate ? (
            <button
              type="button"
              className="glass-edit-dock-icon"
              aria-label={t('dashboard.edit.selection.duplicate', { name: selection.name })}
              title={t('dashboard.edit.selection.duplicateTitle')}
              onClick={() => {
                setRemoveAsked(null);
                selection.onDuplicate?.();
              }}
            >
              <Copy aria-hidden="true" />
            </button>
          ) : null}
          <button
            type="button"
            className="glass-edit-dock-icon glass-edit-dock-options"
            aria-label={t('dashboard.edit.selection.options', { name: selection.name })}
            title={t('dashboard.edit.selection.optionsTitle')}
            onClick={selection.onOptions}
          >
            <SlidersHorizontal aria-hidden="true" />
          </button>
          {selection.onRemove ? (
            <button
              type="button"
              className={asked ? 'glass-edit-dock-icon glass-edit-dock-remove is-asking' : 'glass-edit-dock-icon glass-edit-dock-remove'}
              aria-label={t(asked ? 'dashboard.edit.selection.removeConfirm' : 'dashboard.edit.selection.remove', { name: selection.name })}
              title={t(asked ? 'dashboard.edit.selection.removeConfirmTitle' : 'dashboard.edit.selection.removeTitle')}
              onClick={() => {
                if (!asked) {
                  setRemoveAsked(selection.id);
                  return;
                }
                setRemoveAsked(null);
                selection.onRemove?.();
              }}
            >
              <Trash2 aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>
    );
  }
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

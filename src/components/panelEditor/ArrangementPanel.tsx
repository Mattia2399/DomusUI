import React from 'react';
import { Check, X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { GlassButton } from '../ui/GlassButton';
import { choiceFromKey } from '../ui/glassChoice';
import type { DashboardArrangement } from '../dashboard/dashboardArrangement';
import './panelEditor.css';

/*
 * "Disposizione delle card" (docs/design/modifica/dashboard-modifica.html): opened by the chip under the
 * title "Modifica", in the same surface as the panel of a card (sheet, window or column). Two choices,
 * each with a small drawing of what it does: Libera leaves the empty spaces, Compatta moves the cards up.
 */

const ORDER: readonly DashboardArrangement[] = ['free', 'compact'];
const COPY = {
  free: { name: 'builder.arrangement.free', line: 'builder.arrangement.free.line', detail: 'builder.arrangement.free.detail' },
  compact: { name: 'builder.arrangement.compact', line: 'builder.arrangement.compact.line', detail: 'builder.arrangement.compact.detail' },
} as const;

/** The small drawing of a choice: four cards, with a hole in Libera and a card going up in Compatta. */
export function ArrangementPicture({ arrangement }: { arrangement: DashboardArrangement }) {
  return (
    <svg className={`arrangement-picture is-${arrangement}`} viewBox="0 0 96 64" aria-hidden="true">
      {arrangement === 'free' ? (
        <>
          <rect x="4" y="4" width="40" height="26" rx="6" className="is-card" />
          <rect x="52" y="4" width="40" height="26" rx="6" className="is-gap" />
          <rect x="4" y="34" width="40" height="26" rx="6" className="is-card" />
          <rect x="52" y="34" width="40" height="26" rx="6" className="is-card" />
        </>
      ) : (
        <>
          <rect x="4" y="4" width="40" height="26" rx="6" className="is-card" />
          <rect x="52" y="34" width="40" height="26" rx="6" className="is-card is-rising" />
          <rect x="4" y="34" width="40" height="26" rx="6" className="is-card" />
          <path d="M72 52V40m-5 5 5-5 5 5" className="is-arrow is-rising" />
        </>
      )}
    </svg>
  );
}

export type ArrangementPanelProps = {
  value: DashboardArrangement;
  onChange: (next: DashboardArrangement) => void;
  onClose: () => void;
  /** In the sheet of a phone or the window of a tablet; the column otherwise. */
  compact?: boolean;
};

export default function ArrangementPanel({ value, onChange, onClose, compact = false }: ArrangementPanelProps) {
  const { t } = useI18n();
  const refs = React.useRef<Partial<Record<DashboardArrangement, HTMLButtonElement | null>>>({});
  const choose = (next: DashboardArrangement) => {
    if (next === value) onClose();
    else onChange(next);
  };
  return (
    <div className={`panel-editor ${compact ? 'is-sheet' : 'is-column'}`} data-testid="arrangement-panel">
      <header className="panel-editor-head">
        <span>
          <span>{t('builder.arrangement.while')}</span>
          <h3>{t('builder.editMode')}</h3>
        </span>
        <GlassButton variant="soft" className="panel-editor-back is-round" aria-label={t('home.add.close')} onClick={onClose}>
          <X size={18} strokeWidth={2.4} aria-hidden="true" />
        </GlassButton>
      </header>
      <div className="panel-editor-scroll">
        <div className="panel-editor-tab">
          <div className="arrangement-options" role="radiogroup" aria-label={t('builder.editMode')}>
            {ORDER.map((arrangement) => {
              const on = arrangement === value;
              return (
                <button
                  key={arrangement}
                  ref={(node) => { refs.current[arrangement] = node; }}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  tabIndex={on ? 0 : -1}
                  className={on ? 'arrangement-option is-on' : 'arrangement-option'}
                  onClick={() => choose(arrangement)}
                  onKeyDown={(event) => {
                    const next = choiceFromKey(event.key, ORDER, value);
                    if (!next) return;
                    event.preventDefault();
                    refs.current[next]?.focus();
                  }}
                >
                  <ArrangementPicture arrangement={arrangement} />
                  <span className="arrangement-option-text">
                    <b>{t(COPY[arrangement].name)}</b>
                    <span>{t(COPY[arrangement].line)}</span>
                    <small>{t(COPY[arrangement].detail)}</small>
                  </span>
                  <span className="arrangement-option-check" aria-hidden="true">
                    {on ? <Check size={20} strokeWidth={2.6} /> : null}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="panel-editor-note">{t('builder.arrangement.note')}</p>
        </div>
      </div>
    </div>
  );
}

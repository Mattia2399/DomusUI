import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { GlassListRow, type GlassListTone } from './GlassListRow';
import './pageKit.css';
import './glassNotice.css';

export type GlassNoticeProps = {
  icon: ReactNode;
  tone: GlassListTone;
  title: ReactNode;
  note?: ReactNode;
  /** The one thing to do: the small pill at the right ("Ricarica"). */
  action?: { label: string; onPress: () => void; ariaLabel?: string };
  /** Hides it; without it the notice stays. */
  onDismiss?: () => void;
  dismissLabel?: string;
  /**
   * `inline`: in the flow of a page, at the top of the Dashboard (the Centro Attenzione), not over every page.
   * Default `over`: fixed at the top in the middle.
   */
  placement?: 'over' | 'inline';
  /** The whole row opens something; the pill of `action` is then only drawn, and says what it does ("Vedi"). */
  onPress?: () => void;
  /** Spoken name of the row with onPress. */
  pressLabel?: string;
  /**
   * `card` (default): the full surface of the cards. `bar`: the glass of the navigation bar of the phone
   * (liquid-glass-navigation), for a notice that stands among the commands at the top (the Centro Attenzione).
   */
  surface?: 'card' | 'bar';
};

/**
 * A notice over every page, at the top in the middle, as the notifications of a phone: a block of glass
 * with one row of a grouped list (icon, title, a line under it, the pill of its action) and the X that
 * hides it. For what concerns the whole app, not a page: "Nuova versione pronta · Ricarica".
 */
export function GlassNotice({ icon, tone, title, note, action, onDismiss, dismissLabel, placement = 'over', onPress, pressLabel, surface = 'card' }: GlassNoticeProps) {
  const surfaceClass = surface === 'bar' ? 'is-bar liquid-glass-navigation' : 'page-glass';
  const notice = (
    <section className={`glass-notice ${placement === 'inline' ? 'is-inline ' : ''}${surfaceClass}`} role="status" aria-live="polite">
      {onPress ? (
        <GlassListRow
          title={title}
          note={note}
          icon={icon}
          iconShape="square"
          tone={tone}
          onPress={onPress}
          ariaLabel={pressLabel}
          trailing={action ? <span className="glass-list-row-action" aria-hidden="true">{action.label}</span> : null}
        />
      ) : (
        <GlassListRow title={title} note={note} icon={icon} iconShape="square" tone={tone} action={action} />
      )}
      {onDismiss ? (
        <button type="button" className="glass-notice-close" aria-label={dismissLabel} onClick={onDismiss}>
          <span aria-hidden="true">
            <X size={16} strokeWidth={2.4} />
          </span>
        </button>
      ) : null}
    </section>
  );
  return placement === 'inline' ? notice : <div className="glass-notice-layer">{notice}</div>;
}

export default GlassNotice;

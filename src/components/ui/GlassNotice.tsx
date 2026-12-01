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
};

/**
 * A notice over every page, at the top in the middle, as the notifications of a phone: a block of glass
 * with one row of a grouped list (icon, title, a line under it, the pill of its action) and the X that
 * hides it. For what concerns the whole app, not a page: "Nuova versione pronta · Ricarica".
 */
export function GlassNotice({ icon, tone, title, note, action, onDismiss, dismissLabel }: GlassNoticeProps) {
  return (
    <div className="glass-notice-layer">
      <section className="glass-notice page-glass" role="status" aria-live="polite">
        <GlassListRow title={title} note={note} icon={icon} iconShape="square" tone={tone} action={action} />
        {onDismiss ? (
          <button type="button" className="glass-notice-close" aria-label={dismissLabel} onClick={onDismiss}>
            <span aria-hidden="true">
              <X size={16} strokeWidth={2.4} />
            </span>
          </button>
        ) : null}
      </section>
    </div>
  );
}

export default GlassNotice;

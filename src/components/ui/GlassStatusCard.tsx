import type { ReactNode } from 'react';
import clsx from 'clsx';
import './pageKit.css';
import './glassStatusCard.css';

export type GlassStatusCardProps = {
  /** `ok` green, `off` red, `wait` orange: the dot of the state. */
  tone: 'ok' | 'off' | 'wait';
  title: ReactNode;
  /** A small line under it: where and which version. Only true data. */
  note?: ReactNode;
  className?: string;
};

/**
 * The card of a state at the top of a page: a dot, a word, a small line under it (impostazioni.html
 * "Connessione", .pcard). Read only; the commands are in the rows below.
 */
export function GlassStatusCard({ tone, title, note, className }: GlassStatusCardProps) {
  return (
    <section className={clsx('glass-status-card page-glass', className)} data-tone={tone} role="status">
      <span className="glass-status-card-dot" aria-hidden="true" />
      <b>{title}</b>
      {note ? <span>{note}</span> : null}
    </section>
  );
}

export default GlassStatusCard;

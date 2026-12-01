import type { ReactNode } from 'react';
import clsx from 'clsx';
import type { GlassListTone } from './GlassListRow';
import './pageKit.css';
import './glassInvite.css';

/** One of the squares of a GlassInvite that shows several functions, each in its colour. */
export type GlassInviteMark = { key: string; icon: ReactNode; tone: GlassListTone };

export type GlassInviteProps = {
  title: string;
  text: ReactNode;
  /** One square in the colour of the app (Casa: Domus 3D). */
  icon?: ReactNode;
  /** Or the squares of several functions, one over the other (Consumi: Energia, Acqua, Gas). */
  marks?: readonly GlassInviteMark[];
  /** At the right on a wide page, under the text on a phone: a button or a label. */
  trailing?: ReactNode;
  className?: string;
};

/**
 * A large piece of glass that says what will come to this place of the page, and when.
 * docs/design/app/casa.html ("Qui vedrai la tua casa"), consumi.html ("Qui vedrai quanto consuma la casa").
 */
export function GlassInvite({ title, text, icon, marks, trailing, className }: GlassInviteProps) {
  return (
    <section className={clsx('glass-invite page-glass', className)} aria-label={title}>
      {marks?.length ? (
        <span className="glass-invite-marks" aria-hidden="true">
          {marks.map((mark) => (
            <span key={mark.key} style={{ background: `var(--fn-${mark.tone})`, boxShadow: `0 8px 18px -10px var(--fn-${mark.tone})` }}>
              {mark.icon}
            </span>
          ))}
        </span>
      ) : icon ? (
        <span className="glass-invite-icon" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <div className="glass-invite-text">
        <b>{title}</b>
        <p>{text}</p>
      </div>
      {trailing ? <div className="glass-invite-trailing">{trailing}</div> : null}
    </section>
  );
}

export default GlassInvite;

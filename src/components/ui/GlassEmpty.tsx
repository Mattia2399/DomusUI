import type { CSSProperties, ReactNode } from 'react';
import clsx from 'clsx';
import type { GlassListTone } from './GlassListRow';
import './glassEmpty.css';

/** One of the squares of a GlassEmpty that shows several kinds of things, each in its colour. */
export type GlassEmptyMark = { key: string; icon: ReactNode; tone: GlassListTone };

export type GlassEmptyProps = {
  title: string;
  note?: ReactNode;
  /** The drawing in the square, white on the colour. */
  icon?: ReactNode;
  /** Or several smaller squares side by side (a room: lights, climate, devices). */
  marks?: readonly GlassEmptyMark[];
  /** The colour of a function, as GlassListRow. */
  tone?: GlassListTone;
  /** A colour of its own, over `tone`: var(--ui-success) for "nothing to do". */
  iconColor?: string;
  /** Under the note: the one command that fills the place (a GlassButton). */
  action?: ReactNode;
  /** `panel` inside a sheet; `page` alone in a page, with a larger title and more air. */
  size?: 'panel' | 'page';
  className?: string;
};

const toneColor = (tone: GlassListTone) => (tone === 'warning' ? 'var(--ui-warning)' : tone === 'danger' ? 'var(--ui-danger)' : `var(--fn-${tone})`);

/**
 * Nothing to show here: a coloured square, a title and a note, centred, with no surface around them.
 * docs/design/sezioni/centro-notifiche.html (.empty).
 */
export function GlassEmpty({ title, note, icon, marks, tone = 'tool', iconColor, action, size = 'panel', className }: GlassEmptyProps) {
  return (
    <section className={clsx('glass-empty', size === 'page' && 'is-page', className)} aria-label={title}>
      {marks?.length ? (
        <span className="glass-empty-marks" aria-hidden="true">
          {marks.map((mark) => (
            <span key={mark.key} className="glass-empty-mark" style={{ '--empty-tone': toneColor(mark.tone) } as CSSProperties}>
              {mark.icon}
            </span>
          ))}
        </span>
      ) : icon ? (
        <span className="glass-empty-icon" style={{ '--empty-tone': iconColor ?? toneColor(tone) } as CSSProperties} aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <b className="glass-empty-title">{title}</b>
      {note ? <span className="glass-empty-note">{note}</span> : null}
      {action ? <div className="glass-empty-action">{action}</div> : null}
    </section>
  );
}

export default GlassEmpty;

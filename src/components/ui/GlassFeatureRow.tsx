import type { ReactNode } from 'react';
import clsx from 'clsx';
import { ChevronRight } from 'lucide-react';
import type { GlassListTone } from './GlassListRow';
import './pageKit.css';
import './glassFeatureRow.css';

export type GlassFeatureRowProps = {
  title: ReactNode;
  /** One line: the state of what it opens. */
  status?: ReactNode;
  /** The state asks for a look: it turns to the colour of attention. */
  warn?: boolean;
  icon: ReactNode;
  /** The colour of the square: a function (glassTokens.css --fn-*). */
  tone?: GlassListTone;
  /** Not working yet ("In arrivo"): the square soft, the icon in the colour (docs/design/app/consumi.html .row.soon). */
  soft?: boolean;
  onPress: () => void;
  /**
   * `row`: a large row with › (docs/design/app/casa.html, "Funzioni in pianta: Lista");
   * `tile`: a tile of a grid, the square over the name and the state (casa.html .tile, "Griglia").
   */
  shape?: 'row' | 'tile';
  /** Nothing to do now (a lock Home Assistant does not reach): greyed, not pressable. */
  disabled?: boolean;
  /** Spoken name, when the title and the state are not enough. */
  ariaLabel?: string;
  className?: string;
};

/**
 * A large piece of glass, one per thing it opens: the functions of Casa (docs/design/app/casa.html).
 * The whole piece is one button; nothing interactive inside it.
 */
export function GlassFeatureRow({ title, status, warn = false, icon, tone, soft = false, onPress, shape = 'row', disabled = false, ariaLabel, className }: GlassFeatureRowProps) {
  return (
    <button
      type="button"
      className={clsx('glass-feature-row page-glass', shape === 'tile' && 'is-tile', warn && 'is-warn', className)}
      disabled={disabled}
      aria-label={ariaLabel}
      onClick={onPress}
    >
      <span
        className="glass-feature-row-icon"
        style={tone ? (soft ? { background: `var(--fn-${tone}-soft)`, color: `var(--fn-${tone})` } : { background: `var(--fn-${tone})` }) : undefined}
        aria-hidden="true"
      >
        {icon}
      </span>
      <span className="glass-feature-row-text">
        <b>{title}</b>
        {status ? <span>{status}</span> : null}
      </span>
      {shape === 'tile' ? null : <ChevronRight className="glass-feature-row-opens" size={18} strokeWidth={2.4} aria-hidden="true" />}
    </button>
  );
}

export default GlassFeatureRow;

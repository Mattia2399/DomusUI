import type { ReactNode } from 'react';
import { GlassButton } from './GlassButton';
import { GlassSheet } from './GlassSheet';
import type { PageFunction } from './PageFrame';
import './glassIntroSheet.css';

export type GlassIntroPoint = {
  key: string;
  icon: ReactNode;
  title: ReactNode;
  text: ReactNode;
};

export type GlassIntroSheetProps = {
  isOpen: boolean;
  onClose: () => void;
  /** The function presented: its colour fills the icon, the points and the button. */
  fn: PageFunction;
  /** The icon of the function, drawn white on its colour (76 px, radius 22). */
  icon: ReactNode;
  title: ReactNode;
  /** One sentence under the title. */
  text: ReactNode;
  /** Three points, each with its icon in the colour of the function; none when the sheet asks a choice instead. */
  points: readonly GlassIntroPoint[];
  /** Without it the sheet has no main button: the choice is in its content (consumi-configura.html). */
  configureLabel?: ReactNode;
  onConfigure?: () => void;
  /** Nothing to set up yet (the engine of the function does not exist): the button is drawn, and off. */
  configureDisabled?: boolean;
  laterLabel: ReactNode;
  /** Under the points: what else can be done (for example «Ripristina» after «Ricomincia da zero»). */
  children?: ReactNode;
  /** A step back inside the sheet: the ‹ at the left of the head. */
  back?: { label: string; onPress: () => void };
};

/**
 * The sheet that presents a function not set up yet, Apple style: the big icon, the title and a sentence,
 * three points, then "Configura" and "Non ora". docs/design/app/casa.html ("Funzioni: Clima e Rifiuti da
 * configurare", introSheet), REGOLE-app.md §6.
 */
export function GlassIntroSheet({ isOpen, onClose, fn, icon, title, text, points, configureLabel, onConfigure, configureDisabled = false, laterLabel, children, back }: GlassIntroSheetProps) {
  return (
    <GlassSheet
      isOpen={isOpen}
      onClose={onClose}
      fn={fn}
      // The title is the big one below; the head of the sheet keeps only its X.
      title={<span className="sr-only">{title}</span>}
      action={configureLabel && onConfigure ? { label: configureLabel, onPress: onConfigure, disabled: configureDisabled } : undefined}
      back={back}
      note={
        <GlassButton variant="text" className="glass-intro-later" onClick={onClose}>
          {laterLabel}
        </GlassButton>
      }
    >
      <div className="glass-intro" data-testid="glass-intro-sheet">
        <div className="glass-intro-head">
          <span className="glass-intro-icon" aria-hidden="true">
            {icon}
          </span>
          <h3>{title}</h3>
          <p>{text}</p>
        </div>
        {points.length ? (
          <ul className="glass-intro-points">
            {points.map((point) => (
              <li key={point.key}>
                <span className="glass-intro-point-icon" aria-hidden="true">
                  {point.icon}
                </span>
                <div>
                  <b>{point.title}</b>
                  <span>{point.text}</span>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        {children}
      </div>
    </GlassSheet>
  );
}

export default GlassIntroSheet;

import React from 'react';
import clsx from 'clsx';
import { Delete } from 'lucide-react';
import { controlBlocked, controlStateClass, type GlassControlSize, type GlassControlState } from './glassControl';
import './glassText.css';
import './glassPickers.css';

export type GlassKeypadProps = GlassControlState & {
  label: string;
  /** What it starts from. */
  value?: string;
  onSubmit: (value: string) => void;
  /** Every change of what is typed: for a keypad whose command is outside it (`round`). */
  onChange?: (value: string) => void;
  unit?: React.ReactNode;
  /** Covers what is typed, for a code. */
  masked?: boolean;
  maxLength?: number;
  deleteLabel: string;
  confirmLabel: string;
  size?: GlassControlSize;
  /**
   * `grid`: the keys of a panel, the command in the last one. `round`: the keypad of a code sheet
   * (docs/design/app/sicurezza.html, foglio Codice): round keys as wide as the sheet, dots for what is
   * typed, the command is the one of the sheet; at the bottom left a key of its own (the passkey).
   */
  shape?: 'grid' | 'round';
  /** `round` only: the key at the bottom left. */
  extraKey?: { label: string; icon: React.ReactNode; onPress: () => void };
  className?: string;
};

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
/** The dots of a code start from four, the usual length, and grow with it. */
const ROUND_DOTS = 4;

/* Large keys to enter a number or a code without the keyboard of the phone. */
export function GlassKeypad({
  label,
  value = '',
  onSubmit,
  onChange,
  unit,
  masked = false,
  maxLength = 8,
  deleteLabel,
  confirmLabel,
  size = 'group',
  shape = 'grid',
  extraKey,
  className,
  disabled,
  pending,
  error,
}: GlassKeypadProps) {
  const state = { disabled, pending, error };
  const blocked = controlBlocked(state);
  const round = shape === 'round';
  const [typed, setTyped] = React.useState(value);
  React.useEffect(() => setTyped(value), [value]);
  const onChangeRef = React.useRef(onChange);
  onChangeRef.current = onChange;
  React.useEffect(() => onChangeRef.current?.(typed), [typed]);
  const press = (digit: string) => {
    if (!blocked) setTyped((current) => (current.length < maxLength ? current + digit : current));
  };
  const erase = () => setTyped((current) => current.slice(0, -1));
  const dots = Math.min(maxLength, Math.max(ROUND_DOTS, typed.length));
  return (
    <div
      role="group"
      aria-label={label}
      className={clsx('glass-keypad', `is-${size}`, round && 'is-round', controlStateClass(state), className)}
      onKeyDown={(event) => {
        if (/^\d$/.test(event.key)) press(event.key);
        else if (event.key === 'Backspace') erase();
        else if (event.key === 'Enter' && round && typed && !blocked) onSubmit(typed);
        else return;
        event.preventDefault();
      }}
    >
      {round && masked ? (
        <output className="glass-keypad-dots" aria-live="off" aria-label={String(typed.length)}>
          {Array.from({ length: dots }, (_, index) => (
            <i key={index} className={index < typed.length ? 'is-filled' : undefined} aria-hidden="true" />
          ))}
        </output>
      ) : (
        <output aria-live={masked ? 'off' : 'polite'}>
          <b>{masked ? '•'.repeat(typed.length) : typed || '–'}</b>
          {unit ? <span>{unit}</span> : null}
        </output>
      )}
      <div>
        {DIGITS.map((digit) => (
          <button key={digit} type="button" disabled={blocked} onClick={() => press(digit)}>
            {digit}
          </button>
        ))}
        {round ? (
          extraKey ? (
            <button type="button" className="is-extra" aria-label={extraKey.label} disabled={pending} onClick={extraKey.onPress}>
              {extraKey.icon}
            </button>
          ) : (
            <span aria-hidden="true" />
          )
        ) : (
          <button type="button" aria-label={deleteLabel} disabled={blocked || !typed} onClick={erase}>
            <Delete size={20} aria-hidden="true" />
          </button>
        )}
        <button type="button" disabled={blocked} onClick={() => press('0')}>
          0
        </button>
        {round ? (
          <button type="button" className="is-extra" aria-label={deleteLabel} disabled={blocked || !typed} onClick={erase}>
            <Delete size={24} strokeWidth={1.8} aria-hidden="true" />
          </button>
        ) : (
          <button type="button" className="is-confirm" disabled={blocked || !typed} onClick={() => onSubmit(typed)}>
            {confirmLabel}
          </button>
        )}
      </div>
    </div>
  );
}

export default GlassKeypad;

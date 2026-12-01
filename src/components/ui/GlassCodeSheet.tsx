import React from 'react';
import { GlassSheet } from './GlassSheet';
import { GlassLoader } from './GlassLoader';
import { GlassKeypad } from './GlassKeypad';
import { GlassPasswordInput } from './GlassPasswordInput';
import { Fingerprint } from 'lucide-react';
import './glassCodeSheet.css';

export type GlassCodeSheetMode = 'number' | 'text' | 'confirm';

export type GlassCodeSheetProps = {
  isOpen: boolean;
  onClose: () => void;
  /** "Sblocca Porta ingresso", "Disinserisci". */
  title: React.ReactNode;
  /** `number`: the keypad; `text`: a covered field; `confirm`: only the command, no code. */
  mode: GlassCodeSheetMode;
  /** The name of the code: the keypad and the field are called so. */
  codeLabel: string;
  /** The command: "Sblocca", "Disinserisci". */
  confirmLabel: string;
  deleteLabel: string;
  showLabel: string;
  hideLabel: string;
  /** A small centred note: who checks the code. */
  note?: React.ReactNode;
  /** What went wrong with the last code. */
  error?: React.ReactNode;
  busy?: boolean;
  /** The code typed; empty in `confirm`. */
  onSubmit: (code: string) => void;
  closeLabel?: string;
  /** The passkey of the device, when it may stand for the code: "Usa la passkey". */
  deviceAction?: { label: string; onPress: () => void };
};

/**
 * The code sheet: what a sensitive command asks before it goes (a lock to open, an alarm to
 * disarm). A keypad for a code of digits, a covered field for any other code, or the command alone
 * when no code is needed. The code is never kept: it goes to onSubmit and the field empties.
 * docs/design/app/sicurezza.html (foglio Codice).
 */
export function GlassCodeSheet({
  isOpen,
  onClose,
  title,
  mode,
  codeLabel,
  confirmLabel,
  deleteLabel,
  showLabel,
  hideLabel,
  note,
  error,
  busy = false,
  onSubmit,
  closeLabel,
  deviceAction,
}: GlassCodeSheetProps) {
  const [text, setText] = React.useState('');
  // Each code sent empties the keypad: a new attempt starts from nothing.
  const [attempt, setAttempt] = React.useState(0);
  // A new request starts empty.
  React.useEffect(() => {
    if (!isOpen) setText('');
  }, [isOpen]);

  const submitText = () => {
    const code = text.trim();
    if (!code || busy) return;
    setText('');
    setAttempt((current) => current + 1);
    onSubmit(code);
  };

  const action =
    mode === 'confirm'
      ? { label: confirmLabel, icon: busy ? <GlassLoader size="sm" /> : undefined, disabled: busy, onPress: () => !busy && onSubmit('') }
      : { label: confirmLabel, icon: busy ? <GlassLoader size="sm" /> : undefined, disabled: busy, onPress: submitText };

  return (
    <GlassSheet isOpen={isOpen} onClose={onClose} title={title} action={action} note={note} closeLabel={closeLabel}>
      <div className="glass-code-sheet">
        {mode === 'number' ? (
          <GlassKeypad
            key={attempt}
            shape="round"
            label={codeLabel}
            masked
            maxLength={12}
            pending={busy}
            error={Boolean(error)}
            deleteLabel={deleteLabel}
            confirmLabel={confirmLabel}
            onChange={setText}
            onSubmit={submitText}
            extraKey={deviceAction ? { label: deviceAction.label, icon: <Fingerprint size={28} strokeWidth={1.8} />, onPress: deviceAction.onPress } : undefined}
          />
        ) : null}
        {mode === 'text' ? (
          // The field gives its text when it is left or with Enter; the command of the sheet sends it.
          <GlassPasswordInput
            label={codeLabel}
            value={text}
            pending={busy}
            error={Boolean(error)}
            clearLabel={deleteLabel}
            showLabel={showLabel}
            hideLabel={hideLabel}
            describeProblem={() => ''}
            onCommit={setText}
          />
        ) : null}
        {deviceAction && mode !== 'number' ? (
          <button type="button" className="glass-code-sheet-device" disabled={busy} onClick={deviceAction.onPress}>
            {deviceAction.label}
          </button>
        ) : null}
        {error ? (
          <p className="glass-code-sheet-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </GlassSheet>
  );
}

export default GlassCodeSheet;

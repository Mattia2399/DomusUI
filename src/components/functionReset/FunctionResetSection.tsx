import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { GlassList } from '../ui/GlassList';
import { GlassListRow } from '../ui/GlassListRow';
import { GlassSheet } from '../ui/GlassSheet';
import { GlassButton } from '../ui/GlassButton';
import { GlassLoader } from '../ui/GlassLoader';
import { GlassConfirmDialog } from '../ui/GlassConfirmDialog';
import { useSensitiveActionGate } from '../../security/SensitiveActionGate';
import { useDashboardSecurity } from '../../security/dashboardAccess';
import {
  backupDaysLeft,
  getFunctionBackup,
  resetFunction,
  restoreFunction,
  type FunctionBackupInfo,
  type FunctionResetCall,
  type ResettableFunction,
} from '../../services/functionResetClient';
import { summarizeBackup, useFunctionResetCopy, type FunctionResetCopy, type FunctionResetCopyKey } from './functionResetCopy';
import './functionReset.css';

type Stage = 'confirm' | 'running' | 'done';

const STEP_MS = 700;
/** How long the end stays in view before Domus goes back to Casa. */
const DONE_MS = 1600;

function stepsOf(copy: FunctionResetCopy, fn: ResettableFunction): string[] {
  const stop = fn === 'waste' || fn === 'energy' ? [] : [copy(`step.stop.${fn}` as FunctionResetCopyKey)];
  return [...stop, copy('step.copy'), copy('step.clear')];
}

function dayMonth(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;
}

/** Only who administers Home Assistant sees «Ricomincia da zero» and «Ripristina»: Domus checks it again. */
export function useCanResetFunctions(): boolean {
  const security = useDashboardSecurity();
  return security.runtimeMode === 'real' && Boolean(security.user?.isAdmin || security.user?.isOwner);
}

/** The 30-day copy of a function, read once and read again after a reset or a restore. */
export function useFunctionBackup(fn: ResettableFunction, callApi: FunctionResetCall | undefined, enabled = true) {
  const [backup, setBackup] = useState<FunctionBackupInfo | null>(null);
  const reload = useCallback(async () => {
    if (!callApi || !enabled) { setBackup(null); return; }
    try { setBackup(await getFunctionBackup(callApi, fn)); } catch { setBackup(null); }
  }, [callApi, enabled, fn]);
  useEffect(() => { void reload(); }, [reload]);
  return { backup, reload };
}

/**
 * The blue row «Ripristina la configurazione del 10/12», with its confirmation. Nothing when there is no copy.
 * Used in the settings of each function and where the function waits to be configured again.
 */
export function FunctionRestoreRow({ fn, callApi, backup, onRestored }: {
  fn: ResettableFunction;
  callApi: FunctionResetCall;
  backup: FunctionBackupInfo | null;
  onRestored: () => void;
}) {
  const copy = useFunctionResetCopy();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  if (!backup) return null;
  const date = dayMonth(backup.savedAt);
  const summary = summarizeBackup(copy, fn, backup.summary);
  const days = backupDaysLeft(backup);
  const note = !summary
    ? copy('restore.noteNoSummary', { days })
    : days === 1 ? copy('restore.noteOne', { summary }) : copy('restore.note', { summary, days });

  const restore = async () => {
    setBusy(true);
    setError(false);
    try {
      await restoreFunction(callApi, fn);
      setAsking(false);
      onRestored();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <GlassList ariaLabel={copy('restore.row', { date })} footer={error ? copy('restore.failed') : undefined}>
        <GlassListRow
          title={copy('restore.row', { date })}
          note={note}
          icon={<RotateCcw size={18} />}
          iconShape="square"
          iconColor="var(--ui-accent)"
          opens
          onPress={() => { setError(false); setAsking(true); }}
        />
      </GlassList>
      <GlassConfirmDialog
        isOpen={asking}
        onClose={() => { if (!busy) setAsking(false); }}
        onConfirm={() => { void restore(); }}
        title={copy('restore.title', { date })}
        description={summary ? copy('restore.detailSummary', { summary }) : copy('restore.detail')}
        confirmLabel={copy('restore.confirm')}
        cancelLabel={copy('cancel')}
        icon={<RotateCcw size={22} />}
        iconTone="accent"
        confirmTone="accent"
        busy={busy}
      />
    </>
  );
}

/**
 * «Ripristina» in the sheet that presents a function in Casa: after «Ricomincia da zero» Domus goes back to
 * Casa, and the copy is found where the function waits to be configured again. Nothing without a copy.
 */
export function FunctionIntroRestore({ fn, callApi, onRestored }: {
  fn: ResettableFunction;
  callApi: FunctionResetCall;
  onRestored: () => void;
}) {
  const canReset = useCanResetFunctions();
  const { backup } = useFunctionBackup(fn, callApi, canReset);
  return (
    <div className="function-intro-restore">
      <FunctionRestoreRow fn={fn} callApi={callApi} backup={backup} onRestored={onRestored} />
    </div>
  );
}

/**
 * «Ricomincia da zero», at the bottom of the settings of a function (decisione 10/12/2026, varianti A e A):
 * the red row, the sheet that says what goes and what stays, the administrator check, the steps, the end.
 * When a copy exists, its blue row «Ripristina» comes first.
 */
export function FunctionResetSection({ fn, callApi, onReset, onRestored = onReset }: {
  fn: ResettableFunction;
  callApi: FunctionResetCall | undefined;
  /** After the reset, once its end has been seen: Domus goes back to Casa. */
  onReset: () => void;
  /** After «Ripristina»: the page reads its configuration again (the reset one by default). */
  onRestored?: () => void;
}) {
  const copy = useFunctionResetCopy();
  const gate = useSensitiveActionGate();
  const canReset = useCanResetFunctions();
  const { backup, reload } = useFunctionBackup(fn, callApi, canReset);
  const [stage, setStage] = useState<Stage | null>(null);
  const [step, setStep] = useState(0);
  const [failed, setFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const steps = stepsOf(copy, fn);
  const finished = useRef(false);

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  // The end says what happened, then Domus goes back to Casa by itself (decisione 10/12/2026).
  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    setStage(null);
    onReset();
  }, [onReset]);
  useEffect(() => {
    if (stage !== 'done') return undefined;
    const wait = window.setTimeout(finish, DONE_MS);
    return () => window.clearTimeout(wait);
  }, [stage, finish]);

  if (!canReset || !callApi) return null;

  const gone = copy(`gone.${fn}` as FunctionResetCopyKey).split('|');
  const first = copy(`first.${fn}` as FunctionResetCopyKey);

  const start = async () => {
    setFailed(false);
    const allowed = await gate.authorize({
      action: 'reset_function',
      capability: fn === 'security' ? 'manage_security_config' : 'manage_rooms',
      title: copy('verify'),
      description: copy(`title.${fn}` as FunctionResetCopyKey),
      confirmedByCaller: true,
    });
    if (!allowed) return;
    finished.current = false;
    setStep(0);
    setStage('running');
    timer.current = setInterval(() => setStep((current) => Math.min(current + 1, steps.length - 1)), STEP_MS);
    try {
      await resetFunction(callApi, fn);
      if (timer.current) clearInterval(timer.current);
      setStep(steps.length);
      await reload();
      window.setTimeout(() => setStage('done'), 500);
    } catch {
      if (timer.current) clearInterval(timer.current);
      setFailed(true);
      setStage('confirm');
    }
  };

  const close = () => {
    if (stage === 'running') return;
    if (stage === 'done') { finish(); return; }
    setStage(null);
  };

  const hero = (mark: 'danger' | 'accent' | 'success', icon: ReactNode, title: string, lead: string) => (
    <div className="function-reset-hero">
      <span className={`glass-confirm-mark is-${mark}`} aria-hidden="true">{icon}</span>
      <h3>{title}</h3>
      <p aria-live="polite">{lead}</p>
    </div>
  );

  const footer = stage === 'confirm' ? (
    <div className="function-reset-buttons">
      <GlassButton variant="destructive" onClick={() => { void start(); }}>{copy('confirm')}</GlassButton>
      <GlassButton variant="soft" onClick={close}>{copy('cancel')}</GlassButton>
    </div>
  ) : undefined;

  return (
    <>
      <FunctionRestoreRow fn={fn} callApi={callApi} backup={backup} onRestored={() => { void reload(); onRestored(); }} />
      <GlassList ariaLabel={copy('row')} footer={copy(`foot.${fn}` as FunctionResetCopyKey)}>
        <GlassListRow
          title={copy('row')}
          icon={<RotateCcw size={18} />}
          iconShape="square"
          tone="danger"
          command
          className="is-danger"
          onPress={() => { setFailed(false); setStage('confirm'); }}
        />
      </GlassList>
      <GlassSheet
        isOpen={stage !== null}
        onClose={close}
        title={copy('row')}
        closeLabel={copy('cancel')}
        layout="auto"
        footer={footer}
      >
        {stage === 'confirm' ? (
          <>
            {hero('danger', <RotateCcw size={28} />, copy(`title.${fn}` as FunctionResetCopyKey), copy('detail'))}
            <div className="function-reset-block">
              <h4>{copy('gone')}</h4>
              <ul>{gone.map((item) => <li key={item}>{item}</li>)}</ul>
            </div>
            {first ? (
              <div className="function-reset-block is-first">
                <h4>{copy('first')}</h4>
                <ul><li>{first}</li></ul>
              </div>
            ) : null}
            <div className="function-reset-block is-keep">
              <h4>{copy('keep')}</h4>
              <ul><li>{copy(`keep.${fn}` as FunctionResetCopyKey)}</li></ul>
            </div>
            {failed ? <p className="function-reset-error" role="alert">{copy('failed')}</p> : null}
          </>
        ) : null}
        {stage === 'running' ? (
          <>
            {hero('accent', <RotateCcw size={28} />, copy(`running.${fn}` as FunctionResetCopyKey), copy('running.detail'))}
            <div className="function-reset-steps">
              <GlassList ariaLabel={copy(`running.${fn}` as FunctionResetCopyKey)}>
                {steps.map((label, index) => (
                  index < step ? (
                    <GlassListRow key={label} title={label} icon={<Check size={15} strokeWidth={3} aria-hidden="true" />} iconColor="var(--ui-success)" />
                  ) : index === step ? (
                    <GlassListRow key={label} title={label} icon={<GlassLoader size="sm" />} />
                  ) : (
                    <GlassListRow key={label} title={label} icon={<span className="function-reset-step-empty" />} iconColor="transparent" muted />
                  )
                ))}
              </GlassList>
            </div>
          </>
        ) : null}
        {stage === 'done'
          ? hero('success', <Check size={28} strokeWidth={2.6} />, copy(`done.${fn}` as FunctionResetCopyKey), copy('done.home'))
          : null}
      </GlassSheet>
    </>
  );
}

export default FunctionResetSection;

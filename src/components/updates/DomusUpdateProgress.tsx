import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Download, X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { GlassButton } from '../ui/GlassButton';
import { GlassList } from '../ui/GlassList';
import { GlassListRow } from '../ui/GlassListRow';
import { GlassLoader } from '../ui/GlassLoader';
import {
  DOMUS_UPDATE_DONE_MS,
  DOMUS_UPDATE_STEPS,
  DOMUS_UPDATE_TIMEOUT_MS,
  clearDomusUpdate,
  failDomusUpdate,
  retryDomusUpdate,
  type DomusUpdateFlow,
} from '../../services/domusUpdateFlow';
import './domusUpdateProgress.css';

type Step = (typeof DOMUS_UPDATE_STEPS)[number];

const STEP_KEY: Record<Step, 'Dl' | 'Restart' | 'Wait' | 'Open'> = { dl: 'Dl', restart: 'Restart', wait: 'Wait', open: 'Open' };

const DONE_NOTE = {
  dl: 'settings.ha.sys.flow.doneDl',
  restart: 'settings.ha.sys.flow.doneRestart',
  wait: 'settings.ha.sys.flow.doneWait',
  open: null,
} as const;

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
}

function clock(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1_000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/**
 * The update of Domus, variant A of docs/design/sezioni/aggiornamento.html: the whole screen, the four
 * steps ticking one by one, "Chiudi" and "Riprova" when one stops. At the end a moment of
 * "Domus aggiornato a …" at the bottom of the new app.
 */
export function DomusUpdateProgress({ flow }: { flow: DomusUpdateFlow }) {
  const { t } = useI18n();
  const running = flow.step !== 'done' && !flow.failed;
  const now = useNow(running || flow.step === 'done');
  const screenRef = useRef<HTMLDivElement>(null);

  // A step that takes too long stops, with "Riprova".
  useEffect(() => {
    if (!running) return;
    if (now - flow.stepAt > DOMUS_UPDATE_TIMEOUT_MS[flow.step as Step]) failDomusUpdate();
  }, [flow.step, flow.stepAt, now, running]);

  useEffect(() => {
    if (flow.step !== 'done') return undefined;
    const timer = window.setTimeout(clearDomusUpdate, Math.max(0, DOMUS_UPDATE_DONE_MS - (Date.now() - flow.stepAt)));
    return () => window.clearTimeout(timer);
  }, [flow.step, flow.stepAt]);

  useEffect(() => {
    if (flow.step !== 'done') screenRef.current?.focus();
  }, [flow.step]);

  if (typeof document === 'undefined') return null;

  if (flow.step === 'done') {
    return createPortal(
      <div className="domus-update-done" role="status">
        <span className="domus-update-done-icon"><Check size={17} strokeWidth={2.6} aria-hidden="true" /></span>
        {t('settings.ha.sys.flow.done', { version: flow.target })}
      </div>,
      document.body,
    );
  }

  const step = flow.step as Step;
  const stepIndex = DOMUS_UPDATE_STEPS.indexOf(step);
  const failKey = STEP_KEY[step];
  const title = flow.failed ? t(`settings.ha.sys.flow.fail${failKey}Title`) : step === 'open' ? t('settings.ha.sys.flow.titleOpen') : t('settings.ha.sys.flow.title');
  const lead = flow.failed
    ? t(`settings.ha.sys.flow.fail${failKey}Lead`, { version: flow.target })
    : step === 'dl'
      ? t('settings.ha.sys.flow.leadDl', { from: flow.from ?? '—', to: flow.target })
      : t(`settings.ha.sys.flow.lead${failKey}`);

  const rows = DOMUS_UPDATE_STEPS.map((item, index) => {
    const key = STEP_KEY[item];
    const label = t(`settings.ha.sys.flow.step${key}`, { version: flow.target });
    if (index < stepIndex) {
      return (
        <GlassListRow
          key={item}
          title={label}
          note={DONE_NOTE[item] ? t(DONE_NOTE[item]) : undefined}
          icon={<Check size={15} strokeWidth={3} aria-hidden="true" />}
          iconColor="var(--ui-success)"
        />
      );
    }
    if (index > stepIndex) {
      return <GlassListRow key={item} title={label} icon={<span className="domus-update-step-empty" />} iconColor="transparent" muted />;
    }
    if (flow.failed) {
      return (
        <GlassListRow
          key={item}
          title={label}
          note={item === 'wait' ? t('settings.ha.sys.flow.failWaitNote') : t('settings.ha.sys.flow.failNote')}
          icon={<X size={15} strokeWidth={3} aria-hidden="true" />}
          tone="danger"
        />
      );
    }
    const note = item === 'dl'
      ? (
        <>
          {flow.percent !== null ? t('settings.ha.sys.flow.noteDlPercent', { value: flow.percent }) : t('settings.ha.sys.flow.noteDl')}
          {flow.percent !== null ? <span className="domus-update-meter" aria-hidden="true"><span style={{ width: `${flow.percent}%` }} /></span> : null}
        </>
      )
      : item === 'wait'
        ? t('settings.ha.sys.flow.noteWait', { time: clock(now - flow.stepAt) })
        : t(`settings.ha.sys.flow.note${key}`);
    return <GlassListRow key={item} title={label} note={note} icon={<GlassLoader size="sm" />} />;
  });

  return createPortal(
    <div ref={screenRef} className="domus-update-screen" role="dialog" aria-modal="true" aria-labelledby="domus-update-title" tabIndex={-1}>
      <div className="domus-update-body">
        <div className="domus-update-hero">
          <span className={`domus-update-badge${flow.failed ? ' is-failed' : ''}`} aria-hidden="true">
            {flow.failed ? <X size={38} strokeWidth={1.8} /> : <Download size={38} strokeWidth={1.8} />}
          </span>
          <h2 id="domus-update-title">{title}</h2>
          <p aria-live="polite">{lead}</p>
        </div>
        <GlassList ariaLabel={t('settings.ha.sys.flow.steps')}>{rows}</GlassList>
        {flow.failed ? (
          <div className="domus-update-actions">
            <GlassButton variant="pill" size="compact" className="is-quiet" onClick={clearDomusUpdate}>
              {t('settings.ha.sys.flow.close')}
            </GlassButton>
            <GlassButton variant="pill" size="compact" onClick={() => retryDomusUpdate()}>
              {t('settings.ha.sys.flow.retry')}
            </GlassButton>
          </div>
        ) : (
          <p className="domus-update-hint">{t('settings.ha.sys.flow.hint')}</p>
        )}
      </div>
    </div>,
    document.body,
  );
}

export default DomusUpdateProgress;

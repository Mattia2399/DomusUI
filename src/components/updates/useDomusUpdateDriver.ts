import { useEffect, useRef } from 'react';
import { sameVersion } from '../../services/domusUpdate';
import {
  failDomusUpdate,
  setDomusUpdatePercent,
  setDomusUpdateStep,
  useDomusUpdateFlow,
} from '../../services/domusUpdateFlow';

type CallService = (domain: string, service: string, data: Record<string, unknown>) => Promise<boolean>;
type CallApi = <T = unknown>(message: Record<string, unknown>, options?: { reportError?: boolean; throwOnError?: boolean }) => Promise<T | null>;

export type DomusUpdateDriverInput = {
  /** The update entity of Domus kept by HACS. */
  entityId: string | null;
  /** What HACS has on disk now. */
  installed: string | null;
  inProgress: boolean;
  percentage: number | null;
  connected: boolean;
  callService: CallService;
  callApi?: CallApi;
};

const PANEL_PATH = 'domusos';
const POLL_MS = 3_000;

/** Tells the panel in Home Assistant to bring the person back here if Home Assistant takes them away. */
function warnPanelOfRestart() {
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'ha-panel-restart-pending' }, window.location.origin);
    }
  } catch {
    // Outside the panel there is nobody to tell.
  }
}

/** Opens the app the restarted integration gives; outside the panel, the same page again. */
function openNewApp(appUrl: unknown) {
  if (window.parent === window || typeof appUrl !== 'string') {
    window.location.reload();
    return;
  }
  const next = new URL(appUrl, window.location.origin);
  if (next.origin !== window.location.origin) return;
  window.location.replace(next.toString());
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Runs the steps of the update (services/domusUpdateFlow.ts) while Aggiornamenti e diagnostica is open:
 * the progress screen over it keeps the page from going anywhere else. A page that reloads in the middle
 * shows the steps again and finishes by itself once the new version is on screen.
 */
export function useDomusUpdateDriver({ entityId, installed, inProgress, percentage, connected, callService, callApi }: DomusUpdateDriverInput) {
  const flow = useDomusUpdateFlow();
  const actedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!flow || flow.failed) return;
    const key = `${flow.step}:${flow.stepAt}`;
    if (flow.step === 'dl') {
      if (sameVersion(installed, flow.target)) {
        setDomusUpdateStep('restart');
        return;
      }
      if (actedRef.current === key || !entityId || !connected) return;
      actedRef.current = key;
      void callService('update', 'install', { entity_id: entityId }).then((ok) => {
        if (!ok) failDomusUpdate();
      }, () => failDomusUpdate());
      return;
    }
    if (flow.step === 'restart') {
      if (actedRef.current === key || !connected) return;
      actedRef.current = key;
      warnPanelOfRestart();
      // Home Assistant often closes the connection before it answers: the restart counts as asked.
      void callService('homeassistant', 'restart', {}).catch(() => false).finally(() => setDomusUpdateStep('wait'));
    }
  }, [callService, connected, entityId, flow, installed]);

  useEffect(() => {
    if (flow?.step === 'dl' && inProgress && percentage !== null) setDomusUpdatePercent(Math.round(percentage));
  }, [flow?.step, inProgress, percentage]);

  const waiting = Boolean(flow && !flow.failed && flow.step === 'wait' && callApi);
  const target = flow?.target ?? null;
  useEffect(() => {
    if (!waiting || !callApi || !target) return undefined;
    let stopped = false;
    const check = async () => {
      if (!connected) return;
      try {
        const panels = await callApi<unknown>({ type: 'get_panels' }, { reportError: false, throwOnError: true });
        const panel = isRecord(panels) ? panels[PANEL_PATH] : null;
        const config = isRecord(panel) && isRecord(panel.config) ? panel.config : null;
        if (stopped || !config || !sameVersion(config.version, target)) return;
        stopped = true;
        setDomusUpdateStep('open');
        openNewApp(config.app_url);
      } catch {
        // Home Assistant is still restarting: the next check asks again.
      }
    };
    void check();
    const timer = window.setInterval(() => void check(), POLL_MS);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [callApi, connected, target, waiting]);
}

import { useSyncExternalStore } from 'react';
import { sameVersion } from './domusUpdate';

/*
 * The update of Domus that runs by itself (docs/design/sezioni/aggiornamento.html, variant A):
 *   dl      HACS downloads the new version (update.install on the Domus update entity);
 *   restart Domus asks Home Assistant to restart, so the new integration runs;
 *   wait    Home Assistant comes back and gives the Domus panel with the new version;
 *   open    the page opens the new app (its address carries the new version);
 *   done    the new app is on screen: "Domus aggiornato a …", then nothing.
 * It is kept in localStorage because the page itself reloads in the middle of it, and Home Assistant
 * may take the person to its own page and back while it restarts.
 */

export type DomusUpdateStep = 'dl' | 'restart' | 'wait' | 'open' | 'done';

export type DomusUpdateFlow = Readonly<{
  target: string;
  from: string | null;
  step: DomusUpdateStep;
  /** When this step began (ms): the timeouts count from here. */
  stepAt: number;
  startedAt: number;
  /** The step stopped: it took too long, or Home Assistant refused it. */
  failed: boolean;
  /** How much HACS has downloaded, when it says. */
  percent: number | null;
}>;

export const DOMUS_UPDATE_STEPS: readonly Exclude<DomusUpdateStep, 'done'>[] = ['dl', 'restart', 'wait', 'open'];

/** How long a step may take before it is shown as failed. */
export const DOMUS_UPDATE_TIMEOUT_MS: Readonly<Record<Exclude<DomusUpdateStep, 'done'>, number>> = {
  dl: 10 * 60_000,
  restart: 60_000,
  wait: 5 * 60_000,
  open: 90_000,
};

/** How long "Domus aggiornato" stays on screen. */
export const DOMUS_UPDATE_DONE_MS = 6_000;

/** An update left half-way this long ago is forgotten: the page shows the state of Domus as usual. */
const FORGET_AFTER_MS = 40 * 60_000;
const STORAGE_KEY = 'domus.updateFlow.v1';
const STEP_SET = new Set<string>(['dl', 'restart', 'wait', 'open', 'done']);

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function parseDomusUpdateFlow(raw: string | null, now: number): DomusUpdateFlow | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    if (typeof value.target !== 'string' || !value.target || typeof value.step !== 'string' || !STEP_SET.has(value.step)) return null;
    if (typeof value.stepAt !== 'number' || typeof value.startedAt !== 'number') return null;
    if (now - value.startedAt > FORGET_AFTER_MS || value.startedAt > now + 60_000) return null;
    if (value.step === 'done' && now - value.stepAt > DOMUS_UPDATE_DONE_MS) return null;
    return {
      target: value.target,
      from: typeof value.from === 'string' ? value.from : null,
      step: value.step as DomusUpdateStep,
      stepAt: value.stepAt,
      startedAt: value.startedAt,
      failed: value.failed === true,
      percent: typeof value.percent === 'number' && Number.isFinite(value.percent) ? Math.max(0, Math.min(100, value.percent)) : null,
    };
  } catch {
    return null;
  }
}

let current: DomusUpdateFlow | null | undefined;
const listeners = new Set<() => void>();

function read(): DomusUpdateFlow | null {
  if (current === undefined) current = parseDomusUpdateFlow(storage()?.getItem(STORAGE_KEY) ?? null, Date.now());
  return current;
}

function write(next: DomusUpdateFlow | null) {
  current = next;
  try {
    if (next) storage()?.setItem(STORAGE_KEY, JSON.stringify(next));
    else storage()?.removeItem(STORAGE_KEY);
  } catch {
    // Without storage the update still runs; only a reload in the middle loses the steps.
  }
  listeners.forEach((listener) => listener());
}

export function getDomusUpdateFlow() {
  return read();
}

export function subscribeDomusUpdateFlow(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useDomusUpdateFlow() {
  return useSyncExternalStore(subscribeDomusUpdateFlow, read, () => null);
}

export function startDomusUpdate(target: string, from: string | null, now = Date.now()) {
  write({ target, from, step: 'dl', stepAt: now, startedAt: now, failed: false, percent: null });
}

export function setDomusUpdateStep(step: DomusUpdateStep, now = Date.now()) {
  const flow = read();
  if (!flow || flow.step === step) return;
  write({ ...flow, step, stepAt: now, failed: false });
}

export function setDomusUpdatePercent(percent: number) {
  const flow = read();
  if (!flow || flow.step !== 'dl' || flow.percent === percent) return;
  write({ ...flow, percent });
}

export function failDomusUpdate() {
  const flow = read();
  if (!flow || flow.failed || flow.step === 'done') return;
  write({ ...flow, failed: true });
}

/** Try the step that stopped again; the new app not opening goes back to waiting for Home Assistant. */
export function retryDomusUpdate(now = Date.now()) {
  const flow = read();
  if (!flow) return;
  write({ ...flow, step: flow.step === 'open' ? 'wait' : flow.step, stepAt: now, failed: false });
}

export function clearDomusUpdate() {
  write(null);
}

/**
 * The new app is on screen, given by the restarted integration (the address of the panel carries its
 * version): the update is done, whatever step the page that started it had reached. A page reloaded after
 * the download but before the restart has the new build with the old address, and goes on.
 */
export function settleDomusUpdate(frontendVersion: string | null, runningVersion: string | null, now = Date.now()) {
  const flow = read();
  if (!flow || flow.step === 'done' || !sameVersion(frontendVersion, flow.target)) return false;
  if (runningVersion !== null && !sameVersion(runningVersion, flow.target)) return false;
  write({ ...flow, step: 'done', stepAt: now, failed: false });
  return true;
}

/** Only for tests: forget what was read. */
export function resetDomusUpdateFlowForTests() {
  current = undefined;
  listeners.clear();
}

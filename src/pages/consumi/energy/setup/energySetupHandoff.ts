/**
 * The guided setup of Energia opens over Casa (DESIGN.md §5): when it ends with «Avvia l'Energia», Casa opens
 * the page of Energia, which then says it started.
 */
let started = false;

export function markEnergySetupStarted(): void {
  started = true;
}

/** True once after «Avvia l'Energia»: the page of Energia reads it when it opens. */
export function takeEnergySetupStarted(): boolean {
  const was = started;
  started = false;
  return was;
}

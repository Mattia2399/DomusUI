/**
 * The guided setup of the Irrigation opens over Casa (DESIGN.md §5): when it ends with «Avvia l'Irrigazione»,
 * Casa opens the page of the Irrigation, which then says it started.
 */
let started = false;

export function markIrrigationSetupStarted(): void {
  started = true;
}

/** True once after «Avvia l'Irrigazione»: the page of the Irrigation reads it when it opens. */
export function takeIrrigationSetupStarted(): boolean {
  const was = started;
  started = false;
  return was;
}

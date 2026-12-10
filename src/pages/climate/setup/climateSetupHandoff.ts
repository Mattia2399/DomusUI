/**
 * The guided setup of the Climate opens over Casa (DESIGN.md §5): when it ends with «Avvia il Clima», Casa
 * opens the page of the Climate, which then says it started and turns the house on its programs.
 */
let started = false;

export function markClimateSetupStarted(): void {
  started = true;
}

/** True once after «Avvia il Clima»: the page of the Climate reads it when it opens. */
export function takeClimateSetupStarted(): boolean {
  const was = started;
  started = false;
  return was;
}

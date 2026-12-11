/*
 * The functions that are "In arrivo" in this version (decided 2026-11-27 for Consumi, 2026-12-01 for Clima and
 * Automazioni). Their code, engines and saved data stay; the interface presents them and never lets them be
 * set up or run. When an engine arrives, its entry turns false here and its pages come back.
 */
export const COMING_SOON = {
  energy: false,
  climate: false,
  automations: true,
} as const;

export type ComingSoonId = keyof typeof COMING_SOON;

export const isComingSoon = (id: string): boolean => (COMING_SOON as Record<string, boolean>)[id] === true;

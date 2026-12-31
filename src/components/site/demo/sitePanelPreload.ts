import React from 'react';

/*
 * The presentation site shows the cards and never opens a panel, so it does
 * not fetch them ahead (vite.site.config.ts puts this file in the place of
 * devices/panels/panelPreload.ts). Same API, nothing loaded.
 */

export function preloadPanel(_kind: string) {}

export function usePanelPreload(_kind: string | null | undefined) {
  const ref = React.useRef<HTMLDivElement>(null);
  return { ref };
}

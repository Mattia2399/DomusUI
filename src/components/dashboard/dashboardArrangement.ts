import { useSyncExternalStore } from 'react';
import type { GridLayoutMode } from './gridEngine2/model';

/*
 * How the cards are arranged while the Dashboard is edited (docs/design/modifica/dashboard-modifica.html):
 * - "Libera" (free): the cards stay where they are left, empty spaces included. It is the Grid Engine "manual" mode;
 * - "Compatta" (compact): the cards go up to fill the holes. It is the Grid Engine "automatic" mode.
 * The choice is kept on this device; the saved Dashboard is the same for everyone. Libera is the default,
 * as the editor was before the choice existed.
 */

export type DashboardArrangement = 'free' | 'compact';

export const DASHBOARD_ARRANGEMENT_STORAGE_KEY = 'domusui.dashboard.arrangement.v1';
export const DEFAULT_DASHBOARD_ARRANGEMENT: DashboardArrangement = 'free';

const listeners = new Set<() => void>();
// Used only when the browser does not keep the choice (private window, blocked storage).
let unsaved: DashboardArrangement | null = null;

function isArrangement(value: unknown): value is DashboardArrangement {
  return value === 'free' || value === 'compact';
}

export function readDashboardArrangement(): DashboardArrangement {
  if (unsaved) return unsaved;
  try {
    const stored = window.localStorage.getItem(DASHBOARD_ARRANGEMENT_STORAGE_KEY);
    if (isArrangement(stored)) return stored;
  } catch {
    // Storage not available: the default.
  }
  return DEFAULT_DASHBOARD_ARRANGEMENT;
}

export function setDashboardArrangement(next: DashboardArrangement) {
  try {
    window.localStorage.setItem(DASHBOARD_ARRANGEMENT_STORAGE_KEY, next);
    unsaved = null;
  } catch {
    unsaved = next;
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === DASHBOARD_ARRANGEMENT_STORAGE_KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function useDashboardArrangement(): DashboardArrangement {
  return useSyncExternalStore(subscribe, readDashboardArrangement, () => DEFAULT_DASHBOARD_ARRANGEMENT);
}

export function gridLayoutModeOf(arrangement: DashboardArrangement): GridLayoutMode {
  return arrangement === 'compact' ? 'automatic' : 'manual';
}

/** The Grid Engine mode of the arrangement chosen on this device. */
export function useDashboardArrangementLayoutMode(): GridLayoutMode {
  return gridLayoutModeOf(useDashboardArrangement());
}

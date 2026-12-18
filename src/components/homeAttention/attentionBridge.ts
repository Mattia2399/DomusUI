import { useSyncExternalStore } from 'react';
import type { HomeAttentionItem } from './homeAttentionEngine';
import type { HomeAttentionSnoozePreset } from './homeAttentionSuppressions';

/**
 * The bell and the attention centre share one sheet (centro-notifiche.html, 17/12): the centre works out
 * what is true now and publishes it here; the bell counts it and opens the sheet with «Adesso» on top.
 */
export type AttentionActions = {
  open?: (item: HomeAttentionItem) => void;
  snooze: (item: HomeAttentionItem, preset: HomeAttentionSnoozePreset) => void;
  ignore: (item: HomeAttentionItem) => void;
};

export type AttentionBridgeState = {
  /** False while no attention centre is mounted: «Adesso» is then left out. */
  live: boolean;
  items: HomeAttentionItem[];
  now: number;
  demo: boolean;
  actions: AttentionActions | null;
  open: boolean;
  /** The one bell that draws the sheet, when both bells are on the page: the first one mounted. */
  host: string | null;
};

let state: AttentionBridgeState = { live: false, items: [], now: 0, demo: false, actions: null, open: false, host: null };
let hosts: string[] = [];
const listeners = new Set<() => void>();

function set(next: Partial<AttentionBridgeState>) {
  state = { ...state, ...next };
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const snapshot = () => state;

export const attentionBridge = {
  publish(items: HomeAttentionItem[], now: number, demo: boolean, actions: AttentionActions) {
    set({ live: true, items, now, demo, actions });
  },
  unpublish() {
    set({ live: false, items: [], actions: null });
  },
  openSheet() {
    set({ open: true });
  },
  closeSheet() {
    set({ open: false });
  },
  claimHost(id: string) {
    if (!hosts.includes(id)) hosts = [...hosts, id];
    if (state.host !== hosts[0]) set({ host: hosts[0] });
  },
  releaseHost(id: string) {
    hosts = hosts.filter((host) => host !== id);
    if (state.host !== (hosts[0] ?? null)) set({ host: hosts[0] ?? null, open: hosts.length ? state.open : false });
  },
  read: snapshot,
};

export function useAttentionBridge(): AttentionBridgeState {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

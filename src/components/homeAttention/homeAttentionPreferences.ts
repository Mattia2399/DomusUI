import { createContext, useCallback, useContext, useSyncExternalStore } from 'react';
import type { DashboardRuntimeMode } from '../../security/dashboardAccess';
import type { HomeAttentionCategory } from './homeAttentionEngine';

export type HomeAttentionPreferences = {
  enabled: boolean;
  categories: Record<HomeAttentionCategory, boolean>;
  batteryWarningThreshold: number;
  openingWarningMinutes: number;
};

export const REAL_HOME_ATTENTION_STORAGE_KEY = 'ha.dashboard.homeAttention.v1';
export const DEMO_HOME_ATTENTION_STORAGE_KEY = 'ha.dashboard.demo.homeAttention.v1';

export const DEFAULT_HOME_ATTENTION_PREFERENCES: HomeAttentionPreferences = {
  enabled: true,
  categories: {
    safety: true,
    security: true,
    opening: true,
    availability: true,
    battery: true,
    configuration: true,
    energy: true,
    irrigation: true,
  },
  batteryWarningThreshold: 20,
  openingWarningMinutes: 10,
};

const BATTERY_THRESHOLDS = new Set([10, 15, 20, 25, 30]);
const OPENING_THRESHOLDS = new Set([5, 10, 15, 30, 60]);
/** Added later: a profile saved before it leaves it out, and it reads as on. */
const OPTIONAL_CATEGORY_KEYS = new Set<HomeAttentionCategory>(['energy', 'irrigation']);
const CATEGORY_KEYS: HomeAttentionCategory[] = [
  'safety',
  'security',
  'opening',
  'availability',
  'battery',
  'configuration',
  'energy',
  'irrigation',
];

export function getHomeAttentionStorageKey(runtimeMode: DashboardRuntimeMode) {
  return runtimeMode === 'demo'
    ? DEMO_HOME_ATTENTION_STORAGE_KEY
    : REAL_HOME_ATTENTION_STORAGE_KEY;
}

export function normalizePreferences(value: unknown): HomeAttentionPreferences {
  if (!value || typeof value !== 'object') {
    return {
      ...DEFAULT_HOME_ATTENTION_PREFERENCES,
      categories: { ...DEFAULT_HOME_ATTENTION_PREFERENCES.categories },
    };
  }

  const candidate = value as Partial<HomeAttentionPreferences>;
  const categories =
    candidate.categories && typeof candidate.categories === 'object'
      ? candidate.categories
      : {};
  const batteryWarningThreshold = Number(candidate.batteryWarningThreshold);
  const openingWarningMinutes = Number(candidate.openingWarningMinutes);

  return {
    enabled:
      typeof candidate.enabled === 'boolean'
        ? candidate.enabled
        : DEFAULT_HOME_ATTENTION_PREFERENCES.enabled,
    categories: Object.fromEntries(
      CATEGORY_KEYS.map((category) => [
        category,
        typeof categories[category] === 'boolean'
          ? categories[category]
          : DEFAULT_HOME_ATTENTION_PREFERENCES.categories[category],
      ]),
    ) as Record<HomeAttentionCategory, boolean>,
    batteryWarningThreshold: BATTERY_THRESHOLDS.has(batteryWarningThreshold)
      ? batteryWarningThreshold
      : DEFAULT_HOME_ATTENTION_PREFERENCES.batteryWarningThreshold,
    openingWarningMinutes: OPENING_THRESHOLDS.has(openingWarningMinutes)
      ? openingWarningMinutes
      : DEFAULT_HOME_ATTENTION_PREFERENCES.openingWarningMinutes,
  };
}

export function readHomeAttentionPreferences(
  runtimeMode: DashboardRuntimeMode,
  storage: Pick<Storage, 'getItem'> | null =
    typeof window === 'undefined' ? null : window.localStorage,
): HomeAttentionPreferences {
  if (!storage) {
    return normalizePreferences(null);
  }
  try {
    const rawValue = storage.getItem(getHomeAttentionStorageKey(runtimeMode));
    return rawValue ? normalizePreferences(JSON.parse(rawValue)) : normalizePreferences(null);
  } catch {
    return normalizePreferences(null);
  }
}

export function saveHomeAttentionPreferences(
  runtimeMode: DashboardRuntimeMode,
  preferences: HomeAttentionPreferences,
  storage: Pick<Storage, 'setItem'> | null =
    typeof window === 'undefined' ? null : window.localStorage,
) {
  const normalized = normalizePreferences(preferences);
  storage?.setItem(getHomeAttentionStorageKey(runtimeMode), JSON.stringify(normalized));
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('domus:attention-demo'));
  return normalized;
}

export type AttentionPreferencesUpdate = HomeAttentionPreferences | ((current: HomeAttentionPreferences) => HomeAttentionPreferences);
export type AttentionPreferencesState = {
  userId: string | null;
  preferences: HomeAttentionPreferences;
  status: 'loading' | 'ready' | 'saving' | 'error';
  error: string | null;
  legacyAvailable: boolean;
  setPreferences: (next: AttentionPreferencesUpdate) => void;
  resetPreferences: () => void;
  reload: () => void;
  importLegacy: () => void;
};
const noop = () => undefined;
export const HomeAttentionPreferencesContext = createContext<AttentionPreferencesState>({
  userId: null, preferences: DEFAULT_HOME_ATTENTION_PREFERENCES, status: 'loading', error: null,
  legacyAvailable: false, setPreferences: noop, resetPreferences: noop, reload: noop, importLegacy: noop,
});

/** Strict wire validation: missing settings use defaults, malformed settings fail visibly. */
export function isHomeAttentionPreferences(value: unknown): value is HomeAttentionPreferences {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const candidate = value as HomeAttentionPreferences;
  return Object.keys(candidate).sort().join() === 'batteryWarningThreshold,categories,enabled,openingWarningMinutes'
    && typeof candidate.enabled === 'boolean'
    && Boolean(candidate.categories) && typeof candidate.categories === 'object'
    // Every category the app knows, and all but those added later (a profile saved before reads them as on).
    && Object.keys(candidate.categories).every((key) => (CATEGORY_KEYS as string[]).includes(key))
    && CATEGORY_KEYS.every((key) => OPTIONAL_CATEGORY_KEYS.has(key) || key in candidate.categories)
    && Object.values(candidate.categories).every((flag) => typeof flag === 'boolean')
    && BATTERY_THRESHOLDS.has(candidate.batteryWarningThreshold)
    && OPENING_THRESHOLDS.has(candidate.openingWarningMinutes);
}

function subscribeDemo(notify: () => void) {
  window.addEventListener('storage', notify);
  window.addEventListener('domus:attention-demo', notify);
  return () => {
    window.removeEventListener('storage', notify);
    window.removeEventListener('domus:attention-demo', notify);
  };
}
function demoSnapshot() {
  try { return window.localStorage.getItem(DEMO_HOME_ATTENTION_STORAGE_KEY); } catch { return null; }
}
export function useHomeAttentionPreferences(runtimeMode: DashboardRuntimeMode): AttentionPreferencesState {
  const real = useContext(HomeAttentionPreferencesContext);
  // Subscribe only in Demo. The real path never reads the unowned browser settings.
  useSyncExternalStore(runtimeMode === 'demo' ? subscribeDemo : () => noop, demoSnapshot, () => null);
  const setPreferences = useCallback((next: AttentionPreferencesUpdate) => {
    if (runtimeMode !== 'demo') return real.setPreferences(next);
    const current = readHomeAttentionPreferences('demo');
    saveHomeAttentionPreferences('demo', typeof next === 'function' ? next(current) : next);
  }, [real, runtimeMode]);
  if (runtimeMode !== 'demo') return real;
  return {
    userId: null, preferences: readHomeAttentionPreferences('demo'), status: 'ready', error: null,
    legacyAvailable: false, setPreferences,
    resetPreferences: () => setPreferences(DEFAULT_HOME_ATTENTION_PREFERENCES), reload: noop, importLegacy: noop,
  };
}

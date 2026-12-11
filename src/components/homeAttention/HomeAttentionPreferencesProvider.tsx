import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useCan } from '../../security/AccessControlProvider';
import type { DashboardRuntimeMode } from '../../security/dashboardAccess';
import { getSelf, saveHomeAttention, toProfileClientError, ProfileClientError, type ProfileCallApi, type ProfileSnapshot } from '../../services/profileClient';
import {
  DEFAULT_HOME_ATTENTION_PREFERENCES, HomeAttentionPreferencesContext,
  REAL_HOME_ATTENTION_STORAGE_KEY, isHomeAttentionPreferences, normalizePreferences,
  type AttentionPreferencesState, type AttentionPreferencesUpdate,
} from './homeAttentionPreferences';

type Props = {
  runtimeMode: DashboardRuntimeMode;
  identity: { id: string } | null;
  connected: boolean;
  callApi: ProfileCallApi;
  children: ReactNode;
};

function legacyPreferences() {
  try {
    const raw = window.localStorage.getItem(REAL_HOME_ATTENTION_STORAGE_KEY);
    const value: unknown = raw ? JSON.parse(raw) : null;
    return isHomeAttentionPreferences(value) ? normalizePreferences(value) : null;
  } catch { return null; }
}

type Session = { active: boolean; busy: boolean; snapshot: ProfileSnapshot | null };
type State = {
  session: Session | null;
  snapshot: ProfileSnapshot | null;
  status: AttentionPreferencesState['status'];
  error: string | null;
  legacyAvailable: boolean;
};
const INITIAL: State = { session: null, snapshot: null, status: 'loading', error: null, legacyAvailable: false };

/** Reset personal data on identity/connection changes without remounting the app. */
export function HomeAttentionPreferencesProvider({ runtimeMode, identity, connected, callApi, children }: Props) {
  const canManage = useCan('profile.manage');
  const enabled = runtimeMode === 'real' && connected && Boolean(identity) && canManage;
  const session = useMemo<Session>(() => ({ active: false, busy: false, snapshot: null }), [runtimeMode, identity, connected, canManage]);
  const [state, setState] = useState(INITIAL);
  // The render that sees a new account already has defaults; effects need not run first.
  const { snapshot, status, error, legacyAvailable } = state.session === session ? state : INITIAL;
  const update = useCallback((patch: Partial<State>) => {
    if (!session.active) return;
    setState((previous) => ({ ...(previous.session === session ? previous : INITIAL), ...patch, session }));
  }, [session]);
  const api = useRef(callApi);
  api.current = callApi;
  const apply = useCallback((next: ProfileSnapshot) => {
    if (next.owner.userId !== identity?.id) throw new ProfileClientError('invalid_response');
    if (!session.active) return;
    session.snapshot = next;
    update({ snapshot: next });
  }, [identity, session, update]);

  const reload = useCallback(async () => {
    if (!enabled || session.busy) return;
    session.busy = true;
    update({ status: 'loading', error: null });
    try {
      const next = await getSelf(api.current);
      if (!session.active) return;
      apply(next);
      update({ status: 'ready', error: null });
    } catch (failure) {
      update({ error: toProfileClientError(failure).code, status: 'error' });
    } finally { session.busy = false; }
  }, [apply, enabled, session, update]);

  useEffect(() => {
    session.active = true;
    if (enabled) {
      update({ legacyAvailable: Boolean(legacyPreferences()) });
      void reload();
    }
    const refresh = () => { if (document.visibilityState === 'visible') void reload(); };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    const timer = enabled ? window.setInterval(refresh, 30_000) : undefined;
    return () => {
      session.active = false;
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
      window.clearInterval(timer);
    };
  }, [enabled, reload, session, update]);

  const save = useCallback(async (next: AttentionPreferencesUpdate, importing = false) => {
    const before = session.snapshot;
    if (!enabled || !session.active || session.busy || !before) return;
    const preferences = normalizePreferences(typeof next === 'function'
      ? next(before.profile.homeAttention ?? DEFAULT_HOME_ATTENTION_PREFERENCES) : next);
    session.busy = true;
    update({ status: 'saving', error: null });
    try {
      const saved = await saveHomeAttention(api.current, before.revision, preferences, before.profile.notificationsEnabled);
      if (!session.active) return;
      apply(saved);
      update({ status: 'ready' });
      if (importing) {
        try { window.localStorage.removeItem(REAL_HOME_ATTENTION_STORAGE_KEY); } catch { /* Optional storage. */ }
        update({ legacyAvailable: false });
      }
    } catch (failure) {
      if (!session.active) return;
      const code = toProfileClientError(failure).code;
      let reported = code;
      if (code === 'revision_conflict') {
        try {
          apply(await getSelf(api.current));
          update({ status: 'ready' });
        } catch (refreshFailure) {
          reported = toProfileClientError(refreshFailure).code;
          update({ status: 'error' });
        }
      } else update({ status: 'error' });
      update({ error: reported });
    } finally { session.busy = false; }
  }, [apply, enabled, session, update]);

  const value = useMemo<AttentionPreferencesState>(() => ({
    userId: enabled ? identity?.id ?? null : null,
    preferences: enabled ? snapshot?.profile.homeAttention ?? DEFAULT_HOME_ATTENTION_PREFERENCES : DEFAULT_HOME_ATTENTION_PREFERENCES,
    status: enabled ? status : 'loading', error: enabled ? error : null,
    legacyAvailable: enabled && legacyAvailable,
    setPreferences: (next) => { void save(next); },
    resetPreferences: () => { void save(DEFAULT_HOME_ATTENTION_PREFERENCES); },
    reload: () => { void reload(); },
    importLegacy: () => { const legacy = legacyPreferences(); if (legacy) void save(legacy, true); },
  }), [enabled, identity, snapshot, status, error, legacyAvailable, save, reload]);
  return <HomeAttentionPreferencesContext.Provider value={value}>{children}</HomeAttentionPreferencesContext.Provider>;
}

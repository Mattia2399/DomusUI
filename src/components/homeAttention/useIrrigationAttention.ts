import { useEffect, useMemo, useRef, useState } from 'react';
import { useAccessControl } from '../../security/AccessControlProvider';
import { useDashboardSecurity } from '../../security/dashboardAccess';
import {
  getIrrigationCoreConfig, getIrrigationCoreState, isIrrigationCoreState, IRRIGATION_CORE_TYPES,
  type IrrigationCallApi, type IrrigationSubscribeApi, type IrrigationCoreDocument, type IrrigationCoreState,
} from '../../services/irrigationCoreClient';
import { irrigationAttentionSnapshot, type IrrigationAttentionSnapshot } from './irrigationAttention';

export type IrrigationAttentionConnection = { onCallApi?: IrrigationCallApi; onSubscribeApi?: IrrigationSubscribeApi };

/** Read-only source. Never retain another account's data or turn API failures into garden faults. */
export function useIrrigationAttention({ runtimeMode, connected, onCallApi, onSubscribeApi }:
  IrrigationAttentionConnection & { runtimeMode: 'real' | 'demo'; connected: boolean }) {
  const security = useDashboardSecurity();
  const access = useAccessControl();
  const enabled = runtimeMode === 'real' && connected && security.identityStatus === 'authenticated'
    && Boolean(security.user) && access.can('irrigation.view') && Boolean(onCallApi);
  const session = useMemo(() => ({}), [enabled, security.user, access.profile, onCallApi, onSubscribeApi]);
  const [loaded, setLoaded] = useState<{ session: object; snapshot: IrrigationAttentionSnapshot | null } | null>(null);
  const api = useRef(onCallApi);
  api.current = onCallApi;

  useEffect(() => {
    if (!enabled || !api.current) return;
    let active = true;
    let busy = false;
    let sequence = 0;
    let config: IrrigationCoreDocument | null = null;
    let state: IrrigationCoreState | null = null;
    let unsubscribe: (() => void) | undefined;
    const publish = () => {
      if (active) setLoaded({ session, snapshot: irrigationAttentionSnapshot(config, state) });
    };
    const refresh = async () => {
      if (!active || busy || !api.current) return;
      busy = true;
      const before = sequence;
      try {
        const [nextConfig, nextState] = await Promise.all([
          getIrrigationCoreConfig(api.current), getIrrigationCoreState(api.current),
        ]);
        if (!active) return;
        config = nextConfig;
        // A pushed state received during this read is newer than its initial query.
        if (sequence === before) state = nextState;
        publish();
      } catch {
        if (active) {
          config = null;
          state = null;
          publish();
        }
      } finally { busy = false; }
    };
    const connect = async () => {
      await refresh();
      if (!active || !onSubscribeApi) return;
      try {
        const stop = await onSubscribeApi<unknown>({ type: IRRIGATION_CORE_TYPES.subscribe }, (event) => {
          if (!active || !isIrrigationCoreState(event)) return;
          if (state && event.revision < state.revision) return;
          sequence += 1;
          state = event;
          publish();
          if (!config || config.revision !== event.revision) void refresh();
        });
        if (active) unsubscribe = stop;
        else stop();
      } catch { /* Older hosts can use the bounded polling fallback. */ }
    };
    void connect();
    const visibleRefresh = () => { if (document.visibilityState === 'visible') void refresh(); };
    const timer = window.setInterval(visibleRefresh, 30_000);
    window.addEventListener('focus', visibleRefresh);
    document.addEventListener('visibilitychange', visibleRefresh);
    return () => {
      active = false;
      unsubscribe?.();
      window.clearInterval(timer);
      window.removeEventListener('focus', visibleRefresh);
      document.removeEventListener('visibilitychange', visibleRefresh);
    };
  }, [enabled, session, onSubscribeApi]);
  return enabled && loaded?.session === session ? loaded.snapshot : null;
}

import { useCallback, useEffect, useRef, useState } from 'react';
import type { MockEntityStateMap } from '../../types/ha';
import type { ClimateHouseConfig } from './climateModel';
import { getClimateConfig, saveClimateConfig, type ClimateCallApi, type ClimateConfigResponse } from '../../services/climateConfigClient';
import {
  climateObservedKey,
  executeClimatePlan,
  getClimateState,
  type ClimateExecutionPlan,
  type ClimateExecutionResult,
  type ClimateStateResponse,
} from '../../services/climateStateClient';

/** Without Home Assistant nothing is sent: every request fails at once. */
const NO_CONNECTION: ClimateCallApi = () => Promise.reject(new Error('Home Assistant is not connected.'));

/** The schedule moves with the clock: the page asks again once a minute while it is open. */
const REFRESH_MS = 60_000;

export type ClimateRuntime = {
  loading: boolean;
  failed: boolean;
  config: ClimateConfigResponse | null;
  state: ClimateStateResponse | null;
  busy: boolean;
  /** The websocket of Home Assistant, for the requests passed to write(). */
  callApi: ClimateCallApi;
  reload: () => void;
  /** A change of intent (house, zone, temporary change). False when it did not go through. */
  write: (request: (revision: number) => Promise<ClimateStateResponse>) => Promise<boolean>;
  /** Sends the plan of a zone ("Applica"). */
  execute: (plan: ClimateExecutionPlan) => Promise<ClimateExecutionResult | null>;
  /** Saves a new configuration (programs, profiles, rooms). */
  save: (next: ClimateHouseConfig) => Promise<boolean>;
};

export function useClimateRuntime({ callApi, connected, states }: { callApi?: ClimateCallApi; connected: boolean; states: MockEntityStateMap }): ClimateRuntime {
  const [config, setConfig] = useState<ClimateConfigResponse | null>(null);
  const [state, setState] = useState<ClimateStateResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [tick, setTick] = useState(0);
  const busyRef = useRef(false);

  useEffect(() => {
    let active = true;
    if (!connected || !callApi) {
      setLoading(false);
      setFailed(true);
      return () => {
        active = false;
      };
    }
    setLoading(true);
    Promise.all([getClimateConfig(callApi), getClimateState(callApi).catch(() => null)])
      .then(([nextConfig, nextState]) => {
        if (!active) return;
        setConfig(nextConfig);
        setState(nextState);
        setFailed(false);
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [callApi, connected, attempt]);

  // The state again when a sensor or a device of the Climate changes, and once a minute for the schedule.
  const observedKey = config?.config ? climateObservedKey(config.config, states) : '';
  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!callApi || !connected || !config?.config || busyRef.current) return;
    let active = true;
    getClimateState(callApi)
      .then((next) => {
        if (active && !busyRef.current) setState(next);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [callApi, connected, config?.config, observedKey, tick]);

  const begin = () => {
    busyRef.current = true;
    setBusy(true);
  };
  const end = () => {
    busyRef.current = false;
    setBusy(false);
  };

  const write = useCallback<ClimateRuntime['write']>(
    async (request) => {
      if (!state || busyRef.current) return false;
      begin();
      try {
        setState(await request(state.revision));
        return true;
      } catch {
        if (callApi) setState(await getClimateState(callApi).catch(() => state));
        return false;
      } finally {
        end();
      }
    },
    [callApi, state],
  );

  const execute = useCallback<ClimateRuntime['execute']>(
    async (plan) => {
      if (!callApi || busyRef.current) return null;
      begin();
      try {
        const result = await executeClimatePlan(callApi, plan);
        setState(await getClimateState(callApi));
        return result;
      } catch {
        setState(await getClimateState(callApi).catch(() => state));
        return null;
      } finally {
        end();
      }
    },
    [callApi, state],
  );

  const save = useCallback<ClimateRuntime['save']>(
    async (next) => {
      if (!callApi || !config || busyRef.current) return false;
      begin();
      try {
        const saved = await saveClimateConfig(callApi, next, config.revision);
        setConfig(saved);
        setState(await getClimateState(callApi).catch(() => state));
        return true;
      } catch {
        const fresh = await getClimateConfig(callApi).catch(() => null);
        if (fresh) setConfig(fresh);
        return false;
      } finally {
        end();
      }
    },
    [callApi, config, state],
  );

  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  return { loading, failed, config, state, busy, callApi: callApi ?? NO_CONNECTION, reload, write, execute, save };
}

import React from 'react';
import {
  getEnergyHistory,
  getEnergyToday,
  toEnergyCoreError,
  type EnergyCallApi,
  type EnergyCoreError,
  type EnergyHistoryPreset,
  type EnergyHistoryResult,
} from '../../../services/energyCoreClient';

/*
 * What the Energy page reads from the history, apart from the power of now: today hour by hour (read again
 * every five minutes while the page is open) and the last 7 and 30 days with the period before. A saved
 * profile (new revision) reads everything again. Nothing is kept in the browser.
 */

export type EnergyRead = { result: EnergyHistoryResult | null; error: EnergyCoreError | null; loading: boolean };

export type EnergyPageData = {
  today: EnergyRead;
  week: EnergyRead;
  month: EnergyRead;
  retry: () => void;
};

const TODAY_REFRESH_MS = 5 * 60_000;
const EMPTY: EnergyRead = { result: null, error: null, loading: false };

function useRead(load: (() => Promise<EnergyHistoryResult>) | null, key: string, refreshMs = 0): EnergyRead {
  const [read, setRead] = React.useState<EnergyRead>(EMPTY);
  const loadRef = React.useRef(load);
  loadRef.current = load;
  const active = Boolean(load);
  React.useEffect(() => {
    if (!active) {
      setRead(EMPTY);
      return undefined;
    }
    let alive = true;
    let timer: number | undefined;
    const run = () => {
      const current = loadRef.current;
      if (!current) return;
      setRead((previous) => ({ ...previous, loading: true }));
      current().then(
        (result) => {
          if (alive) setRead({ result, error: null, loading: false });
        },
        (failure: unknown) => {
          // A failed refresh keeps what was read: the page says the history does not answer only without it.
          if (alive) setRead((previous) => ({ result: previous.result, error: toEnergyCoreError(failure), loading: false }));
        },
      );
      if (refreshMs > 0) timer = window.setTimeout(run, refreshMs);
    };
    run();
    return () => {
      alive = false;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [active, key, refreshMs]);
  return read;
}

export function useEnergyPageData(callApi: EnergyCallApi | undefined, { enabled, revision }: { enabled: boolean; revision: number | null }): EnergyPageData {
  const [attempt, setAttempt] = React.useState(0);
  const on = enabled && Boolean(callApi);
  const preset = (range: EnergyHistoryPreset) => (on && callApi ? () => getEnergyHistory(callApi, range) : null);
  const key = `${revision}:${attempt}`;
  const today = useRead(on && callApi ? () => getEnergyToday(callApi, new Date()) : null, key, TODAY_REFRESH_MS);
  const week = useRead(preset('7d'), key);
  const month = useRead(preset('30d'), key);
  const retry = React.useCallback(() => setAttempt((value) => value + 1), []);
  return { today, week, month, retry };
}

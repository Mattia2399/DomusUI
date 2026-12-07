import { useEffect, useState } from 'react';
import { useDevicesTranslations } from '../../../i18n/devicesTranslations';
import { useI18n } from '../../../i18n/I18nProvider';
import type { ClimateHouseConfig } from '../../../pages/climate/climateModel';
import type { ClimateModel } from '../model/climate';
import type { SeriesPoint } from '../model/sensor';
import { usePanelServices, type PanelApiCall } from '../panels/panelServicesContext';
import { degrees } from './climateText';
import {
  CLIMATE_TREND_HOURS,
  climateDayPlan,
  demoClimateConfig,
  demoClimateTrend,
  parseClimateTemperatureHistory,
  shortTime,
  trendPaths,
  type ClimateDayPlan,
} from './climateRow';

/*
 * The foot of the Expanded climate card (docs/design/clima/card-clima-misure.html, 07/12/2026):
 * the day of the program of Domus Clima, or else the room over the last 6 hours.
 * What is read stays in memory while the app is open and is asked again after five minutes.
 */

const FRESH_MS = 5 * 60_000;

type House = { config: ClimateHouseConfig | null; controlMode: string | null };
let house: { at: number; promise: Promise<House> } | null = null;
const trends = new Map<string, { at: number; promise: Promise<SeriesPoint[]> }>();

function readHouse(callApi: PanelApiCall): Promise<House> {
  if (house && Date.now() - house.at < FRESH_MS) return house.promise;
  const promise = (async () => {
    const [{ getClimateConfig }, { getClimateState }] = await Promise.all([
      import('../../../services/climateConfigClient'),
      import('../../../services/climateStateClient'),
    ]);
    const [config, state] = await Promise.all([getClimateConfig(callApi).catch(() => null), getClimateState(callApi).catch(() => null)]);
    return {
      config: config?.state === 'ready' ? config.config : null,
      controlMode: state?.preview?.house.controlMode ?? null,
    };
  })();
  house = { at: Date.now(), promise };
  return promise;
}

function readTrend(callApi: PanelApiCall, entityId: string): Promise<SeriesPoint[]> {
  const known = trends.get(entityId);
  if (known && Date.now() - known.at < FRESH_MS) return known.promise;
  const end = new Date();
  const start = new Date(end.getTime() - CLIMATE_TREND_HOURS * 3_600_000);
  const promise = callApi(
    {
      type: 'history/history_during_period',
      start_time: start.toISOString(),
      end_time: end.toISOString(),
      entity_ids: [entityId],
      include_start_time_state: true,
      significant_changes_only: false,
      minimal_response: false,
      no_attributes: false,
    },
    { reportError: false },
  )
    .then((payload) => parseClimateTemperatureHistory(payload, entityId))
    .catch(() => []);
  trends.set(entityId, { at: Date.now(), promise });
  return promise;
}

export type ClimateRowData =
  | { kind: 'day'; plan: ClimateDayPlan }
  | { kind: 'trend'; points: SeriesPoint[] }
  | { kind: 'waiting' }
  | { kind: 'none' };

export function useClimateRow(model: ClimateModel): ClimateRowData {
  const services = usePanelServices();
  const callApi = services?.callApi;
  const demo = Boolean(services?.houseDemo);
  const { entityId } = model;
  const comfort = model.target ?? 21;
  const current = model.current;
  const [data, setData] = useState<ClimateRowData>(() => (callApi || demo ? { kind: 'waiting' } : { kind: 'none' }));

  useEffect(() => {
    if (demo) {
      // The main unit of the demo runs on a program; the others show their room.
      const plan = entityId === 'climate.demo_living_ac' ? climateDayPlan(demoClimateConfig(entityId, comfort), 'auto', entityId, new Date()) : null;
      setData(plan ? { kind: 'day', plan } : current === null ? { kind: 'none' } : { kind: 'trend', points: demoClimateTrend(current, model.target) });
      return undefined;
    }
    if (!callApi) {
      setData({ kind: 'none' });
      return undefined;
    }
    let alive = true;
    void (async () => {
      const { config, controlMode } = await readHouse(callApi).catch(() => ({ config: null, controlMode: null }));
      const plan = climateDayPlan(config, controlMode, entityId, new Date());
      if (!alive) return;
      if (plan) {
        setData({ kind: 'day', plan });
        return;
      }
      const points = await readTrend(callApi, entityId);
      if (alive) setData(points.length >= 2 ? { kind: 'trend', points } : { kind: 'none' });
    })();
    return () => {
      alive = false;
    };
    // The demo series follows the target; a real one is read again only after five minutes.
  }, [callApi, comfort, current, demo, entityId, model.target]);

  return data;
}

export function ClimateCardRow({ model }: { model: ClimateModel }) {
  const dt = useDevicesTranslations();
  const { locale } = useI18n();
  const data = useClimateRow(model);

  if (data.kind === 'day') {
    const { plan } = data;
    const now = new Date();
    const nowAt = ((now.getHours() + now.getMinutes() / 60) / 24) * 100;
    const next = plan.next;
    const left = !next
      ? dt('climateDayAll', { t: degrees(plan.segments[0].target, locale) })
      : next.inDays === 0
        ? dt('climateDayUntil', { time: shortTime(next.time), t: degrees(next.target, locale) })
        : dt('climateDayUntilTomorrow', { time: shortTime(next.time), t: degrees(next.target, locale) });
    const right = plan.tomorrow ? dt('climateDayTomorrow', { time: shortTime(plan.tomorrow.time), t: degrees(plan.tomorrow.target, locale) }) : null;
    const bright = plan.segments.filter((segment) => segment.target > plan.low);
    return (
      <div className="dv-clrow" role="group" aria-label={`${dt('climateDayLabel')}: ${left}${right ? `. ${right}` : ''}`}>
        <div className="dv-clrow-txt" aria-hidden="true">
          <span>{left}</span>
          {right ? <span className="dv-clrow-far">{right}</span> : null}
        </div>
        <div className="dv-clday" aria-hidden="true">
          {(bright.length > 0 ? bright : plan.segments).map((segment) => (
            <i key={segment.from} style={{ left: `${(segment.from / 24) * 100}%`, width: `${((segment.to - segment.from) / 24) * 100}%` }} />
          ))}
          <b style={{ left: `calc(${nowAt}% - 1.5px)` }} />
        </div>
      </div>
    );
  }

  if (data.kind === 'trend' || data.kind === 'waiting') {
    const points = data.kind === 'trend' ? data.points : [];
    const goal = model.mode === 'heat' || model.mode === 'cool' || model.mode === 'auto' ? model.target : null;
    const paths = trendPaths(points, goal);
    const first = points[0]?.v;
    const last = points[points.length - 1]?.v;
    const left =
      first === undefined || last === undefined
        ? ' '
        : Math.abs(last - first) < 0.3
          ? dt('climateTrendSteady', { t: degrees(last, locale) })
          : dt('climateTrendChange', { from: degrees(first, locale), to: degrees(last, locale) });
    return (
      <div className="dv-clrow" role="img" aria-label={`${dt('climateTrendLabel')}${paths ? `: ${left}` : ''}`}>
        <div className="dv-clrow-txt" aria-hidden="true">
          <span>{left}</span>
          <span>{dt('climateTrendHours')}</span>
        </div>
        <div className={paths ? 'dv-cltrend' : 'dv-cltrend is-waiting'} aria-hidden="true">
          {paths ? (
            <>
              <svg viewBox="0 0 100 16" preserveAspectRatio="none">
                <polygon points={paths.area} />
                {paths.goalY !== null ? <line x1="0" x2="100" y1={paths.goalY} y2={paths.goalY} /> : null}
                <polyline points={paths.line} />
              </svg>
              <span style={{ top: `${paths.lastY}%` }} />
            </>
          ) : (
            <svg viewBox="0 0 100 16" preserveAspectRatio="none">
              <polyline points="0,11 20,9 40,10 60,7 80,8 100,6" />
            </svg>
          )}
        </div>
      </div>
    );
  }

  // Neither a program nor the room: no row, the card draws the number larger (version F).
  return null;
}

export default ClimateCardRow;

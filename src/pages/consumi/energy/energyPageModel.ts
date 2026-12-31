import type {
  EnergyHistoryResult,
  EnergyHistoryTotal,
  EnergyQuantity,
  EnergyState,
} from '../../../services/energyCoreClient';

/*
 * The numbers of the Energy page (docs/design/sezioni/energia.html, variant A chosen 2026-12-11): the power
 * now around the house, the sentence that says what happens, today's figures and the days of the history.
 * Pure: the page only draws them.
 */

const ok = (quantity: EnergyQuantity | undefined | null) =>
  quantity?.status === 'ok' && typeof quantity.value === 'number' && Number.isFinite(quantity.value) ? quantity.value : null;

/** Below this a flow is still (50 W): standby noise, never drawn as moving. */
export const STILL_KW = 0.05;

export type EnergyNodeId = 'solar' | 'grid' | 'battery' | 'wallbox';

/**
 * Power now in kW. `grid` is positive when the house takes from the grid, `battery` positive while it
 * charges, `home` the house without the car, `car` the wallbox. A value Home Assistant does not give is null.
 */
export type EnergyNow = {
  has: Record<'solar' | 'battery' | 'wallbox', boolean>;
  solar: number | null;
  grid: number | null;
  battery: number | null;
  soc: number | null;
  car: number | null;
  home: number | null;
  /** House and car together: the big number of the page. */
  total: number | null;
};

export function energyNow(state: EnergyState): EnergyNow {
  const kw = (watts: number | null) => (watts === null ? null : watts / 1000);
  const has = { solar: Boolean(state.modules.solar), battery: Boolean(state.modules.battery), wallbox: Boolean(state.modules.wallbox) };
  const solar = has.solar ? kw(ok(state.modules.solar?.quantities.production_power)) : 0;
  const grid = kw(ok(state.modules.grid?.quantities.net_power));
  // The Core reads the battery positive while it gives energy: the page draws it positive while it charges.
  const net = has.battery ? ok(state.modules.battery?.quantities.net_power) : 0;
  const battery = net === null ? null : -net / 1000 || 0;
  const soc = has.battery ? ok(state.modules.battery?.quantities.state_of_charge) : null;
  const car = has.wallbox ? kw(ok(state.modules.wallbox?.quantities.charging_power)) : 0;
  const total = kw(ok(state.home_consumption));
  // The wallbox is behind the meter: the consumption of the house includes it.
  const home = total === null ? null : Math.max(0, total - Math.max(0, car ?? 0));
  return { has, solar: solar === null ? null : Math.max(0, solar), grid, battery, soc, car: car === null ? null : Math.max(0, car), home, total: total === null ? null : Math.max(0, total) };
}

/** What happens now, as a key of the page copy and its numbers (kW, one decimal). */
export type NowSentence = { key: 'sunAll' | 'sunAllBattery' | 'sunAllExport' | 'sunAllBatteryExport' | 'battery' | 'batteryEvening' | 'batteryAll' | 'sunPart' | 'car' | 'carCheap' | 'carNight' | 'grid' | 'sleeping' | 'unknown'; kw?: number; home?: number; car?: number; percent?: number };

/** `moment`: the sentences of the evening and of the night (energia.html, say). */
export function nowSentence(now: EnergyNow, band: string | null, moment: DayMoment = 'day'): NowSentence {
  const { solar, grid, battery, home, car, total } = now;
  if (total === null || grid === null) return { key: 'unknown' };
  const sun = solar ?? 0;
  const charging = (battery ?? 0) > STILL_KW;
  const discharging = (battery ?? 0) < -STILL_KW;
  if (sun > STILL_KW && grid <= STILL_KW && !discharging) {
    const out = -grid;
    if (out > STILL_KW) return { key: charging ? 'sunAllBatteryExport' : 'sunAllExport', kw: out };
    return { key: charging ? 'sunAllBattery' : 'sunAll' };
  }
  if (discharging) return grid > STILL_KW ? { key: moment === 'day' ? 'battery' : 'batteryEvening', kw: grid } : { key: 'batteryAll' };
  if (sun > STILL_KW && total > 0) return { key: 'sunPart', percent: Math.round(Math.min(sun / total, 1) * 100), kw: Math.max(grid, 0) };
  if ((car ?? 0) > STILL_KW) return { key: moment === 'night' ? (band === 'F3' ? 'carNight' : 'car') : band === 'F3' ? 'carCheap' : 'car', car: car ?? 0, home: home ?? 0 };
  // At night, without the sun and the battery, the house sleeps on the grid.
  if (moment === 'night' && sun <= STILL_KW) return { key: 'sleeping', kw: home ?? Math.max(grid, 0) };
  return { key: 'grid', kw: Math.max(grid, 0) };
}

export type DayMoment = 'night' | 'day' | 'evening';

export function dayMoment(now: Date): DayMoment {
  const hour = now.getHours();
  if (hour >= 6 && hour < 18) return 'day';
  if (hour >= 18 && hour < 23) return 'evening';
  return 'night';
}

/** The contract warning when it is set to warn and the house is close to it or beyond. */
export function contractWarning(state: EnergyState): { level: 'near' | 'over'; kw: number; limit: number; ratio: number } | null {
  const contract = state.contract;
  if (!contract?.warn || (contract.level !== 'near' && contract.level !== 'over') || contract.grid_power_w === null) return null;
  return { level: contract.level, kw: contract.grid_power_w / 1000, limit: contract.power_kw, ratio: contract.ratio ?? contract.grid_power_w / 1000 / contract.power_kw };
}

/** A period total, or the energy known so far when a bucket is missing. */
export const totalOf = (total: EnergyHistoryTotal | undefined) =>
  total ? total.value ?? total.closed_value ?? total.partial_value ?? null : null;

export type EnergyFigures = {
  consumed: number | null;
  /** Share of the consumption from the sun (and the battery), in %. */
  fromSun: number | null;
  imported: number | null;
  exported: number | null;
  cost: number | null;
  costComplete: boolean;
};

export function figuresOf(result: EnergyHistoryResult | null): EnergyFigures {
  if (!result) return { consumed: null, fromSun: null, imported: null, exported: null, cost: null, costComplete: false };
  const sufficiency = result.kpis.self_sufficiency;
  return {
    consumed: totalOf(result.summary.consumption),
    fromSun: sufficiency && sufficiency.value !== null ? Math.round(sufficiency.value) : null,
    imported: totalOf(result.summary.grid_import),
    exported: totalOf(result.summary.grid_export),
    cost: result.cost ? result.cost.import_cost : null,
    costComplete: result.cost ? result.cost.complete : false,
  };
}

export type EnergyBar = { start: string; use: number | null; gen: number | null; future: boolean; current: boolean };

/**
 * The title of today's chart, told as the day (energia.html, «Oggi»): the sun covered the day and the evening
 * weighs more, or (without panels) the evening weighed more than the whole day. Only from hours already closed;
 * null when the day says nothing yet.
 */
export function dayStory(bars: EnergyBar[], hasSolar: boolean): 'sunDay' | 'eveningHeavy' | null {
  let dayUse = 0;
  let dayGen = 0;
  let dayHours = 0;
  let eveningUse = 0;
  let eveningHours = 0;
  for (const bar of bars) {
    if (bar.future || bar.current || bar.use === null) continue;
    const hour = new Date(bar.start).getHours();
    if (hour >= 7 && hour < 18) {
      dayUse += bar.use;
      dayGen += bar.gen ?? 0;
      dayHours += 1;
    } else if (hour >= 18 && hour < 23) {
      eveningUse += bar.use;
      eveningHours += 1;
    }
  }
  if (!dayHours || !eveningHours || dayUse <= 0) return null;
  if (hasSolar) return dayGen >= dayUse * 0.6 && eveningUse / eveningHours > dayUse / dayHours ? 'sunDay' : null;
  return eveningUse > dayUse ? 'eveningHeavy' : null;
}

/**
 * One bar for each bucket of the result: consumption and production. Today's chart always has 24 hours:
 * those still to come stay empty.
 */
export function barsOf(result: EnergyHistoryResult | null, hours = 0, now = new Date()): EnergyBar[] {
  const use = result?.series.consumption?.points ?? [];
  const gen = result?.series.production?.points ?? [];
  const base = use.length >= gen.length ? use : gen;
  const last = result?.series.consumption?.in_progress_last || result?.series.production?.in_progress_last;
  const bars: EnergyBar[] = base.map((point, index) => ({
    start: point.start,
    use: use[index]?.value ?? use[index]?.partial_value ?? null,
    gen: gen[index]?.value ?? gen[index]?.partial_value ?? null,
    future: false,
    current: Boolean(last) && index === base.length - 1,
  }));
  if (hours > bars.length) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    for (let hour = bars.length; hour < hours; hour += 1) {
      bars.push({ start: new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour).toISOString(), use: null, gen: null, future: true, current: false });
    }
  }
  return bars;
}

/** The change of the consumption against the previous period, in %, when it has a meaning. */
export function consumptionTrend(result: EnergyHistoryResult | null): number | null {
  const change = result?.previous?.comparison.series.consumption;
  return change && change.percent_change !== null ? Math.round(change.percent_change) : null;
}

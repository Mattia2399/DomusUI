import type { ClimateEndpointConfig, ClimateHouseConfig, ClimateOperatingMode, ClimateWeekday } from './climateModel';
import type { ClimateAutoResolution, ClimateExecutionPlan, ClimateStateResponse, ClimateZoneState } from '../../services/climateStateClient';
import type { ClimatePageCopy } from './climatePageCopy';

/*
 * What the Climate page shows (docs/design/app/clima.html), computed from the configuration and the
 * state of the engine. Pure: the page only draws it.
 */

/** monday…sunday in the configuration, 0 (Sunday) … 6 in Date.getDay(). */
export const WEEKDAY_OF_DAY: readonly ClimateWeekday[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
/** The order of the week on the page: Monday first. */
export const WEEK_ORDER: readonly number[] = [1, 2, 3, 4, 5, 6, 0];
/** As many colours as climatePage.css defines (--climate-profile-1…6). */
export const PROFILE_COLOURS = 6;

export type ClimateTone = 'heat' | 'cool' | 'off';
export type ZoneStatus = 'ok' | 'hot' | 'cold' | 'off' | 'unk' | 'down';
export type DeviceLineKind = '' | 'ok' | 'warn' | 'bad';

export function toneOf(mode: ClimateOperatingMode | undefined): ClimateTone {
  return mode === 'heating' ? 'heat' : mode === 'cooling' ? 'cool' : 'off';
}

/** 21 → "21°", 20.5 → "20,5°" (the decimal mark of the language). */
export function formatTarget(value: number | null | undefined, locale: string): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const digits = Number.isInteger(value) ? 0 : 1;
  return `${value.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })}°`;
}

/** A reading always with one decimal: 20.8 → "20,8". */
export function formatReading(value: number | null | undefined, locale: string): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return value.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export function profileColourIndex(config: ClimateHouseConfig, profileId: string | null | undefined): number {
  const index = config.profiles.findIndex((profile) => profile.id === profileId);
  return index < 0 ? 0 : (index % PROFILE_COLOURS) + 1;
}

const minutesOf = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

export type DaySegment = { from: number; to: number; profileId: string };

/**
 * The 24 hours of a day as stretches of one profile each. Before the first change of the day the
 * last profile of the day before still holds (as the engine resolves it). No change at all: none.
 */
export function daySegments(config: ClimateHouseConfig, day: number): DaySegment[] {
  const eventsOf = (index: number) =>
    [...(config.schedules.find((row) => row.day === WEEKDAY_OF_DAY[(index + 7) % 7])?.events ?? [])].sort((a, b) => a.time.localeCompare(b.time));
  const events = eventsOf(day);
  let carried: string | null = null;
  for (let back = 1; back <= 7 && carried === null; back += 1) {
    const before = eventsOf(day - back);
    if (before.length) carried = before[before.length - 1].profileId;
  }
  if (!events.length) return carried === null ? [] : [{ from: 0, to: 1440, profileId: carried }];
  const segments: DaySegment[] = [];
  let start = 0;
  let current = carried ?? events[events.length - 1].profileId;
  for (const event of events) {
    const at = minutesOf(event.time);
    if (at > start) segments.push({ from: start, to: at, profileId: current });
    start = at;
    current = event.profileId;
  }
  segments.push({ from: start, to: 1440, profileId: current });
  return segments;
}

export type HeroView = { tone: ClimateTone; titleKey: 'hero.heating' | 'hero.cooling' | 'hero.off'; line: string };

export function nowLine(state: ClimateStateResponse['preview'], c: ClimatePageCopy, now: Date): string {
  if (!state || state.house.operatingMode === 'off') return c('now.off');
  if (state.house.controlMode === 'manual') return c('now.manual');
  const resolution = state.autoResolution;
  if (!resolution || resolution.status === 'no_schedule') return c('now.noSchedule');
  if (resolution.status === 'timezone_unavailable') return c('now.noTimezone');
  if (resolution.status !== 'resolved' || !resolution.activeProfileName) return c('now.invalid');
  const next = resolution.nextEvent;
  if (!next) return c('now.profile', { profile: resolution.activeProfileName });
  const tomorrow = next.day !== WEEKDAY_OF_DAY[now.getDay()];
  return c(tomorrow ? 'now.nextTomorrow' : 'now.next', { profile: resolution.activeProfileName, time: next.time, next: next.profileName ?? '' });
}

export function heroView(state: ClimateStateResponse['preview'], c: ClimatePageCopy, now: Date): HeroView {
  const mode = state?.house.operatingMode ?? 'off';
  const tone = toneOf(mode);
  const titleKey = tone === 'heat' ? 'hero.heating' : tone === 'cool' ? 'hero.cooling' : 'hero.off';
  if (tone === 'off') return { tone, titleKey, line: nowLine(state, c, now) };
  const control = c(state?.house.controlMode === 'manual' ? 'ctl.manual' : 'ctl.auto');
  return { tone, titleKey, line: `${control} · ${nowLine(state, c, now)}` };
}

export type ZoneView = {
  id: string;
  name: string;
  temperature: string;
  humidity: string | null;
  off: boolean;
  target: number | null;
  /** "Obiettivo 21° · Comfort", or why there is none. */
  targetLine: { value: string | null; source: string };
  temporary: boolean;
  status: ZoneStatus;
  device: { kind: DeviceLineKind; text: string; icon: 'device' | 'check' | 'down' } | null;
  /** The plan Domus can send now, after a touch ("Con conferma"). */
  apply: ClimateExecutionPlan | null;
};

function endpointLabel(endpoint: ClimateEndpointConfig | undefined, c: ClimatePageCopy) {
  return c(`kind.${endpoint?.kind ?? 'other'}` as Parameters<ClimatePageCopy>[0]);
}

export function applicablePlan(response: ClimateStateResponse | null, zoneId: string): ClimateExecutionPlan | null {
  if (!response?.executionRuntime?.armed) return null;
  const plan = response.executionPreview?.plans.find((item) => item.zoneId === zoneId);
  return plan && plan.status === 'eligible' && plan.physicalExecutionAllowed && plan.actions.length > 0 ? plan : null;
}

function profileName(config: ClimateHouseConfig, resolution: ClimateAutoResolution | null | undefined, zone: ClimateZoneState): string | null {
  const id = zone.derived.effectiveTargetDetail?.profileId ?? resolution?.activeProfileId ?? null;
  return config.profiles.find((profile) => profile.id === id)?.name ?? resolution?.activeProfileName ?? null;
}

export function zoneView(
  config: ClimateHouseConfig,
  response: ClimateStateResponse | null,
  zoneId: string,
  c: ClimatePageCopy,
  locale: string,
): ZoneView | null {
  const zone = config.zones.find((item) => item.id === zoneId);
  if (!zone) return null;
  const preview = response?.preview ?? null;
  const state = preview?.zones.find((item) => item.zoneId === zoneId);
  const houseOff = !preview || preview.house.operatingMode === 'off';
  const roomOff = state?.intent.mode === 'off';
  const off = houseOff || roomOff;
  const target = off ? null : state?.derived.effectiveTarget ?? null;
  const override = !off && preview?.house.controlMode === 'auto' ? state?.override ?? null : null;

  let source: string;
  if (houseOff) source = c('zone.houseOff');
  else if (roomOff) source = c('zone.roomOff');
  else if (override) source = c('zone.until', { time: override.expiresAtLocalTime ?? '—' });
  else if (state?.derived.targetSource === 'manual') source = c('zone.manual');
  else if (target !== null) source = profileName(config, preview?.autoResolution, state!) ?? '';
  else source = c('zone.noTarget');

  const endpoints = config.endpoints.filter((endpoint) => zone.endpointIds.includes(endpoint.id));
  const terminals = state?.derived.terminals ?? [];
  const down = terminals.length > 0 && terminals.every((terminal) => !terminal.available);
  const apply = off ? null : applicablePlan(response, zoneId);
  const first = terminals[0];
  const firstEndpoint = endpoints.find((endpoint) => endpoint.id === first?.id) ?? endpoints[0];
  const label = endpointLabel(firstEndpoint, c);

  let device: ZoneView['device'] = null;
  if (down) device = { kind: 'bad', text: c('device.down'), icon: 'down' };
  else if (apply?.desired) device = { kind: 'warn', text: c('device.toApply', { value: formatTarget(apply.desired.targetTemperature, locale) }), icon: 'device' };
  else if (first && first.observedTarget !== null && !off) {
    const matches = target !== null && Math.abs(first.observedTarget - target) < 0.05;
    device = { kind: matches ? 'ok' : '', text: c('device.at', { device: label, value: formatTarget(first.observedTarget, locale) }), icon: matches ? 'check' : 'device' };
  } else if (firstEndpoint) device = { kind: '', text: label, icon: 'device' };

  const thermal = state?.derived.thermalStatus ?? 'unknown';
  const status: ZoneStatus = off
    ? 'off'
    : down
      ? 'down'
      : thermal === 'needs_heating'
        ? 'hot'
        : thermal === 'needs_cooling'
          ? 'cold'
          : thermal === 'satisfied'
            ? 'ok'
            : 'unk';

  const temperature = state?.observed.temperature ?? null;
  const humidity = state?.observed.humidity ?? null;
  return {
    id: zone.id,
    name: zone.name,
    temperature: formatReading(temperature, locale),
    humidity: humidity === null ? null : `${Math.round(humidity)}%`,
    off,
    target,
    targetLine: { value: target === null ? null : formatTarget(target, locale), source },
    temporary: Boolean(override),
    status,
    device,
    apply,
  };
}

export type AttentionItem = { zoneId: string; kind: 'device' | 'sensor'; title: string; detail: string };

/** What needs a look today: a device that does not answer, a temperature that does not arrive. */
export function attentionItems(config: ClimateHouseConfig, response: ClimateStateResponse | null, c: ClimatePageCopy): AttentionItem[] {
  const preview = response?.preview;
  if (!preview || preview.house.operatingMode === 'off') return [];
  const items: AttentionItem[] = [];
  for (const zone of config.zones) {
    const state = preview.zones.find((item) => item.zoneId === zone.id);
    if (!state || state.intent.mode === 'off') continue;
    const terminals = state.derived.terminals;
    if (terminals.length && terminals.every((terminal) => !terminal.available)) {
      const endpoint = config.endpoints.find((item) => item.id === terminals[0].id);
      items.push({ zoneId: zone.id, kind: 'device', title: c('attention.device', { room: zone.name, device: endpointLabel(endpoint, c).toLowerCase() }), detail: c('attention.deviceDetail') });
    } else if (state.observed.temperatureAvailability !== 'available') {
      items.push({ zoneId: zone.id, kind: 'sensor', title: c('attention.sensor', { room: zone.name }), detail: c('attention.sensorDetail') });
    }
  }
  return items;
}

/** The temperatures of a profile, room by room: "Soggiorno 21° · Camera 19°". */
export function profileSummary(config: ClimateHouseConfig, profileId: string, locale: string): string {
  const profile = config.profiles.find((item) => item.id === profileId);
  if (!profile) return '';
  return config.zones
    .filter((zone) => profile.zoneTargets[zone.id] !== undefined)
    .map((zone) => `${zone.name} ${formatTarget(profile.zoneTargets[zone.id], locale)}`)
    .join(' · ');
}

/** The local hh:mm a given number of minutes from now. */
export function clockIn(now: Date, minutes: number): string {
  const at = new Date(now.getTime() + minutes * 60_000);
  return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
}

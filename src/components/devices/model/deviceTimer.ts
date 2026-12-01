import type { DevicesTranslator } from '../../../i18n/devicesTranslations';
import type { DeviceModel } from './device';

/*
 * The switch-off timers of plugs, fans, humidifiers and lights. The integration runs
 * them and switches the device off itself; the page only shows and sets them.
 * Times are on this device's clock, corrected by the server's "now".
 */

export type DeviceTimer = {
  entityId: string;
  minutes: number;
  /** When the device switches off, in milliseconds on this device's clock. */
  endsAt: number;
};

export type ScheduledDeviceTimer = DeviceTimer & { startsAt: number };

/** The domains this interface can offer a timer for; an older server, that does not say, switches off all but lights. */
const KNOWN_TIMER_DOMAINS = ['switch', 'fan', 'humidifier', 'light'];

/**
 * What the server says it can switch off, in its answer or its events: with no payload, the demo,
 * which can do all this interface knows. Without the field, an older server: the domains of then,
 * no lights. With it, only those this interface knows as well.
 */
export function parseTimerDomains(payload?: unknown): ReadonlySet<string> {
  if (payload === undefined) return new Set(KNOWN_TIMER_DOMAINS);
  const domains = payload && typeof payload === 'object' ? (payload as { domains?: unknown }).domains : undefined;
  return new Set(KNOWN_TIMER_DOMAINS.filter((domain) => (Array.isArray(domains) ? domains.includes(domain) : domain !== 'light')));
}

export function canHaveTimer(model: DeviceModel, domains: ReadonlySet<string> = parseTimerDomains(null)) {
  return model.kind !== 'cover' && model.kind !== 'virtual' && domains.has(model.entityId.split('.')[0]);
}

/** The timers in an answer or an event of domusos/device_timers; null when it is not one. */
export function parseDeviceTimers(payload: unknown, receivedAt = Date.now()): Record<string, DeviceTimer> | null {
  if (!payload || typeof payload !== 'object') return null;
  const { now, timers } = payload as { now?: unknown; timers?: unknown };
  if (!Array.isArray(timers)) return null;
  const serverNow = typeof now === 'string' ? Date.parse(now) : NaN;
  const offset = Number.isFinite(serverNow) ? receivedAt - serverNow : 0;
  const result: Record<string, DeviceTimer> = {};
  timers.forEach((entry) => {
    if (!entry || typeof entry !== 'object') return;
    const { entity_id: entityId, minutes, ends_at: endsAt } = entry as Record<string, unknown>;
    const end = typeof endsAt === 'string' ? Date.parse(endsAt) : NaN;
    if (typeof entityId !== 'string' || typeof minutes !== 'number' || !Number.isFinite(end)) return;
    result[entityId] = { entityId, minutes, endsAt: end + offset };
  });
  return result;
}

/** Future timers are separate so older panels never mistake them for a running countdown. */
export function parseScheduledDeviceTimers(payload: unknown, receivedAt = Date.now()): Record<string, ScheduledDeviceTimer> | null {
  if (!payload || typeof payload !== 'object') return null;
  const { now, scheduled } = payload as { now?: unknown; scheduled?: unknown };
  if (!Array.isArray(scheduled)) return null;
  const serverNow = typeof now === 'string' ? Date.parse(now) : NaN;
  const offset = Number.isFinite(serverNow) ? receivedAt - serverNow : 0;
  const result: Record<string, ScheduledDeviceTimer> = {};
  scheduled.forEach((entry) => {
    if (!entry || typeof entry !== 'object') return;
    const { entity_id: entityId, minutes, started_at: startsAt, ends_at: endsAt } = entry as Record<string, unknown>;
    const start = typeof startsAt === 'string' ? Date.parse(startsAt) : NaN;
    const end = typeof endsAt === 'string' ? Date.parse(endsAt) : NaN;
    if (typeof entityId !== 'string' || !Number.isInteger(minutes) || !Number.isFinite(start) || !Number.isFinite(end)) return;
    result[entityId] = { entityId, minutes: minutes as number, startsAt: start + offset, endsAt: end + offset };
  });
  return result;
}

export function minutesLeft(timer: DeviceTimer, now: number) {
  // A response can arrive just after the server sampled "now". Rounding that
  // tiny gap up must not show more minutes than the person selected.
  return Math.max(1, Math.min(timer.minutes, Math.ceil((timer.endsAt - now) / 60_000)));
}

/** "15 min", "1 h", "1 h 20 min". */
export function formatTimerDuration(minutes: number, dt: DevicesTranslator) {
  if (minutes < 60) return dt('durationMinutes', { n: minutes });
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? dt('durationHoursMinutes', { h: hours, m: rest }) : dt('durationHours', { n: hours });
}

/** The status of a card with its timer: "86 W · spegne tra 47 min". */
export function withTimer(status: string, timer: DeviceTimer | null | undefined, now: number, dt: DevicesTranslator) {
  if (!timer || timer.endsAt <= now) return status;
  return dt('timerCard', { status, left: formatTimerDuration(minutesLeft(timer, now), dt) });
}

/** The quick choices of the panel: up to two hours. Longer ones are chosen in the sheet. */
export const PANEL_TIMER_PRESETS = [15, 30, 60, 120] as const;
/** The quick choices of the sheet. */
export const SHEET_TIMER_PRESETS = [15, 30, 60, 120, 240, 480] as const;

/** A quick choice in words: "15 min", "1 ora", "2 ore". */
export function presetLabel(minutes: number, dt: DevicesTranslator) {
  if (minutes % 60 !== 0) return formatTimerDuration(minutes, dt);
  const hours = minutes / 60;
  return hours === 1 ? dt('timerHourOne') : dt('timerHoursMany', { n: hours });
}

/** "21:40", on this device's clock. */
export function clockTime(at: number, locale: string) {
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(at);
}

/** How many calendar days after `now` a moment falls: 0 today, 1 tomorrow. */
export function daysFrom(now: number, at: number) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const day = new Date(at);
  day.setHours(0, 0, 0, 0);
  return Math.round((day.getTime() - start.getTime()) / 86_400_000);
}

/** The day a timer starts, as it is said: "oggi", "domani", "sabato 22". */
export function startDay(at: number, now: number, locale: string, dt: DevicesTranslator) {
  const days = daysFrom(now, at);
  if (days === 0) return dt('timerDayToday');
  if (days === 1) return dt('timerDayTomorrow');
  return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric' }).format(at);
}

const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** The day a timer starts, as short as a card needs: "Oggi", "Domani", "Sab 21". */
export function shortStartDay(at: number, now: number, locale: string, dt: DevicesTranslator) {
  const days = daysFrom(now, at);
  if (days === 0) return capitalize(dt('timerDayToday'));
  if (days === 1) return capitalize(dt('timerDayTomorrow'));
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(at).replace(/\.$/, '');
  return `${capitalize(weekday)} ${new Date(at).getDate()}`;
}

/**
 * The status of a card with a timer still to start. On the card, where the room is little, only
 * the day and the hour: "Domani 07:00" (the grey icon says it is off). Whole in what a screen
 * reader says: "Spenta · si accende domani alle 07:00".
 */
export function withScheduledTimer(status: string, scheduled: ScheduledDeviceTimer | null | undefined, now: number, locale: string, dt: DevicesTranslator, form: 'short' | 'spoken' = 'spoken') {
  if (!scheduled || scheduled.startsAt <= now) return status;
  const time = clockTime(scheduled.startsAt, locale);
  if (form === 'short') return dt('timerCardScheduledShort', { day: shortStartDay(scheduled.startsAt, now, locale, dt), time });
  return dt('timerCardScheduled', { status, day: startDay(scheduled.startsAt, now, locale, dt), time });
}

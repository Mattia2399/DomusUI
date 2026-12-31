import type { MockEntityStateMap } from '../types/ha';
import {
  CALENDAR_FEATURE_CREATE_EVENT,
  CALENDAR_FEATURE_DELETE_EVENT,
  CALENDAR_FEATURE_UPDATE_EVENT,
  isIrrigationCalendarEvent,
  isWasteCalendarEvent,
  parseWasteTypeStyles,
  WASTE_TYPES_ATTRIBUTE,
  wasteTypeStyleForEvent,
  type CalendarAgendaEvent,
  type CalendarEventDraft,
  type WasteTypeStyleMap,
} from './calendarClient';

/*
 * The calendars of the house, all together, for the panel and the page of the calendar
 * (docs/design/calendario/calendario.html). Pure: the days are "YYYY-MM-DD" in local time.
 */

/** An entity of Home Assistant that holds events. */
export type CalendarEntityInfo = {
  entityId: string;
  name: string;
  features: number;
  available: boolean;
  wasteTypes: WasteTypeStyleMap;
};

/** What the household sees as one calendar: an entity, or what Domus writes in its own (waste, irrigation). */
export type HouseCalendar = {
  id: string;
  kind: 'calendar' | 'waste' | 'irrigation';
  /** Empty for waste and irrigation: their name is a word of the app. */
  name: string;
  color: string;
  canCreate: boolean;
};

export type HouseEvent = {
  key: string;
  uid: string;
  entityId: string;
  calendarId: string;
  kind: HouseCalendar['kind'];
  color: string;
  /** The colour of the kind of waste, for its icon. */
  iconColor?: string;
  title: string;
  location?: string;
  description?: string;
  start: Date;
  /** For an event of whole days, midnight after the last one. */
  end: Date;
  allDay: boolean;
  firstDay: string;
  lastDay: string;
  recurring: boolean;
  canUpdate: boolean;
  canDelete: boolean;
};

export const WASTE_CALENDAR_ID = 'domus:waste';
export const IRRIGATION_CALENDAR_ID = 'domus:irrigation';
/** How the engine of the irrigation ends the titles it writes in the calendar. */
const IRRIGATION_SUFFIX = ' · Irrigation';
export const WASTE_COLOR = '#34a853';
export const IRRIGATION_COLOR = '#0e9f6e';
/** No red: it means an error. No green: waste and irrigation have it. */
export const CALENDAR_COLORS = ['#0a84ff', '#bf5af2', '#30b0c7', '#ff6fa5', '#ff9f0a', '#5e5ce6', '#a2845e', '#d6a400'] as const;

const pad = (value: number) => String(value).padStart(2, '0');
export const isoDay = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
/** Noon, so that no change of the clocks moves the day. */
export const dayDate = (day: string) => new Date(`${day}T12:00:00`);
const midnight = (day: string) => new Date(`${day}T00:00:00`);

export function addDays(day: string, count: number) {
  const date = dayDate(day);
  date.setDate(date.getDate() + count);
  return isoDay(date);
}

export const mondayOf = (day: string) => addDays(day, -((dayDate(day).getDay() + 6) % 7));
export const daysFrom = (day: string, count: number) => Array.from({ length: count }, (_, index) => addDays(day, index));
export const daysBetween = (first: string, last: string) => Math.round((dayDate(last).getTime() - dayDate(first).getTime()) / 86_400_000);

/** The whole weeks that hold the month of a day. */
export function monthDays(day: string) {
  const first = `${day.slice(0, 8)}01`;
  const start = mondayOf(first);
  const length = new Date(dayDate(first).getFullYear(), dayDate(first).getMonth() + 1, 0).getDate();
  return daysFrom(start, Math.ceil((daysBetween(start, first) + length) / 7) * 7);
}

/** The same place in another month: its first day, or today when it is the month of today. */
export function shiftMonth(day: string, count: number, today: string) {
  const date = dayDate(`${day.slice(0, 8)}01`);
  date.setMonth(date.getMonth() + count);
  const first = isoDay(date);
  return first.slice(0, 7) === today.slice(0, 7) ? today : first;
}

const isHex = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

/** "r g b" of a hex colour, as the accent of a panel wants it. */
export const rgbOf = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)).join(' ');

/**
 * A colour for each calendar, the same on every screen: the one chosen in Home Assistant, or one that
 * depends on the entity, so that adding a calendar does not change the others.
 */
export function calendarColors(entityIds: readonly string[], chosen: Readonly<Record<string, string>> = {}) {
  const colors: Record<string, string> = {};
  const taken = new Set<string>();
  entityIds.forEach((id) => {
    if (!isHex(chosen[id])) return;
    colors[id] = chosen[id].toLowerCase();
    taken.add(colors[id]);
  });
  [...entityIds].sort().forEach((id) => {
    if (colors[id]) return;
    let hash = 0;
    for (const letter of id) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
    const from = hash % CALENDAR_COLORS.length;
    const ordered = CALENDAR_COLORS.map((_, index) => CALENDAR_COLORS[(from + index) % CALENDAR_COLORS.length]);
    colors[id] = ordered.find((color) => !taken.has(color)) ?? ordered[0];
    taken.add(colors[id]);
  });
  return colors;
}

/** The calendars Home Assistant has, by name. */
export function listCalendarEntities(states: MockEntityStateMap): CalendarEntityInfo[] {
  return Object.entries(states)
    .filter(([entityId]) => entityId.startsWith('calendar.'))
    .map(([entityId, entity]) => {
      const attributes = entity.rawAttributes ?? {};
      const name = typeof attributes.friendly_name === 'string' ? attributes.friendly_name.trim() : '';
      const features = typeof entity.supportedFeatures === 'number' ? entity.supportedFeatures : attributes.supported_features;
      return {
        entityId,
        name: name || entityId.slice('calendar.'.length).replace(/_/g, ' '),
        features: typeof features === 'number' ? features : 0,
        available: entity.state !== 'unavailable',
        wasteTypes: parseWasteTypeStyles(attributes[WASTE_TYPES_ATTRIBUTE]),
      };
    })
    .sort((first, second) => first.name.localeCompare(second.name));
}

/**
 * The next event as the states of the calendars say it (message, start_time): enough for a line, without
 * asking for the events. Null without calendars; an empty title when nothing is planned.
 */
export function readNextCalendarEvent(states: MockEntityStateMap, now: Date): { title: string; start: Date; allDay: boolean } | null {
  const entities = listCalendarEntities(states).filter((entity) => entity.available);
  if (entities.length === 0) return null;
  const events = entities.flatMap(({ entityId }) => {
    const { message, start_time: start, end_time: end, all_day: allDay } = states[entityId]?.rawAttributes ?? {};
    // What the garden does by itself is not an appointment.
    if (typeof message !== 'string' || typeof start !== 'string' || message.endsWith(IRRIGATION_SUFFIX)) return [];
    const from = new Date(start.replace(' ', 'T'));
    const to = typeof end === 'string' ? new Date(end.replace(' ', 'T')) : from;
    return Number.isFinite(from.getTime()) && to > now ? [{ title: message, start: from, allDay: allDay === true }] : [];
  });
  return events.sort((first, second) => first.start.getTime() - second.start.getTime())[0] ?? { title: '', start: now, allDay: true };
}

function readMoment(value: string, allDay: boolean) {
  const date = allDay ? midnight(value.slice(0, 10)) : new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

/** One event of an entity as the calendar shows it, or null when its dates cannot be read. */
export function toHouseEvent(event: CalendarAgendaEvent, entity: CalendarEntityInfo, color: string): HouseEvent | null {
  const start = readMoment(event.start, event.allDay);
  const read = readMoment(event.end, event.allDay);
  if (!start || !read) return null;
  const end = read < start ? start : read;
  const firstDay = isoDay(start);
  // The end is not part of the event: what finishes at midnight belongs to the day before.
  const lastDay = end > start ? isoDay(new Date(end.getTime() - 1)) : firstDay;
  const kind = isWasteCalendarEvent(event) ? 'waste' : isIrrigationCalendarEvent(event) ? 'irrigation' : 'calendar';
  const free = kind === 'calendar' && !event.recurring && !event.anonymous;
  return {
    key: `${entity.entityId}|${event.uid}|${event.start}`,
    uid: event.uid,
    entityId: entity.entityId,
    calendarId: kind === 'waste' ? WASTE_CALENDAR_ID : kind === 'irrigation' ? IRRIGATION_CALENDAR_ID : entity.entityId,
    kind,
    color: kind === 'waste' ? WASTE_COLOR : kind === 'irrigation' ? IRRIGATION_COLOR : color,
    iconColor: kind === 'waste' ? wasteTypeStyleForEvent(event, entity.wasteTypes)?.color : undefined,
    // The engine writes "Prato · Irrigation": its calendar already says the second part.
    title: kind === 'irrigation' && event.summary.endsWith(IRRIGATION_SUFFIX) ? event.summary.slice(0, -IRRIGATION_SUFFIX.length) : event.summary,
    location: event.location,
    description: kind === 'irrigation' ? undefined : event.description,
    start,
    end,
    allDay: event.allDay,
    firstDay,
    lastDay,
    recurring: Boolean(event.recurring),
    canUpdate: free && (entity.features & CALENDAR_FEATURE_UPDATE_EVENT) !== 0,
    canDelete: free && (entity.features & CALENDAR_FEATURE_DELETE_EVENT) !== 0,
  };
}

/** The calendars to show: the entities, then waste and irrigation when Domus writes them. */
export function houseCalendars(entities: readonly CalendarEntityInfo[], events: readonly HouseEvent[], colors: Readonly<Record<string, string>>): HouseCalendar[] {
  const list: HouseCalendar[] = entities.map((entity) => ({
    id: entity.entityId,
    kind: 'calendar',
    name: entity.name,
    color: colors[entity.entityId],
    canCreate: entity.available && (entity.features & CALENDAR_FEATURE_CREATE_EVENT) !== 0,
  }));
  if (events.some((event) => event.kind === 'waste') || entities.some((entity) => Object.keys(entity.wasteTypes).length > 0)) {
    list.push({ id: WASTE_CALENDAR_ID, kind: 'waste', name: '', color: WASTE_COLOR, canCreate: false });
  }
  if (events.some((event) => event.kind === 'irrigation')) {
    list.push({ id: IRRIGATION_CALENDAR_ID, kind: 'irrigation', name: '', color: IRRIGATION_COLOR, canCreate: false });
  }
  return list;
}

/** The events of a day: first those of several days, then the whole day, then by time. */
export function eventsOn(events: readonly HouseEvent[], day: string) {
  const long = (event: HouseEvent) => (event.lastDay > event.firstDay ? 0 : event.allDay ? 1 : 2);
  return events
    .filter((event) => event.firstDay <= day && day <= event.lastDay)
    .sort((first, second) => long(first) - long(second) || first.start.getTime() - second.start.getTime() || first.title.localeCompare(second.title));
}

export const isPast = (event: HouseEvent, day: string, now: Date) => day < isoDay(now) || (day === isoDay(now) && !event.allDay && event.end <= now);

/** What is happening or comes next: with a time, and not what the garden does by itself. */
export function nextEvent(events: readonly HouseEvent[], now: Date) {
  return events
    .filter((event) => !event.allDay && event.kind !== 'irrigation' && event.end > now)
    .sort((first, second) => first.start.getTime() - second.start.getTime())[0] ?? null;
}

export type HourBlock = { event: HouseEvent; from: number; to: number; column: number; columns: number };

/** The events with a time in a day, in minutes, side by side when they overlap. */
export function hourBlocks(events: readonly HouseEvent[], day: string): HourBlock[] {
  const minutes = (date: Date, edge: number) => {
    const at = isoDay(date);
    return at < day ? 0 : at > day ? edge : date.getHours() * 60 + date.getMinutes();
  };
  const timed = eventsOn(events, day)
    .filter((event) => !event.allDay)
    .map((event) => {
      const from = minutes(event.start, 0);
      return { event, from, to: Math.max(minutes(event.end, 1440), from + 15) };
    })
    .sort((first, second) => first.from - second.from || second.to - first.to);
  const blocks: HourBlock[] = [];
  let group: HourBlock[] = [];
  let end = -1;
  const close = () => {
    const columns = Math.max(0, ...group.map((block) => block.column)) + 1;
    group.forEach((block) => blocks.push({ ...block, columns }));
    group = [];
  };
  timed.forEach((entry) => {
    if (entry.from >= end) close();
    let column = 0;
    while (group.some((block) => block.column === column && block.to > entry.from)) column += 1;
    group.push({ ...entry, column, columns: 1 });
    end = Math.max(end, entry.to);
  });
  close();
  return blocks;
}

export type CalendarForm = {
  /** The event being changed; without it, a new one. */
  uid?: string;
  entityId: string;
  title: string;
  allDay: boolean;
  day: string;
  lastDay: string;
  from: string;
  to: string;
  location: string;
  notes: string;
};

export type CalendarFormProblem = 'title' | 'day' | 'end';

const clockOf = (date: Date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;

/** A new event on a day: the next whole hour today, 17:00 on another day; one hour long. */
export function newCalendarForm(entityId: string, day: string, now: Date): CalendarForm {
  const hour = day === isoDay(now) ? Math.min(22, now.getHours() + 1) : 17;
  return { entityId, title: '', allDay: false, day, lastDay: day, from: `${pad(hour)}:00`, to: `${pad(hour + 1)}:00`, location: '', notes: '' };
}

export function formOfEvent(event: HouseEvent): CalendarForm {
  return {
    uid: event.uid,
    entityId: event.entityId,
    title: event.title,
    allDay: event.allDay,
    day: event.firstDay,
    // What ends at midnight ends on the day after its last one.
    lastDay: event.allDay ? event.lastDay : isoDay(event.end),
    from: event.allDay ? '17:00' : clockOf(event.start),
    to: event.allDay ? '18:00' : clockOf(event.end),
    location: event.location ?? '',
    notes: event.description ?? '',
  };
}

export function checkCalendarForm(form: CalendarForm): CalendarFormProblem | null {
  if (!form.title.trim()) return 'title';
  if (!form.day || !form.lastDay) return 'day';
  if (form.lastDay < form.day) return 'end';
  if (form.allDay) return null;
  if (!form.from || !form.to) return 'end';
  return midnightAt(form.lastDay, form.to) > midnightAt(form.day, form.from) ? null : 'end';
}

const midnightAt = (day: string, clock: string) => new Date(`${day}T${clock}:00`);

/** What Home Assistant saves: whole days end on the day after, times carry their zone. */
export function draftOfForm(form: CalendarForm): CalendarEventDraft {
  return {
    summary: form.title.trim(),
    start: form.allDay ? form.day : midnightAt(form.day, form.from).toISOString(),
    end: form.allDay ? addDays(form.lastDay, 1) : midnightAt(form.lastDay, form.to).toISOString(),
    allDay: form.allDay,
    location: form.location.trim() || undefined,
    description: form.notes.trim() || undefined,
  };
}

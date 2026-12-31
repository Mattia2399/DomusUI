export const CALENDAR_FEATURE_CREATE_EVENT = 1;
export const CALENDAR_FEATURE_DELETE_EVENT = 2;
export const CALENDAR_FEATURE_UPDATE_EVENT = 4;
export const IRRIGATION_CALENDAR_UID_PREFIX = 'domus-ui-irrigation:';
export const WASTE_CALENDAR_UID_PREFIX = 'domus-ui-waste:';
export const CALENDAR_UPCOMING_EVENTS_ATTRIBUTE = '__domus_ui_calendar_events';

export type CalendarAgendaEvent = {
  uid: string;
  summary: string;
  description?: string;
  location?: string;
  start: string;
  end: string;
  allDay: boolean;
  /** One of a series: Domus reads it, it does not change it. */
  recurring?: boolean;
  /** Home Assistant gave it no uid: it can only be read. */
  anonymous?: boolean;
};

export type CalendarEventDraft = Omit<CalendarAgendaEvent, 'uid' | 'recurring' | 'anonymous'>;

export function isIrrigationCalendarEvent(event: Pick<CalendarAgendaEvent, 'uid'>) {
  return event.uid.startsWith(IRRIGATION_CALENDAR_UID_PREFIX);
}

export function isWasteCalendarEvent(event: Pick<CalendarAgendaEvent, 'uid'>) {
  return event.uid.startsWith(WASTE_CALENDAR_UID_PREFIX);
}

export const WASTE_TYPES_ATTRIBUTE = 'domus_waste_types';

export type WasteTypeStyle = {
  name: string;
  icon: string;
  color: string;
};

export type WasteTypeStyleMap = Record<string, WasteTypeStyle>;

/** Waste rows use `domus-ui-waste:<type id>:<date>` as their UID. */
export function wasteTypeIdFromUid(uid: string) {
  if (!uid.startsWith(WASTE_CALENDAR_UID_PREFIX)) return undefined;
  return uid.slice(WASTE_CALENDAR_UID_PREFIX.length).split(':')[0] || undefined;
}

export function parseWasteTypeStyles(value: unknown): WasteTypeStyleMap {
  if (!isRecord(value)) return {};
  const styles: WasteTypeStyleMap = {};
  for (const [id, entry] of Object.entries(value)) {
    if (!isRecord(entry)) continue;
    const color = readText(entry.color);
    if (!color || !/^#[0-9a-f]{6}$/i.test(color)) continue;
    styles[id] = { name: readText(entry.name) ?? id, icon: readText(entry.icon) ?? '', color };
  }
  return styles;
}

export function wasteTypeStyleForEvent(event: Pick<CalendarAgendaEvent, 'uid'>, styles: WasteTypeStyleMap) {
  const typeId = wasteTypeIdFromUid(event.uid);
  return typeId ? styles[typeId] : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function readText(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function readDateBoundary(value: unknown) {
  if (typeof value === 'string') return readText(value);
  if (!isRecord(value)) return undefined;
  return readText(value.dateTime) ?? readText(value.date);
}

function parseCalendarEvent(value: unknown, index: number): CalendarAgendaEvent | null {
  if (!isRecord(value)) return null;
  const start = readDateBoundary(value.start ?? value.dtstart);
  const end = readDateBoundary(value.end ?? value.dtend);
  const summary = readText(value.summary) ?? readText(value.message);
  if (!start || !end || !summary) return null;
  const ownUid = readText(value.uid);
  const uid = ownUid ?? `${start}-${end}-${summary}-${index}`;
  const allDay = value.all_day === true || (!start.includes('T') && !start.includes(' '));
  return {
    uid,
    summary,
    description: readText(value.description),
    location: readText(value.location),
    start,
    end,
    allDay,
    ...(readText(value.rrule) || readText(value.recurrence_id) ? { recurring: true } : null),
    ...(ownUid ? null : { anonymous: true }),
  };
}

export function parseCalendarAgendaPayload(payload: unknown): CalendarAgendaEvent[] {
  const source = isRecord(payload) && Array.isArray(payload.events)
    ? payload.events
    : Array.isArray(payload)
      ? payload
      : [];
  return source
    .map(parseCalendarEvent)
    .filter((event): event is CalendarAgendaEvent => event !== null)
    .sort((first, second) => first.start.localeCompare(second.start));
}

export function buildCalendarWindow(reference = new Date()) {
  const start = new Date(reference);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  return { start: start.toISOString(), end: end.toISOString() };
}

export function buildCalendarSubscribeMessage(entityId: string, reference = new Date()) {
  const window = buildCalendarWindow(reference);
  return {
    type: 'calendar/event/subscribe',
    entity_id: entityId,
    start: window.start,
    end: window.end,
  };
}

function eventPayload(event: CalendarEventDraft) {
  return {
    start: event.start,
    end: event.end,
    summary: event.summary.trim(),
    ...(event.description?.trim() ? { description: event.description.trim() } : null),
    ...(event.location?.trim() ? { location: event.location.trim() } : null),
  };
}

export function buildCalendarCreateMessage(entityId: string, event: CalendarEventDraft) {
  return { type: 'calendar/event/create', entity_id: entityId, event: eventPayload(event) };
}

export function buildCalendarUpdateMessage(entityId: string, uid: string, event: CalendarEventDraft) {
  return { type: 'calendar/event/update', entity_id: entityId, uid, event: eventPayload(event) };
}

export function buildCalendarDeleteMessage(entityId: string, uid: string) {
  return { type: 'calendar/event/delete', entity_id: entityId, uid };
}

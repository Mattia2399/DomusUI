/*
 * Rifiuti in Casa (docs/design/app/casa.html, REGOLE-app.md §6): what the sheet shows and how the page
 * "Raccolta rifiuti" changes the document of the Core (domusos/waste_collection). Pure functions, shared
 * by the sheet, the page and their tests. Only real data: the days come from the preview of the Core.
 */
import { WEEKDAY_IDS, type WeekdayId } from '../../../components/ui/GlassWeekdays';
import {
  WASTE_CALENDAR_UID_PREFIX,
  type WasteCollectionDocument,
  type WasteCollectionPreview,
  type WasteException,
  type WasteFixedRule,
  type WasteSource,
  type WasteType,
} from '../../../services/wasteCollectionClient';

/** How many days the Casa sheet asks the Core for: today, tomorrow and the next ritiri after them. */
export const WASTE_PREVIEW_DAYS = 14;
/** How many collection days "Prossimi ritiri" lists (casa.html). */
export const UPCOMING_DAYS = 4;
/** The colours offered for a kind of waste; another one already saved stays among them. */
export const WASTE_TYPE_COLORS = ['#22c55e', '#3b82f6', '#eab308', '#14b8a6', '#64748b', '#f97316', '#a855f7', '#ef4444', '#ec4899', '#84cc16'] as const;
/** How often a rule repeats, in the page; the Core accepts up to 52 weeks and keeps any saved value. */
export const INTERVAL_CHOICES = [1, 2, 3, 4] as const;

export function createWasteId(prefix: string) {
  const random = globalThis.crypto?.randomUUID?.().slice(0, 8) ?? Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}

/** YYYY-MM-DD of a local day. */
export function localIso(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** A local day at noon, clear of the changes of the clock. */
export function dayAt(reference: Date, offset: number) {
  const date = new Date(reference);
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offset);
  return date;
}

export function weekdayOf(date: Date): WeekdayId {
  return WEEKDAY_IDS[(date.getDay() + 6) % 7];
}

/**
 * Older documents linked titles of a calendar per source; the page keeps one list of other names for
 * each kind, so those titles become its other names (as the page of Impostazioni always did).
 */
export function foldMappingsIntoAliases(document: WasteCollectionDocument): WasteCollectionDocument {
  if (document.mappings.length === 0) return document;
  const wasteTypes = document.wasteTypes.map((wasteType) => {
    const known = new Set([wasteType.name, ...wasteType.aliases].map((item) => item.trim().toLocaleLowerCase()));
    const aliases = [...wasteType.aliases];
    for (const mapping of document.mappings) {
      const match = mapping.match.trim();
      if (mapping.wasteTypeId !== wasteType.id || !match || known.has(match.toLocaleLowerCase())) continue;
      known.add(match.toLocaleLowerCase());
      aliases.push(match);
    }
    return { ...wasteType, aliases };
  });
  return { ...document, wasteTypes, mappings: [] };
}

/* ---------- The days of the preview ---------- */

export type WasteDayItem = { key: string; typeId: string; name: string };

/** The kind of a day of the preview: its uid is `domus-ui-waste:<type>:<day>` (the Core, manager.py). */
export function typeIdOfEvent(uid: string) {
  if (!uid.startsWith(WASTE_CALENDAR_UID_PREFIX)) return '';
  const rest = uid.slice(WASTE_CALENDAR_UID_PREFIX.length);
  const cut = rest.lastIndexOf(':');
  return cut === -1 ? rest : rest.slice(0, cut);
}

/** What passes on each day, as the Core resolved it (fixed days, calendars and exceptions together). */
export function itemsByDay(preview: WasteCollectionPreview | null | undefined): Map<string, WasteDayItem[]> {
  const days = new Map<string, WasteDayItem[]>();
  for (const event of preview?.events ?? []) {
    const day = event.start.slice(0, 10);
    const items = days.get(day) ?? [];
    items.push({ key: event.uid || `${day}-${items.length}`, typeId: typeIdOfEvent(event.uid), name: event.summary });
    days.set(day, items);
  }
  return days;
}

export type WasteCollectionDay = { iso: string; date: Date; items: WasteDayItem[] };

/** "Stasera porta fuori": what passes tomorrow. */
export function tonightOf(days: Map<string, WasteDayItem[]>, now: Date): WasteCollectionDay {
  const date = dayAt(now, 1);
  const iso = localIso(date);
  return { iso, date, items: days.get(iso) ?? [] };
}

/** The first collection after tomorrow, for the line under "Niente da portare fuori". */
export function nextAfterTomorrow(days: Map<string, WasteDayItem[]>, now: Date, horizon = WASTE_PREVIEW_DAYS): WasteCollectionDay | null {
  for (let offset = 2; offset < horizon; offset += 1) {
    const date = dayAt(now, offset);
    const items = days.get(localIso(date));
    if (items?.length) return { iso: localIso(date), date, items };
  }
  return null;
}

/** "Prossimi ritiri": the days with a collection after tomorrow, at most `limit` (casa.html: four). */
export function upcomingDays(days: Map<string, WasteDayItem[]>, now: Date, limit = UPCOMING_DAYS, horizon = WASTE_PREVIEW_DAYS): WasteCollectionDay[] {
  const out: WasteCollectionDay[] = [];
  for (let offset = 2; offset < horizon && out.length < limit; offset += 1) {
    const date = dayAt(now, offset);
    const items = days.get(localIso(date));
    if (items?.length) out.push({ iso: localIso(date), date, items });
  }
  return out;
}

/** Today and the six days after it, for the week of the sheet and of the page. */
export function weekFrom(now: Date) {
  return Array.from({ length: 7 }, (_, offset) => {
    const date = dayAt(now, offset);
    return { iso: localIso(date), date };
  });
}

/* ---------- The document: kinds, rules, calendars, exceptions ---------- */

export type TypeRule = { sourceId: string; rule: WasteFixedRule };

/** The fixed rules of a kind, with the source each one lives in. */
export function rulesOfType(document: WasteCollectionDocument, typeId: string): TypeRule[] {
  return document.sources
    .filter((source) => source.kind === 'fixed')
    .flatMap((source) => source.rules.filter((rule) => rule.wasteTypeId === typeId).map((rule) => ({ sourceId: source.id, rule })));
}

export function calendarSources(document: WasteCollectionDocument): WasteSource[] {
  return document.sources.filter((source) => source.kind === 'calendar');
}

export function hasActiveCalendar(document: WasteCollectionDocument) {
  return calendarSources(document).some((source) => source.enabled && source.entityIds.length > 0);
}

/** A new rule: the days chosen, every week, counted from the first of them. */
export function newRule(typeId: string, weekdays: WeekdayId[] = [], today = new Date()): WasteFixedRule {
  return { id: createWasteId('rule'), wasteTypeId: typeId, enabled: true, weekdays, intervalWeeks: 1, anchorDate: localIso(today), startDate: '', endDate: '' };
}

/** The day to count "every N weeks" from, when it starts: the next of the chosen days. */
export function nextDayOf(weekdays: readonly string[], today = new Date()) {
  for (let offset = 0; offset < 7; offset += 1) {
    const date = dayAt(today, offset);
    if (weekdays.includes(weekdayOf(date))) return localIso(date);
  }
  return localIso(today);
}

export function newType(document: WasteCollectionDocument, name: string): WasteType {
  const used = new Set(document.wasteTypes.map((item) => item.color.toLowerCase()));
  const color = WASTE_TYPE_COLORS.find((item) => !used.has(item)) ?? WASTE_TYPE_COLORS[document.wasteTypes.length % WASTE_TYPE_COLORS.length];
  return { id: createWasteId('type'), name, icon: 'mdi:trash-can', color, aliases: [] };
}

/**
 * Saves a kind with its rules: the kind replaced or added; its rules in the sources they come from,
 * the new ones in the first fixed source (made when there is none, named `fixedSourceName`). Rules of
 * other kinds are untouched.
 */
export function withType(document: WasteCollectionDocument, wasteType: WasteType, rules: readonly TypeRule[], fixedSourceName = 'Domus'): WasteCollectionDocument {
  const exists = document.wasteTypes.some((item) => item.id === wasteType.id);
  const wasteTypes = exists ? document.wasteTypes.map((item) => (item.id === wasteType.id ? wasteType : item)) : [...document.wasteTypes, wasteType];
  let sources = document.sources.map((source) =>
    source.kind === 'fixed' ? { ...source, rules: source.rules.filter((rule) => rule.wasteTypeId !== wasteType.id) } : source,
  );
  const fixedIds = new Set(sources.filter((source) => source.kind === 'fixed').map((source) => source.id));
  let homeId = sources.find((source) => source.kind === 'fixed')?.id;
  if (!homeId && rules.length) {
    homeId = createWasteId('fixed');
    sources = [...sources, { id: homeId, kind: 'fixed', name: fixedSourceName, enabled: true, entityIds: [], rules: [] }];
    fixedIds.add(homeId);
  }
  for (const { sourceId, rule } of rules) {
    const target = fixedIds.has(sourceId) ? sourceId : homeId!;
    sources = sources.map((source) => (source.id === target ? { ...source, rules: [...source.rules, { ...rule, wasteTypeId: wasteType.id }] } : source));
  }
  return { ...document, wasteTypes, sources };
}

/** How many rules and exceptions go with a kind when it is deleted. */
export function linkedToType(document: WasteCollectionDocument, typeId: string) {
  return rulesOfType(document, typeId).length + document.exceptions.filter((item) => item.wasteTypeId === typeId).length;
}

export function withoutType(document: WasteCollectionDocument, typeId: string): WasteCollectionDocument {
  return {
    ...document,
    wasteTypes: document.wasteTypes.filter((item) => item.id !== typeId),
    sources: document.sources.map((source) => ({ ...source, rules: source.rules.filter((rule) => rule.wasteTypeId !== typeId) })),
    mappings: document.mappings.filter((mapping) => mapping.wasteTypeId !== typeId),
    exceptions: document.exceptions.filter((exception) => exception.wasteTypeId !== typeId),
  };
}

export function withCalendar(document: WasteCollectionDocument, entityId: string, name: string): WasteCollectionDocument {
  return { ...document, sources: [...document.sources, { id: createWasteId('calendar'), kind: 'calendar', name, enabled: true, entityIds: [entityId], rules: [] }] };
}

export function withSource(document: WasteCollectionDocument, sourceId: string, patch: Partial<WasteSource>): WasteCollectionDocument {
  return { ...document, sources: document.sources.map((source) => (source.id === sourceId ? { ...source, ...patch } : source)) };
}

export function withoutSource(document: WasteCollectionDocument, sourceId: string): WasteCollectionDocument {
  return {
    ...document,
    sources: document.sources.filter((source) => source.id !== sourceId),
    mappings: document.mappings.filter((mapping) => mapping.sourceId !== sourceId),
  };
}

export function withException(document: WasteCollectionDocument, exception: WasteException): WasteCollectionDocument {
  const exists = document.exceptions.some((item) => item.id === exception.id);
  return { ...document, exceptions: exists ? document.exceptions.map((item) => (item.id === exception.id ? exception : item)) : [...document.exceptions, exception] };
}

export function withoutException(document: WasteCollectionDocument, exceptionId: string): WasteCollectionDocument {
  return { ...document, exceptions: document.exceptions.filter((item) => item.id !== exceptionId) };
}

/** The exceptions in the order of their days. */
export function sortedExceptions(document: WasteCollectionDocument) {
  return [...document.exceptions].sort((first, second) => first.date.localeCompare(second.date));
}

/** What the reminder needs to start: at least a person, or the technical targets of an old configuration. */
export function reminderHasRecipients(document: WasteCollectionDocument) {
  return document.notifications.mode === 'legacy' ? document.notifications.legacyTargetCount > 0 : document.notifications.recipients.length > 0;
}

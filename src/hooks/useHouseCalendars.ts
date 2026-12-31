import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { MockEntityStateMap } from '../types/ha';
import { useCalendarRegistry } from '../components/calendar/calendarColorStore';
import { usePanelServices } from '../components/devices/panels/panelServicesContext';
import { DEMO_CALENDAR_COLORS, demoCalendarChange, demoCalendarEntities, demoCalendarEvents, subscribeDemoCalendars, type DemoLanguage } from '../demo/houseCalendarDemo';
import {
  buildCalendarCreateMessage,
  buildCalendarDeleteMessage,
  buildCalendarUpdateMessage,
  parseCalendarAgendaPayload,
  type CalendarAgendaEvent,
  type CalendarEventDraft,
} from '../services/calendarClient';
import { addDays, calendarColors, houseCalendars, isoDay, listCalendarEntities, toHouseEvent, type HouseCalendar, type HouseEvent } from '../services/houseCalendars';

/** What arrived for an entity, and for which days it was asked. */
type Loaded = { range: string; failed: boolean; events: CalendarAgendaEvent[] };

export type HouseCalendars = {
  calendars: HouseCalendar[];
  events: HouseEvent[];
  /** Some calendar has not answered yet for these days. */
  loading: boolean;
  /** The names of those that do not answer. */
  failed: string[];
  retry: () => void;
  busy: boolean;
  create: (entityId: string, draft: CalendarEventDraft) => Promise<boolean>;
  update: (entityId: string, uid: string, draft: CalendarEventDraft) => Promise<boolean>;
  remove: (entityId: string, uid: string) => Promise<boolean>;
};

const NONE: Record<string, CalendarAgendaEvent[]> = {};
const nothing = () => () => undefined;

/**
 * Every calendar of the house over some days (`from` and `to` included), live. A calendar that does not
 * answer is told apart, and the others still show. In the Demo it is a family of example.
 */
export function useHouseCalendars({ haStates, from, to, today = isoDay(new Date()), language = 'it' }: { haStates: MockEntityStateMap; from: string; to: string; today?: string; language?: DemoLanguage }): HouseCalendars {
  const services = usePanelServices();
  const demo = Boolean(services?.houseDemo);
  const callApi = services?.callApi;
  const subscribeApi = services?.subscribeApi;
  const connected = !demo && (services?.houseConnected ?? Boolean(callApi));
  const registry = useCalendarRegistry();
  const [loaded, setLoaded] = useState<Record<string, Loaded>>({});
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  // The states change every second: the list is the same until a calendar changes its name or its powers.
  const listed = demo ? '' : JSON.stringify(listCalendarEntities(haStates));
  const entities = useMemo(
    () => (demo ? demoCalendarEntities(language) : (JSON.parse(listed) as ReturnType<typeof listCalendarEntities>).filter((entity) => !registry.hidden.has(entity.entityId))),
    [demo, language, listed, registry.hidden],
  );
  const askedIds = entities.filter((entity) => entity.available).map((entity) => entity.entityId).join(' ');
  const range = `${from}/${to}`;

  useEffect(() => {
    if (!connected || !subscribeApi || !askedIds) return undefined;
    let over = false;
    const stops: (() => void)[] = [];
    const put = (entityId: string, next: Loaded) => {
      if (!over) setLoaded((current) => ({ ...current, [entityId]: next }));
    };
    const message = { type: 'calendar/event/subscribe', start: new Date(`${from}T00:00:00`).toISOString(), end: new Date(`${addDays(to, 1)}T00:00:00`).toISOString() };
    const fail = (entityId: string) => put(entityId, { range, failed: true, events: [] });
    askedIds.split(' ').forEach((entityId) => {
      subscribeApi<{ events?: unknown } | null>({ ...message, entity_id: entityId }, (payload) => {
        // Home Assistant sends no list when the calendar could not be read.
        if (!payload || payload.events === null) fail(entityId);
        else put(entityId, { range, failed: false, events: parseCalendarAgendaPayload(payload) });
      }).then(
        (stop) => {
          if (over) stop();
          else stops.push(stop);
        },
        () => fail(entityId),
      );
    });
    return () => {
      over = true;
      stops.forEach((stop) => stop());
    };
  }, [askedIds, attempt, connected, from, range, subscribeApi, to]);

  const demoEvents = useSyncExternalStore(demo ? subscribeDemoCalendars : nothing, () => (demo ? demoCalendarEvents(today, language) : NONE));
  const colors = calendarColors(entities.map((entity) => entity.entityId), demo ? { ...DEMO_CALENDAR_COLORS, ...registry.colors } : registry.colors);
  const colorKey = JSON.stringify(colors);

  const events = useMemo(() => {
    const own = JSON.parse(colorKey) as Record<string, string>;
    return entities.flatMap((entity) =>
      (demo ? demoEvents[entity.entityId] ?? [] : entity.available ? loaded[entity.entityId]?.events ?? [] : [])
        .map((event) => toHouseEvent(event, entity, own[entity.entityId]))
        .filter((event): event is HouseEvent => event !== null),
    );
  }, [colorKey, demo, demoEvents, entities, loaded]);
  const calendars = useMemo(() => houseCalendars(entities, events, JSON.parse(colorKey) as Record<string, string>), [colorKey, entities, events]);

  const change = useCallback(
    async (message: Record<string, unknown>, inDemo: () => void) => {
      if (busyRef.current) return false;
      if (demo) {
        inDemo();
        return true;
      }
      if (!callApi) return false;
      busyRef.current = true;
      setBusy(true);
      try {
        await callApi(message, { reportError: false, throwOnError: true });
        // Not every integration says that it changed: read again.
        setAttempt((current) => current + 1);
        return true;
      } catch {
        return false;
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [callApi, demo],
  );

  return {
    calendars,
    events,
    loading: !demo && (!connected || entities.some((entity) => entity.available && loaded[entity.entityId]?.range !== range)),
    failed: demo ? [] : entities.filter((entity) => !entity.available || loaded[entity.entityId]?.failed).map((entity) => entity.name),
    retry: useCallback(() => setAttempt((current) => current + 1), []),
    busy,
    create: useCallback((entityId, draft) => change(buildCalendarCreateMessage(entityId, draft), () => demoCalendarChange.create(entityId, draft)), [change]),
    update: useCallback((entityId, uid, draft) => change(buildCalendarUpdateMessage(entityId, uid, draft), () => demoCalendarChange.update(entityId, uid, draft)), [change]),
    remove: useCallback((entityId, uid) => change(buildCalendarDeleteMessage(entityId, uid), () => demoCalendarChange.remove(entityId, uid)), [change]),
  };
}

import { useEffect, useState, useSyncExternalStore } from 'react';
import { parseHaEntityRegistry } from '../../services/haRegistryPresentation';
import { usePanelServices, type PanelApiCall } from '../devices/panels/panelServicesContext';

/*
 * The colour chosen for a calendar, kept in the options of its entity in the registry of Home Assistant:
 * the same on every screen of the house. Beside it, which calendars are hidden in Home Assistant.
 */

export const CALENDAR_COLOR_OPTION = { domain: 'domusos', key: 'calendar_color' } as const;

type CalendarRegistry = { colors: Record<string, string>; hidden: ReadonlySet<string> };
const EMPTY: CalendarRegistry = { colors: {}, hidden: new Set() };

const loaded = new WeakMap<PanelApiCall, Promise<CalendarRegistry>>();
/** Choices made in this visit, ahead of what the registry said. */
let local: Readonly<Record<string, string>> = {};
const listeners = new Set<() => void>();

function publish(next: Readonly<Record<string, string>>) {
  local = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function readCalendarRegistry(payload: unknown): CalendarRegistry {
  const colors: Record<string, string> = {};
  const hidden = new Set<string>();
  parseHaEntityRegistry(payload).forEach((entry) => {
    if (!entry.entityId.startsWith('calendar.')) return;
    if (entry.hiddenBy) hidden.add(entry.entityId);
    const own = entry.options?.[CALENDAR_COLOR_OPTION.domain];
    const color = own && typeof own === 'object' ? (own as Record<string, unknown>)[CALENDAR_COLOR_OPTION.key] : null;
    if (typeof color === 'string') colors[entry.entityId] = color;
  });
  return { colors, hidden };
}

function load(callApi: PanelApiCall) {
  let request = loaded.get(callApi);
  if (!request) {
    request = callApi({ type: 'config/entity_registry/list' }, { reportError: false })
      .catch(() => null)
      .then((payload) => {
        // No answer says nothing about the choices: ask again next time.
        if (!payload) loaded.delete(callApi);
        return readCalendarRegistry(payload);
      });
    loaded.set(callApi, request);
  }
  return request;
}

/** The colours chosen in the house, and the calendars Home Assistant hides. */
export function useCalendarRegistry(): CalendarRegistry {
  const services = usePanelServices();
  const callApi = services?.callApi;
  const connected = services?.houseConnected;
  const [registry, setRegistry] = useState(EMPTY);
  const mine = useSyncExternalStore(subscribe, () => local, () => local);
  useEffect(() => {
    if (!callApi || connected === false) return undefined;
    let alive = true;
    void load(callApi).then((next) => {
      if (alive) setRegistry(next);
    });
    return () => {
      alive = false;
    };
  }, [callApi, connected]);
  return { hidden: registry.hidden, colors: { ...registry.colors, ...mine } };
}

/** Saves the colour of a calendar in Home Assistant. Needs an administrator; on a refusal the old one comes back. */
export async function saveCalendarColor(callApi: PanelApiCall | undefined, entityId: string, color: string) {
  const before = local;
  publish({ ...local, [entityId]: color });
  // In the Demo there is no house to save in: the choice lasts for the visit.
  if (!callApi) return true;
  try {
    await callApi(
      { type: 'config/entity_registry/update', entity_id: entityId, options_domain: CALENDAR_COLOR_OPTION.domain, options: { [CALENDAR_COLOR_OPTION.key]: color } },
      { reportError: false, throwOnError: true },
    );
    return true;
  } catch {
    publish(before);
    return false;
  }
}

/** Forget what this visit chose (tests). */
export function resetCalendarColors() {
  publish({});
}

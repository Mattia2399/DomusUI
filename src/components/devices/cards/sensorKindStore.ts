import { useEffect, useState, useSyncExternalStore } from 'react';
import { parseHaEntityRegistry } from '../../../services/haRegistryPresentation';
import type { SensorFamily } from '../model/sensorFamily';
import { chosenSensorKind, SENSOR_KIND_KEY, type SensorKind } from '../model/sensorKind';
import { TEMPERATURE_KIND_OPTION } from '../model/temperatureKind';
import { usePanelServices, type PanelApiCall, type PanelServices } from '../panels/panelServicesContext';

/*
 * The type chosen for a sensor (Acqua calda, Un apparecchio, Terreno…), kept in the options of the entity
 * in the registry of Home Assistant: the same on every screen and every device of the house.
 * Read once per connection; a choice made here applies at once on every card and panel.
 */

const loaded = new WeakMap<PanelApiCall, Promise<Record<string, SensorKind>>>();
/** Choices made in this visit, ahead of what the registry said (undefined: none; null: back to automatic). */
const local = new Map<string, SensorKind | null>();
const listeners = new Set<() => void>();
let version = 0;

function publish() {
  version += 1;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function load(callApi: PanelApiCall) {
  let request = loaded.get(callApi);
  if (!request) {
    request = callApi({ type: 'config/entity_registry/list' }, { reportError: false })
      .catch(() => null)
      .then((payload) => {
        // No answer (connection lost, refused) says nothing about the choices: ask again next time.
        if (!payload) loaded.delete(callApi);
        const kinds: Record<string, SensorKind> = {};
        parseHaEntityRegistry(payload).forEach((entry) => {
          const kind = chosenSensorKind(entry.options);
          if (kind) kinds[entry.entityId] = kind;
        });
        return kinds;
      });
    loaded.set(callApi, request);
  }
  return request;
}

/** The type chosen for this sensor in Home Assistant, or null for automatic. */
export function useChosenSensorKind(entityId: string | null): SensorKind | null {
  const services = usePanelServices();
  const callApi = services?.callApi;
  const connected = services?.houseConnected;
  const [fromRegistry, setFromRegistry] = useState<Record<string, SensorKind>>({});
  useSyncExternalStore(subscribe, () => version, () => 0);
  useEffect(() => {
    // The first cards can be drawn before the house connects: asked then, not before.
    if (!callApi || connected === false || !entityId) return undefined;
    let alive = true;
    void load(callApi).then((kinds) => {
      if (alive) setFromRegistry(kinds);
    });
    return () => {
      alive = false;
    };
  }, [callApi, connected, entityId]);
  if (!entityId) return null;
  if (local.has(entityId)) return local.get(entityId) ?? null;
  return fromRegistry[entityId] ?? null;
}

/** Saves the type of a sensor in Home Assistant (null: automatic). Needs an administrator; the demo keeps it for the visit. */
export async function saveSensorKind(services: Pick<PanelServices, 'callApi' | 'houseDemo'>, entityId: string, family: SensorFamily, kind: SensorKind | null) {
  const before = local.has(entityId) ? local.get(entityId) : undefined;
  local.set(entityId, kind);
  publish();
  if (services.houseDemo) return true;
  try {
    await services.callApi({
      type: 'config/entity_registry/update',
      entity_id: entityId,
      options_domain: TEMPERATURE_KIND_OPTION.domain,
      options: kind ? { [family === 'temperature' ? TEMPERATURE_KIND_OPTION.key : SENSOR_KIND_KEY]: kind } : {},
    }, { reportError: false, throwOnError: true });
    return true;
  } catch {
    if (before === undefined) local.delete(entityId);
    else local.set(entityId, before);
    publish();
    return false;
  }
}

/** Forget what this visit chose (tests). */
export function resetSensorKinds() {
  local.clear();
  publish();
}

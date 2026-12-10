import type { HaArea } from '../../../hooks/useHaLiveConnection';
import type { HaDeviceRegistryEntry, HaEntityRegistryEntry } from '../../../services/haRegistryPresentation';
import type { MockEntityStateMap } from '../../../types/ha';
import { emptyClimateConfig } from '../../../services/climateConfigClient';
import type { ClimateEndpointConfig, ClimateGeneratorConfig, ClimateHouseConfig, ClimateScheduleDayConfig } from '../climateModel';
import { newEndpoint, newGenerator, newZone, syncClimateLinks } from '../climateConfigDraft';
import { canDomusRegulate, entityFits, entityLabel, setDeviceEntity, setDeviceKind, setDeviceSkill, setDomusRegulates, setGeneratorEntity, setGeneratorService } from '../climateSettingsDraft';
import { WEEKDAYS } from '../climateProgramsDraft';

/*
 * The guided Climate setup (docs/design/sezioni/clima-configurazione.html, chosen 2026-12-10): the
 * answers of the eight steps, what Domus proposes from Home Assistant, and the configuration they
 * become on "Avvia il Clima". Pure: the screen only shows and changes the answers.
 */

export const SETUP_STEPS = ['plant', 'link', 'rooms', 'room', 'temps', 'week', 'command', 'summary'] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

export type SetupSource = 'boiler' | 'heat_pump' | 'stove' | 'ac' | 'electric';
export const SETUP_SOURCES: readonly SetupSource[] = ['boiler', 'heat_pump', 'stove', 'ac', 'electric'];
/** The sources with an entity of their own: the plant. Air conditioners and heaters are in the rooms. */
export type PlantSource = 'boiler' | 'heat_pump' | 'stove';
export const PLANT_SOURCES: readonly PlantSource[] = ['boiler', 'heat_pump', 'stove'];

export type SetupWeek = 'work' | 'home' | 'later';
export type SetupCommand = 'watch' | 'confirm';
export type SetupProfile = 'comfort' | 'eco' | 'night';
export const SETUP_PROFILES: readonly SetupProfile[] = ['comfort', 'eco', 'night'];

export type SetupRoom = { areaId: string; name: string; on: boolean; sensor: string | null; device: string | null; regulate: boolean };

export type SetupAnswers = {
  sources: SetupSource[];
  plant: Record<PlantSource, string | null>;
  water: boolean;
  rooms: SetupRoom[];
  temps: Record<SetupProfile, number>;
  week: SetupWeek;
  command: SetupCommand;
};

export type SetupHouse = {
  areas: readonly HaArea[];
  states: MockEntityStateMap;
  registry: readonly HaEntityRegistryEntry[];
  devices: readonly HaDeviceRegistryEntry[];
};

export const SETUP_TEMPS: Record<SetupProfile, number> = { comfort: 21, eco: 18, night: 17 };
export const TEMP_MIN = 5;
export const TEMP_MAX = 30;

/** The weeks the step proposes: [time, profile] from midnight, weekdays and weekend. */
export const SETUP_WEEKS: Record<SetupWeek, { weekdays: [string, SetupProfile][]; weekend: [string, SetupProfile][] }> = {
  work: {
    weekdays: [['00:00', 'night'], ['06:30', 'comfort'], ['08:30', 'eco'], ['17:30', 'comfort'], ['22:30', 'night']],
    weekend: [['00:00', 'night'], ['08:00', 'comfort'], ['23:00', 'night']],
  },
  home: {
    weekdays: [['00:00', 'night'], ['07:00', 'comfort'], ['22:30', 'night']],
    weekend: [['00:00', 'night'], ['08:00', 'comfort'], ['23:00', 'night']],
  },
  later: { weekdays: [['00:00', 'comfort']], weekend: [['00:00', 'comfort']] },
};

const PLANT_WORDS: Record<PlantSource, RegExp> = {
  boiler: /caldaia|boiler|chaudi[eè]re/i,
  heat_pump: /pompa di calore|heat.?pump|pdc|pompe [àa] chaleur/i,
  stove: /stufa|stove|pellet|po[eê]le/i,
};
const VALVE_WORDS = /valvol|trv|radiat|testin|vanne/i;

function attributesOf(states: MockEntityStateMap, entityId: string): Record<string, unknown> {
  return (states[entityId]?.rawAttributes ?? {}) as Record<string, unknown>;
}

function hvacModes(states: MockEntityStateMap, entityId: string): string[] {
  const state = states[entityId];
  const modes = state?.hvacModes ?? attributesOf(states, entityId).hvac_modes;
  return Array.isArray(modes) ? (modes as string[]) : [];
}

export function canCool(states: MockEntityStateMap, entityId: string | null): boolean {
  if (!entityId?.startsWith('climate.')) return false;
  const modes = hvacModes(states, entityId);
  return modes.includes('cool') || modes.includes('heat_cool');
}

/** The room of an entity: its own, or the one of its device, as Home Assistant does. */
export function areaOfEntity(entityId: string, registry: readonly HaEntityRegistryEntry[], devices: readonly HaDeviceRegistryEntry[]): string | null {
  const entry = registry.find((item) => item.entityId === entityId);
  if (!entry || entry.disabledBy) return null;
  if (entry.areaId) return entry.areaId;
  return entry.deviceId ? (devices.find((device) => device.id === entry.deviceId)?.areaId ?? null) : null;
}

function labelOf(house: SetupHouse, entityId: string): string {
  return entityLabel(entityId, house.states, house.registry);
}

function plantMatch(house: SetupHouse, kind: PlantSource): string | null {
  const ids = Object.keys(house.states)
    .filter((id) => entityFits(id, house.states[id], 'generator'))
    .filter((id) => PLANT_WORDS[kind].test(`${id} ${labelOf(house, id)}`))
    .sort((a, b) => Number(b.startsWith('climate.')) - Number(a.startsWith('climate.')) || a.localeCompare(b));
  return ids[0] ?? null;
}

/** What Domus proposes before the first question: the sources it sees, the rooms with a sensor. */
export function suggestAnswers(house: SetupHouse): SetupAnswers {
  const plant = Object.fromEntries(PLANT_SOURCES.map((kind) => [kind, plantMatch(house, kind)])) as Record<PlantSource, string | null>;
  const plantIds = new Set(Object.values(plant).filter(Boolean));
  const entitiesOf = (areaId: string) => Object.keys(house.states).filter((id) => areaOfEntity(id, house.registry, house.devices) === areaId).sort();
  const rooms = house.areas.map((area): SetupRoom => {
    const entities = entitiesOf(area.area_id);
    const temperature = entities.filter((id) => entityFits(id, house.states[id], 'temperature'));
    const sensor = temperature.find((id) => id.startsWith('sensor.')) ?? temperature[0] ?? null;
    const device = entities.find((id) => id.startsWith('climate.') && !plantIds.has(id)) ?? null;
    return { areaId: area.area_id, name: area.name, on: sensor !== null, sensor, device, regulate: device !== null && regulable(house.states, device) };
  });
  const sources = PLANT_SOURCES.filter((kind) => plant[kind]) as SetupSource[];
  if (rooms.some((room) => canCool(house.states, room.device) && !VALVE_WORDS.test(`${room.device} ${labelOf(house, room.device!)}`))) sources.push('ac');
  return { sources, plant, water: plant.boiler !== null, rooms, temps: { ...SETUP_TEMPS }, week: 'work', command: 'confirm' };
}

export function deviceKindOf(house: Pick<SetupHouse, 'states' | 'registry'>, entityId: string): ClimateEndpointConfig['kind'] {
  if (!entityId.startsWith('climate.')) return 'other';
  if (VALVE_WORDS.test(`${entityId} ${entityLabel(entityId, house.states, house.registry)}`)) return 'thermostatic_radiator_valve';
  return canCool(house.states, entityId) ? 'air_conditioner' : 'other';
}

function endpointFor(house: Pick<SetupHouse, 'states' | 'registry'>, zoneId: string, entityId: string): ClimateEndpointConfig {
  const endpoint = newEndpoint(zoneId);
  setDeviceKind(endpoint, deviceKindOf(house, entityId));
  setDeviceSkill(endpoint, 'heat', true);
  if (endpoint.kind !== 'thermostatic_radiator_valve') setDeviceSkill(endpoint, 'cool', canCool(house.states, entityId));
  setDeviceEntity(endpoint, entityId, entityLabel(entityId, house.states, house.registry));
  return endpoint;
}

/** Only one climate entity, alone, can be regulated today (supervisory_adapter.py). */
export function regulable(states: MockEntityStateMap, entityId: string): boolean {
  return canDomusRegulate(endpointFor({ states, registry: [] }, 'zone_check', entityId));
}

/** The rooms that the Climate will follow: on, and with a sensor that reads their temperature. */
export function chosenRooms(answers: SetupAnswers): SetupRoom[] {
  return answers.rooms.filter((room) => room.on && room.sensor);
}

/** A step that cannot go on yet. */
export function stepBlocked(answers: SetupAnswers, step: SetupStep): boolean {
  if (step === 'plant') return answers.sources.length === 0;
  if (step === 'rooms') return chosenRooms(answers).length === 0;
  return false;
}

function schedulesOf(week: SetupWeek): ClimateScheduleDayConfig[] {
  const plan = SETUP_WEEKS[week];
  return WEEKDAYS.map((day) => ({
    day,
    events: (day === 'saturday' || day === 'sunday' ? plan.weekend : plan.weekdays).map(([time, profileId]) => ({ time, profileId })),
  }));
}

/** The configuration of "Avvia il Clima": rooms, devices, plant, three profiles, a week. */
export function buildClimateConfig(answers: SetupAnswers, house: Pick<SetupHouse, 'states' | 'registry'>, profileNames: Record<SetupProfile, string>): ClimateHouseConfig {
  const config = emptyClimateConfig();
  config.operatingMode = 'heating';
  config.controlMode = 'auto';
  config.physicalExecutionEnabled = answers.command === 'confirm';
  for (const room of chosenRooms(answers)) {
    const zone = newZone();
    zone.name = room.name;
    zone.areaId = room.areaId;
    zone.reference = { primaryEntityId: room.sensor!, fallbacks: [] };
    config.zones.push(zone);
    if (room.device) {
      const endpoint = endpointFor(house, zone.id, room.device);
      setDomusRegulates(endpoint, room.regulate);
      config.endpoints.push(endpoint);
    }
  }
  for (const kind of PLANT_SOURCES) {
    const entityId = answers.plant[kind];
    if (!answers.sources.includes(kind) || !entityId) continue;
    const generator: ClimateGeneratorConfig = newGenerator(kind === 'stove' ? 'thermostove' : kind);
    setGeneratorEntity(generator, entityId, entityLabel(entityId, house.states, house.registry));
    if (kind === 'stove' && !entityId.startsWith('climate.')) generator.setpointKind = 'none';
    if (kind === 'boiler' && answers.water) setGeneratorService(generator, 'domestic_hot_water', true);
    config.generators.push(generator);
  }
  config.profiles = SETUP_PROFILES.map((id) => ({ id, name: profileNames[id], zoneTargets: Object.fromEntries(config.zones.map((zone) => [zone.id, answers.temps[id]])) }));
  config.schedules = config.zones.length ? schedulesOf(answers.week) : [];
  return syncClimateLinks(config);
}

/** The answers survive closing the guide: "Configura" goes back to the step where you were. */
export type SetupDraft = { step: number; room: number; answers: SetupAnswers };
const DRAFT_KEY = 'domus.climate.setup.v1';

export function readSetupDraft(): SetupDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const draft = JSON.parse(raw) as SetupDraft;
    return Number.isInteger(draft.step) && draft.answers && Array.isArray(draft.answers.rooms) ? draft : null;
  } catch {
    return null;
  }
}

export function writeSetupDraft(draft: SetupDraft | null) {
  try {
    if (draft) window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    else window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* Private window: the guide simply starts again. */
  }
}

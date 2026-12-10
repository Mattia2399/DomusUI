import type { HaEntityRegistryEntry } from '../../services/haRegistryPresentation';
import type { MockEntityStateMap } from '../../types/ha';
import type {
  ClimateCircuitConfig,
  ClimateEndpointConfig,
  ClimateEndpointRole,
  ClimateGeneratorConfig,
  ClimateHouseConfig,
  ClimateService,
  ClimateZoneConfig,
} from './climateModel';
import { syncClimateLinks } from './climateConfigDraft';

/*
 * The rules of the Climate settings (clima.html, setSub and its sheets), apart from the sheets: what an
 * entity can be used for, what a device can do, what is still missing before saving. Pure: every
 * change returns through `editConfig`, which keeps the links between rooms, devices and circuits.
 */

export type EntityUse = 'temperature' | 'humidity' | 'device' | 'actuator' | 'generator' | 'controller';

const TEMPERATURE_UNITS = new Set(['°C', '°F', 'K']);
/** Enough to choose from; the search finds the others. */
export const ENTITY_LIMIT = 60;

function attributesOf(state: MockEntityStateMap[string] | undefined): Record<string, unknown> {
  return (state?.rawAttributes ?? {}) as Record<string, unknown>;
}

function hvacModesOf(state: MockEntityStateMap[string] | undefined): string[] {
  const attributes = attributesOf(state);
  return state?.hvacModes ?? (Array.isArray(attributes.hvac_modes) ? (attributes.hvac_modes as string[]) : []);
}

/** The entities the engine accepts for each place (custom_components/domusos/climate/validation.py). */
export function entityFits(entityId: string, state: MockEntityStateMap[string], use: EntityUse): boolean {
  const domain = entityId.split('.', 1)[0];
  const attributes = attributesOf(state);
  if (use === 'temperature') {
    return (domain === 'climate' && typeof attributes.current_temperature === 'number') ||
      (domain === 'sensor' && (attributes.device_class === 'temperature' || TEMPERATURE_UNITS.has(String(attributes.unit_of_measurement ?? state.unit))));
  }
  if (use === 'humidity') {
    return (domain === 'climate' && typeof attributes.current_humidity === 'number') ||
      (domain === 'sensor' && (attributes.device_class === 'humidity' || attributes.unit_of_measurement === '%'));
  }
  if (use === 'device') return domain === 'climate' || domain === 'switch' || domain === 'valve' || domain === 'input_boolean';
  if (use === 'actuator') return domain === 'switch' || domain === 'valve' || domain === 'input_boolean' || domain === 'climate';
  if (use === 'generator') return domain === 'climate' || domain === 'switch' || domain === 'input_boolean';
  const modes = hvacModesOf(state);
  return domain === 'climate' && (modes.includes('heat') || modes.includes('heat_cool'));
}

export function entityLabel(entityId: string, states: MockEntityStateMap, registry: readonly HaEntityRegistryEntry[]): string {
  const entry = registry.find((item) => item.entityId === entityId);
  return entry?.name || entry?.originalName || String(attributesOf(states[entityId]).friendly_name ?? '') || entityId;
}

export type EntityChoice = { id: string; label: string };

/** The entities that fit, by name, filtered by what was typed: at most ENTITY_LIMIT. */
export function entityChoices(
  states: MockEntityStateMap,
  registry: readonly HaEntityRegistryEntry[],
  use: EntityUse,
  search: string,
): { choices: EntityChoice[]; more: boolean } {
  const query = search.trim().toLocaleLowerCase();
  const all = Object.entries(states)
    .filter(([entityId, state]) => entityFits(entityId, state, use))
    .map(([entityId]) => ({ id: entityId, label: entityLabel(entityId, states, registry) }))
    .filter((item) => !query || `${item.label} ${item.id}`.toLocaleLowerCase().includes(query))
    .sort((a, b) => a.label.localeCompare(b.label));
  return { choices: all.slice(0, ENTITY_LIMIT), more: all.length > ENTITY_LIMIT };
}

/** A reading to show beside a sensor: "21,5°" or "48%". */
export function readingOf(entityId: string, states: MockEntityStateMap, use: 'temperature' | 'humidity', locale: string): string | null {
  const state = states[entityId];
  if (!state) return null;
  const attributes = attributesOf(state);
  const raw = entityId.startsWith('climate.') ? attributes[use === 'temperature' ? 'current_temperature' : 'current_humidity'] : state.state;
  const value = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(value)) return null;
  const text = value.toLocaleString(locale, { maximumFractionDigits: 1 });
  return use === 'temperature' ? `${text}°` : `${text}%`;
}

/** Every change of the draft goes through here: a copy, the change, then the links put back. */
export function editConfig(config: ClimateHouseConfig, change: (draft: ClimateHouseConfig) => void): ClimateHouseConfig {
  const draft = structuredClone(config);
  change(draft);
  return syncClimateLinks(draft);
}

/* ---------- devices ---------- */

export type DeviceSkill = 'heat' | 'cool' | 'fan' | 'dry';
const ROLE_OF: Record<DeviceSkill, ClimateEndpointRole> = { heat: 'room_heater', cool: 'room_cooler', fan: 'fan', dry: 'dehumidifier' };
export const DEVICE_SKILLS: readonly DeviceSkill[] = ['heat', 'cool', 'fan', 'dry'];

export function deviceSkills(endpoint: ClimateEndpointConfig): Record<DeviceSkill, boolean> {
  return {
    heat: endpoint.roles.includes('room_heater') || endpoint.roles.includes('radiator_trv'),
    cool: endpoint.roles.includes('room_cooler'),
    fan: endpoint.roles.includes('fan'),
    dry: endpoint.roles.includes('dehumidifier'),
  };
}

/** A radiator valve only heats: it carries its own role, and cannot cool. */
export function skillAllowed(endpoint: ClimateEndpointConfig, skill: DeviceSkill): boolean {
  return !(endpoint.kind === 'thermostatic_radiator_valve' && (skill === 'cool' || skill === 'heat'));
}

function rolesFor(kind: ClimateEndpointConfig['kind'], skills: Record<DeviceSkill, boolean>): ClimateEndpointRole[] {
  if (kind === 'thermostatic_radiator_valve') {
    return ['radiator_trv', 'room_heater', ...(skills.fan ? (['fan'] as const) : []), ...(skills.dry ? (['dehumidifier'] as const) : [])];
  }
  const roles = DEVICE_SKILLS.filter((skill) => skills[skill]).map((skill) => ROLE_OF[skill]);
  return kind === 'manifold_actuator' ? ['zone_actuator', ...roles] : roles;
}

function settleDevice(endpoint: ClimateEndpointConfig, skills: Record<DeviceSkill, boolean>) {
  endpoint.roles = rolesFor(endpoint.kind, skills);
  if (endpoint.capabilities) {
    endpoint.capabilities = {
      supportsHeating: endpoint.roles.includes('room_heater') || endpoint.roles.includes('radiator_trv'),
      supportsCooling: endpoint.roles.includes('room_cooler'),
      supportsFan: endpoint.roles.includes('fan'),
      supportsDehumidification: endpoint.roles.includes('dehumidifier'),
    };
  }
  const primary = endpoint.entity.primaryEntityId;
  endpoint.setpointKind = primary?.startsWith('climate.') ? 'room_temperature' : 'none';
  if (!canDomusRegulate(endpoint)) {
    endpoint.executionOwnership = 'observe_only';
    delete endpoint.controlTopology;
  }
}

export function setDeviceKind(endpoint: ClimateEndpointConfig, kind: ClimateEndpointConfig['kind']) {
  const skills = deviceSkills(endpoint);
  endpoint.kind = kind;
  if (kind === 'thermostatic_radiator_valve') skills.cool = false;
  settleDevice(endpoint, skills);
}

export function setDeviceSkill(endpoint: ClimateEndpointConfig, skill: DeviceSkill, on: boolean) {
  const skills = deviceSkills(endpoint);
  skills[skill] = on;
  settleDevice(endpoint, skills);
}

export function setDeviceEntity(endpoint: ClimateEndpointConfig, entityId: string | null, label: string) {
  endpoint.entity = { ...endpoint.entity, primaryEntityId: entityId };
  if (!endpoint.name.trim() && entityId) endpoint.name = label;
  settleDevice(endpoint, deviceSkills(endpoint));
}

export function setDeviceCircuit(endpoint: ClimateEndpointConfig, circuitId: string | null) {
  endpoint.circuitId = circuitId;
  settleDevice(endpoint, deviceSkills(endpoint));
}

/** What the engine regulates today (supervisory_adapter.py): one climate entity, alone, not on a circuit. */
export function canDomusRegulate(endpoint: ClimateEndpointConfig): boolean {
  return Boolean(endpoint.entity.primaryEntityId?.startsWith('climate.')) &&
    endpoint.circuitId === null &&
    endpoint.entity.relatedControls.length === 0 &&
    (endpoint.kind === 'air_conditioner' || endpoint.kind === 'other');
}

export function setDomusRegulates(endpoint: ClimateEndpointConfig, on: boolean) {
  if (on && canDomusRegulate(endpoint)) {
    endpoint.executionOwnership = 'domus_supervised';
    if (endpoint.kind === 'other') endpoint.controlTopology = 'direct_supervisory';
  } else {
    endpoint.executionOwnership = 'observe_only';
    delete endpoint.controlTopology;
  }
}

/* ---------- plant ---------- */

export function setGeneratorKind(generator: ClimateGeneratorConfig, kind: ClimateGeneratorConfig['kind']) {
  generator.kind = kind;
  if (kind === 'thermostove') generator.setpointKind = 'generator_water_temperature';
  else if (!generator.entity.primaryEntityId?.startsWith('climate.')) generator.setpointKind = 'none';
}

export function setGeneratorService(generator: ClimateGeneratorConfig, service: ClimateService, on: boolean) {
  const services = new Set(generator.services);
  if (on) services.add(service);
  else services.delete(service);
  generator.services = (['space_heating', 'space_cooling', 'domestic_hot_water'] as const).filter((item) => services.has(item));
  if (generator.capabilities) {
    generator.capabilities = {
      supportsSpaceHeating: services.has('space_heating'),
      supportsCooling: services.has('space_cooling'),
      supportsDhw: services.has('domestic_hot_water'),
    };
  }
}

export function setGeneratorEntity(generator: ClimateGeneratorConfig, entityId: string | null, label: string) {
  generator.entity = { ...generator.entity, primaryEntityId: entityId };
  if (!generator.name.trim() && entityId) generator.name = label;
  if (generator.kind !== 'thermostove' && !entityId?.startsWith('climate.')) generator.setpointKind = 'none';
}

/** The water temperature is set only through a climate entity. */
export function canSetWater(generator: ClimateGeneratorConfig): boolean {
  return Boolean(generator.entity.primaryEntityId?.startsWith('climate.'));
}

export function setGeneratorCircuit(config: ClimateHouseConfig, generatorId: string, circuitId: string, on: boolean) {
  const generator = config.generators.find((item) => item.id === generatorId);
  if (!generator) return;
  generator.circuitIds = on ? [...new Set([...generator.circuitIds, circuitId])] : generator.circuitIds.filter((id) => id !== circuitId);
}

export function circuitSkills(circuit: ClimateCircuitConfig): { heat: boolean; cool: boolean } {
  return { heat: circuit.capabilities?.supportsHeating ?? true, cool: circuit.capabilities?.supportsCooling ?? false };
}

export function setCircuitSkill(circuit: ClimateCircuitConfig, skill: 'heat' | 'cool', on: boolean) {
  const skills = { ...circuitSkills(circuit), [skill]: on };
  circuit.capabilities = { supportsHeating: skills.heat, supportsCooling: skills.cool };
  if (!skills.cool) delete circuit.coolingConstraint;
}

/* ---------- what is still missing ---------- */

export type SettingsProblem = 'name' | 'sensor' | 'entity' | 'skills' | 'services' | 'water' | 'devices';

export function deviceProblem(endpoint: ClimateEndpointConfig): SettingsProblem | null {
  if (!endpoint.entity.primaryEntityId) return 'entity';
  if (!endpoint.name.trim()) return 'name';
  if (!DEVICE_SKILLS.some((skill) => deviceSkills(endpoint)[skill])) return 'skills';
  return null;
}

export function roomProblem(config: ClimateHouseConfig, zone: ClimateZoneConfig): SettingsProblem | null {
  if (!zone.name.trim()) return 'name';
  if (!zone.reference.primaryEntityId) return 'sensor';
  if (config.endpoints.some((item) => item.zoneId === zone.id && deviceProblem(item))) return 'devices';
  return null;
}

export function generatorProblem(generator: ClimateGeneratorConfig): SettingsProblem | null {
  if (!generator.name.trim()) return 'name';
  if (!generator.services.length) return 'services';
  if (generator.setpointKind === 'generator_water_temperature' && !canSetWater(generator)) return 'water';
  return null;
}

export function circuitProblem(circuit: ClimateCircuitConfig): SettingsProblem | null {
  return circuit.name.trim() ? null : 'name';
}

/** The first thing missing in the whole draft: the settings save it all together. */
export function configProblem(config: ClimateHouseConfig): SettingsProblem | null {
  for (const zone of config.zones) {
    const problem = roomProblem(config, zone);
    if (problem) return problem;
  }
  for (const generator of config.generators) {
    const problem = generatorProblem(generator);
    if (problem) return problem;
  }
  for (const circuit of config.circuits) {
    const problem = circuitProblem(circuit);
    if (problem) return problem;
  }
  return null;
}

/** Freshness: how old a reading may be before the sensor counts as broken. */
export const SENSOR_AGES = [0, 900, 1800, 3600, 10800] as const;
export type SensorAge = (typeof SENSOR_AGES)[number];

export function sensorAge(zone: ClimateZoneConfig): SensorAge {
  if (zone.reference.freshnessPolicy !== 'max_age') return 0;
  const seconds = zone.reference.maxAgeSeconds ?? 0;
  return SENSOR_AGES.reduce<SensorAge>((best, item) => (item && Math.abs(item - seconds) < Math.abs(best - seconds) ? item : best), 900);
}

export function setSensorAge(zone: ClimateZoneConfig, age: SensorAge) {
  if (!age) {
    zone.reference.freshnessPolicy = 'none';
    delete zone.reference.maxAgeSeconds;
  } else {
    zone.reference.freshnessPolicy = 'max_age';
    zone.reference.maxAgeSeconds = age;
  }
}

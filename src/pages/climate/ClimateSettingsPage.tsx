import { useEffect, useState, type ReactNode } from 'react';
import { AirVent, ChevronUp, Clock, Droplet, Droplets, Fan, Flame, Heater, House, Plus, Power, Snowflake, Thermometer, Waves, X } from 'lucide-react';
import { SubPage } from '../../components/ui/SubPage';
import { GlassList } from '../../components/ui/GlassList';
import { GlassListRow, GlassChoiceRows } from '../../components/ui/GlassListRow';
import { GlassSheet, type GlassSheetAction } from '../../components/ui/GlassSheet';
import { GlassChips } from '../../components/ui/GlassChips';
import { GlassSwitch } from '../../components/ui/GlassSwitch';
import { GlassTextInput } from '../../components/ui/GlassTextInput';
import { GlassButton } from '../../components/ui/GlassButton';
import { GlassSearchField } from '../../components/ui/GlassSearchField';
import { GlassConfirmDialog } from '../../components/ui/GlassConfirmDialog';
import { FunctionResetSection } from '../../components/functionReset/FunctionResetSection';
import { useI18n } from '../../i18n/I18nProvider';
import type { MockEntityStateMap } from '../../types/ha';
import type { HaEntityRegistryEntry } from '../../services/haRegistryPresentation';
import { getClimateHouseRooms, type ClimateCallApi, type ClimateRoomChoices } from '../../services/climateConfigClient';
import type { ClimateCircuitConfig, ClimateEndpointConfig, ClimateGeneratorConfig, ClimateHouseConfig, ClimateService } from './climateModel';
import { newCircuit, newEndpoint, newGenerator, newZone } from './climateConfigDraft';
import {
  DEVICE_SKILLS,
  SENSOR_AGES,
  canDomusRegulate,
  canSetWater,
  circuitProblem,
  circuitSkills,
  configProblem,
  deviceProblem,
  deviceSkills,
  editConfig,
  entityChoices,
  entityLabel,
  generatorProblem,
  readingOf,
  roomProblem,
  sensorAge,
  setCircuitSkill,
  setDeviceCircuit,
  setDeviceEntity,
  setDeviceKind,
  setDeviceSkill,
  setDomusRegulates,
  setGeneratorCircuit,
  setGeneratorEntity,
  setGeneratorKind,
  setGeneratorService,
  setSensorAge,
  skillAllowed,
  type DeviceSkill,
  type EntityUse,
  type SettingsProblem,
} from './climateSettingsDraft';
import { useClimateSettingsCopy } from './climateSettingsCopy';

const NAME_LIMIT = 100;
const NO_ROOM = '__none';
const NO_ENTITY = '__none';
const MESSAGE_MS = 4000;

const DEVICE_KINDS: readonly ClimateEndpointConfig['kind'][] = ['air_conditioner', 'thermostatic_radiator_valve', 'manifold_actuator', 'fan_coil', 'ducted_unit', 'other'];
const GENERATOR_KINDS: readonly ClimateGeneratorConfig['kind'][] = ['boiler', 'thermostove', 'heat_pump', 'other'];
const CIRCUIT_KINDS: readonly ClimateCircuitConfig['kind'][] = ['radiators', 'radiant_floor', 'radiant_ceiling', 'fan_coil', 'hydronic_generic'];
const SERVICES: readonly { service: ClimateService; label: 'gen.heat' | 'gen.cool' | 'gen.water'; icon: ReactNode; color: string }[] = [
  { service: 'space_heating', label: 'gen.heat', icon: <Flame size={17} strokeWidth={2.2} />, color: 'var(--climate-hot)' },
  { service: 'space_cooling', label: 'gen.cool', icon: <Snowflake size={17} strokeWidth={2.2} />, color: 'var(--climate-cold)' },
  { service: 'domestic_hot_water', label: 'gen.water', icon: <Droplet size={17} strokeWidth={2.2} />, color: 'var(--climate-bad)' },
];
const SKILL_ICON: Record<DeviceSkill, { icon: ReactNode; color: string }> = {
  heat: { icon: <Flame size={17} strokeWidth={2.2} />, color: 'var(--climate-hot)' },
  cool: { icon: <Snowflake size={17} strokeWidth={2.2} />, color: 'var(--climate-cold)' },
  fan: { icon: <Fan size={17} strokeWidth={2.2} />, color: 'var(--fn-tool)' },
  dry: { icon: <Droplets size={17} strokeWidth={2.2} />, color: 'var(--fn-casa)' },
};

/** Which entity a picker fills. `slot` of a temperature: -1 the main sensor, then the backups in order. */
type Pick =
  | { use: 'temperature'; zoneId: string; slot: number }
  | { use: 'humidity'; zoneId: string }
  | { use: 'device'; endpointId: string }
  | { use: 'generator'; generatorId: string }
  | { use: 'controller'; circuitId: string };

type Sheet =
  | { k: 'room'; id: string; isNew?: boolean }
  | { k: 'pickRoom'; zoneId?: string }
  | { k: 'device'; id: string }
  | { k: 'pick'; pick: Pick }
  | { k: 'circuitOf'; endpointId: string }
  | { k: 'gen'; id: string; isNew?: boolean }
  | { k: 'circ'; id: string; isNew?: boolean }
  | { k: 'add' };

type Removal = { kind: 'room' | 'gen' | 'circ'; id: string; name: string };

export type ClimateSettingsPageProps = {
  /** The saved settings; an empty house on the first setup. */
  config: ClimateHouseConfig;
  callApi: ClimateCallApi;
  states: MockEntityStateMap;
  registry: readonly HaEntityRegistryEntry[];
  busy: boolean;
  onSave: (next: ClimateHouseConfig) => Promise<boolean>;
  /** Absent while there are no rooms: the Programs need them. */
  onOpenPrograms?: () => void;
  onClose: () => void;
  /** «Ricomincia da zero» is done: the Climate reads its configuration again. */
  onReset?: () => void;
  /** «Ripristina» is done. */
  onRestored?: () => void;
  /** «Configura ora» after the reset: the guided setup. */
  onConfigure?: () => void;
};

/**
 * Impostazioni del Clima (clima.html, setSub, zcfgSheet, devSheet, genSheet, circSheet, addSheet): the
 * rooms with their sensors and devices, the Programs, device control and the system. A row opens a
 * sheet that changes a copy; "Fatto" saves it all, the X throws the copy away. The sheets of a sheet
 * (a sensor, a device) open over it and come back to it.
 */
export function ClimateSettingsPage({ config, callApi, states, registry, busy, onSave, onOpenPrograms, onClose, onReset, onRestored, onConfigure }: ClimateSettingsPageProps) {
  const s = useClimateSettingsCopy();
  const { locale, t } = useI18n();
  const [stack, setStack] = useState<Sheet[]>([]);
  const [draft, setDraft] = useState<ClimateHouseConfig>(config);
  const [search, setSearch] = useState('');
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState('');
  const [removal, setRemoval] = useState<Removal | null>(null);
  const [rooms, setRooms] = useState<ClimateRoomChoices | null>(null);

  const needsRooms = stack.some((sheet) => sheet.k === 'room' || sheet.k === 'pickRoom');
  useEffect(() => {
    if (!needsRooms || rooms) return undefined;
    let active = true;
    getClimateHouseRooms(callApi)
      .then((choices) => active && setRooms(choices))
      .catch(() => active && setRooms({ status: 'house_unavailable', rooms: [] }));
    return () => {
      active = false;
    };
  }, [needsRooms, rooms, callApi]);
  useEffect(() => {
    if (!message) return undefined;
    const timer = window.setTimeout(() => setMessage(''), MESSAGE_MS);
    return () => window.clearTimeout(timer);
  }, [message]);

  const label = (entityId: string) => entityLabel(entityId, states, registry);
  const edit = (change: (next: ClimateHouseConfig) => void) => {
    setDraft((current) => editConfig(current, change));
    setFailed(false);
  };
  const open = (sheet: Sheet, start: ClimateHouseConfig = config) => {
    setDraft(structuredClone(start));
    setFailed(false);
    setSearch('');
    setStack([sheet]);
  };
  const push = (sheet: Sheet) => {
    setSearch('');
    setStack((current) => [...current, sheet]);
  };
  const pop = () => {
    const top = stack[stack.length - 1];
    // A device left without an entity and a name was only started: it goes away with its sheet.
    if (top?.k === 'device') {
      const endpoint = draft.endpoints.find((item) => item.id === top.id);
      if (endpoint && !endpoint.entity.primaryEntityId && !endpoint.name.trim()) edit((next) => void (next.endpoints = next.endpoints.filter((item) => item.id !== top.id)));
    }
    setSearch('');
    setStack((current) => current.slice(0, -1));
  };
  const replaceRoot = (sheet: Sheet) => {
    setSearch('');
    setStack([sheet]);
  };

  const save = async (next: ClimateHouseConfig) => {
    if (configProblem(next)) return false;
    const ok = await onSave(next);
    if (ok) {
      setStack([]);
      setMessage(s('saved'));
    } else {
      setFailed(true);
    }
    return ok;
  };

  const areaName = (areaId: string | null) => (areaId ? (rooms?.rooms.find((room) => room.id === areaId)?.name ?? areaId) : s('room.areaNone'));
  const deviceCount = (zoneId: string, from: ClimateHouseConfig) => {
    const count = from.endpoints.filter((item) => item.zoneId === zoneId).length;
    return count === 0 ? s('devicesNone') : count === 1 ? s('devicesOne') : s('devicesMany', { count });
  };
  const servicesOf = (generator: ClimateGeneratorConfig) => {
    const text = generator.services.map((service) => s(`service.${service}`)).join(', ');
    return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
  };
  const circuitNote = (circuit: ClimateCircuitConfig) => {
    const roomNames = circuit.zoneIds.map((id) => config.zones.find((zone) => zone.id === id)?.name).filter(Boolean).join(', ');
    const sources = config.generators.filter((item) => item.circuitIds.includes(circuit.id)).map((item) => item.name).join(', ');
    return s('circuitRow', { rooms: roomNames || s('circuitNoRooms'), sources: sources || s('circuitNoSources') });
  };
  const programDays = config.schedules.filter((day) => day.events.length > 0).length;

  const confirmRemoval = async () => {
    if (!removal) return;
    const next = editConfig(draft, (value) => {
      if (removal.kind === 'room') value.zones = value.zones.filter((item) => item.id !== removal.id);
      if (removal.kind === 'gen') value.generators = value.generators.filter((item) => item.id !== removal.id);
      if (removal.kind === 'circ') value.circuits = value.circuits.filter((item) => item.id !== removal.id);
    });
    setRemoval(null);
    await save(next);
  };

  /* ---------- the sheets ---------- */

  const top = stack[stack.length - 1];
  const problemText = (problem: SettingsProblem | null) => (problem ? <span className="climate-error">{s(`problem.${problem}`)}</span> : null);
  const saveAction = (isNew: boolean | undefined, problem: SettingsProblem | null): GlassSheetAction => ({
    label: s(isNew ? 'add' : 'done'),
    onPress: () => void save(draft),
    disabled: busy || Boolean(problem) || Boolean(configProblem(draft)),
  });
  const backAction: GlassSheetAction = { label: s('done'), onPress: pop };
  const failure = failed ? <span className="climate-error">{s('saveFailed')}</span> : null;

  let sheet: { title: ReactNode; detail?: ReactNode; action?: GlassSheetAction; note?: ReactNode; body: ReactNode } | null = null;

  if (top?.k === 'room') {
    const zone = draft.zones.find((item) => item.id === top.id);
    if (zone) {
      const problem = roomProblem(draft, zone);
      const primary = zone.reference.primaryEntityId;
      const reading = primary ? readingOf(primary, states, 'temperature', locale) : null;
      const humidity = zone.humidityReference?.primaryEntityId ?? null;
      const humidityReading = humidity ? readingOf(humidity, states, 'humidity', locale) : null;
      const devices = draft.endpoints.filter((item) => item.zoneId === zone.id);
      const editZone = (change: (value: typeof zone) => void) => edit((next) => {
        const target = next.zones.find((item) => item.id === zone.id);
        if (target) change(target);
      });
      sheet = {
        title: zone.name || s('room.new'),
        detail: s('room.detail'),
        action: saveAction(top.isNew, problem),
        note: failure ?? problemText(problem),
        body: (
          <div className="climate-sheet" data-testid="climate-room-settings">
            <GlassTextInput label={s('name')} value={zone.name} onInput={(value) => editZone((item) => void (item.name = value))} onCommit={(value) => editZone((item) => void (item.name = value.trim()))} clearLabel={s('clear')} describeProblem={() => s('problem.name')} minLength={1} maxLength={NAME_LIMIT} />
            <GlassList ariaLabel={s('room.area')}>
              <GlassListRow title={s('room.area')} icon={<House size={17} strokeWidth={2.2} />} iconShape="square" iconColor="var(--climate-hot)" value={areaName(zone.areaId)} opens onPress={() => push({ k: 'pickRoom', zoneId: zone.id })} />
            </GlassList>
            <p className="climate-sheet-label">{s('room.temperature')}</p>
            <GlassList ariaLabel={s('room.temperature')}>
              <GlassListRow
                title={primary ? label(primary) : s('choose')}
                note={reading ? s('room.primaryReading', { value: reading }) : s('room.primary')}
                icon={<Thermometer size={17} strokeWidth={2.2} />}
                iconShape="square"
                iconColor="var(--climate-warn)"
                opens
                onPress={() => push({ k: 'pick', pick: { use: 'temperature', zoneId: zone.id, slot: -1 } })}
              />
              {zone.reference.fallbacks.map((entityId, index) => (
                <GlassListRow
                  key={entityId}
                  title={label(entityId)}
                  note={s('room.fallback', { n: index + 1 })}
                  icon={<Thermometer size={17} strokeWidth={2.2} />}
                  iconShape="square"
                  iconColor="var(--fn-tool)"
                  trailing={
                    <span className="climate-row-tools">
                      <button type="button" className="climate-event-remove" aria-label={`${s('moveUp')}: ${label(entityId)}`} onClick={() => editZone((item) => {
                        // The first backup goes up to main, and the main one becomes the first backup.
                        const list = item.reference.fallbacks;
                        if (index === 0) [item.reference.primaryEntityId, list[0]] = [list[0], item.reference.primaryEntityId];
                        else [list[index - 1], list[index]] = [list[index], list[index - 1]];
                      })}>
                        <ChevronUp size={15} strokeWidth={2.6} aria-hidden="true" />
                      </button>
                      <button type="button" className="climate-event-remove" aria-label={s('removeItem', { name: label(entityId) })} onClick={() => editZone((item) => void (item.reference.fallbacks = item.reference.fallbacks.filter((id) => id !== entityId)))}>
                        <X size={13} strokeWidth={2.6} aria-hidden="true" />
                      </button>
                    </span>
                  }
                />
              ))}
              {primary && zone.reference.fallbacks.length < 8 ? (
                <GlassListRow title={s('room.addFallback')} icon={<Plus size={17} strokeWidth={2.4} />} iconShape="square" tone="climate" onPress={() => push({ k: 'pick', pick: { use: 'temperature', zoneId: zone.id, slot: zone.reference.fallbacks.length } })} />
              ) : null}
            </GlassList>
            {zone.reference.fallbacks.length ? <p className="climate-note">{s('room.fallbackNote')}</p> : null}
            <p className="climate-sheet-label">{s('room.stale')}</p>
            <GlassChips size="dialog" ariaLabel={s('room.stale')} options={SENSOR_AGES.map((age) => ({ value: age, label: s(`age.${age}`) }))} value={sensorAge(zone)} onChange={(age) => editZone((item) => setSensorAge(item, age))} />
            <p className="climate-sheet-label">{s('room.humidity')}</p>
            <GlassList ariaLabel={s('room.humidity')}>
              <GlassListRow title={humidity ? label(humidity) : s('room.humidityNone')} note={humidityReading ?? undefined} icon={<Droplets size={17} strokeWidth={2.2} />} iconShape="square" iconColor="var(--climate-cold)" opens onPress={() => push({ k: 'pick', pick: { use: 'humidity', zoneId: zone.id } })} />
            </GlassList>
            <p className="climate-sheet-label">{s('room.devices')}</p>
            <GlassList ariaLabel={s('room.devices')}>
              {devices.map((endpoint) => (
                <GlassListRow
                  key={endpoint.id}
                  title={endpoint.name || s('device.new')}
                  note={deviceProblem(endpoint) ? problemText(deviceProblem(endpoint)) : `${s(`kind.${endpoint.kind}`)} · ${s(endpoint.executionOwnership === 'domus_supervised' ? 'device.ownedRow.on' : 'device.ownedRow.off')}`}
                  icon={<AirVent size={17} strokeWidth={2.2} />}
                  iconShape="square"
                  iconColor="var(--fn-tool)"
                  opens
                  onPress={() => push({ k: 'device', id: endpoint.id })}
                />
              ))}
              <GlassListRow
                title={s('room.addDevice')}
                icon={<Plus size={17} strokeWidth={2.4} />}
                iconShape="square"
                tone="climate"
                onPress={() => {
                  const endpoint = newEndpoint(zone.id);
                  edit((next) => void next.endpoints.push(endpoint));
                  push({ k: 'device', id: endpoint.id });
                }}
              />
            </GlassList>
            {top.isNew ? null : (
              <GlassButton variant="text" className="climate-delete" onClick={() => setRemoval({ kind: 'room', id: zone.id, name: zone.name })}>
                {s('room.remove')}
              </GlassButton>
            )}
          </div>
        ),
      };
    }
  } else if (top?.k === 'device') {
    const endpoint = draft.endpoints.find((item) => item.id === top.id);
    if (endpoint) {
      const skills = deviceSkills(endpoint);
      const regulable = canDomusRegulate(endpoint);
      const circuit = draft.circuits.find((item) => item.id === endpoint.circuitId);
      const editDevice = (change: (value: ClimateEndpointConfig) => void) => edit((next) => {
        const target = next.endpoints.find((item) => item.id === endpoint.id);
        if (target) change(target);
      });
      sheet = {
        title: endpoint.name || s('device.new'),
        detail: s('device.detail'),
        action: backAction,
        note: problemText(deviceProblem(endpoint)),
        body: (
          <div className="climate-sheet" data-testid="climate-device-settings">
            <GlassTextInput label={s('name')} value={endpoint.name} onInput={(value) => editDevice((item) => void (item.name = value))} onCommit={(value) => editDevice((item) => void (item.name = value.trim()))} clearLabel={s('clear')} describeProblem={() => s('problem.name')} minLength={1} maxLength={NAME_LIMIT} />
            <p className="climate-sheet-label">{s('device.kind')}</p>
            <GlassChips size="dialog" ariaLabel={s('device.kind')} options={DEVICE_KINDS.map((kind) => ({ value: kind, label: s(`kind.${kind}`) }))} value={endpoint.kind} onChange={(kind) => editDevice((item) => setDeviceKind(item, kind))} />
            <GlassList ariaLabel={s('device.entity')}>
              <GlassListRow title={s('device.entity')} note={endpoint.entity.primaryEntityId ?? s('choose')} icon={<AirVent size={17} strokeWidth={2.2} />} iconShape="square" iconColor="var(--fn-tool)" opens onPress={() => push({ k: 'pick', pick: { use: 'device', endpointId: endpoint.id } })} />
            </GlassList>
            <p className="climate-sheet-label">{s('device.can')}</p>
            <GlassList ariaLabel={s('device.can')}>
              {DEVICE_SKILLS.map((skill) => (
                <GlassListRow
                  key={skill}
                  title={s(`skill.${skill}`)}
                  icon={SKILL_ICON[skill].icon}
                  iconShape="square"
                  iconColor={SKILL_ICON[skill].color}
                  trailing={<GlassSwitch label={s(`skill.${skill}`)} checked={skills[skill]} disabled={!skillAllowed(endpoint, skill)} onChange={(on: boolean) => editDevice((item) => setDeviceSkill(item, skill, on))} />}
                />
              ))}
            </GlassList>
            {draft.circuits.length ? (
              <GlassList ariaLabel={s('device.circuit')}>
                <GlassListRow title={s('device.circuit')} value={circuit ? circuit.name : s('device.circuitNone')} icon={<Waves size={17} strokeWidth={2.2} />} iconShape="square" iconColor="var(--climate-warn)" opens onPress={() => push({ k: 'circuitOf', endpointId: endpoint.id })} />
              </GlassList>
            ) : null}
            <GlassList ariaLabel={s('device.owned')}>
              <GlassListRow
                title={s('device.owned')}
                note={s(regulable ? 'device.ownedNote' : 'device.ownedNo')}
                trailing={<GlassSwitch label={s('device.owned')} checked={endpoint.executionOwnership === 'domus_supervised'} disabled={!regulable} onChange={(on: boolean) => editDevice((item) => setDomusRegulates(item, on))} />}
              />
            </GlassList>
            <GlassButton
              variant="text"
              className="climate-delete"
              onClick={() => {
                edit((next) => void (next.endpoints = next.endpoints.filter((item) => item.id !== endpoint.id)));
                setStack((current) => current.slice(0, -1));
              }}
            >
              {s('device.remove')}
            </GlassButton>
          </div>
        ),
      };
    }
  } else if (top?.k === 'gen') {
    const generator = draft.generators.find((item) => item.id === top.id);
    if (generator) {
      const problem = generatorProblem(generator);
      const editGenerator = (change: (value: ClimateGeneratorConfig) => void) => edit((next) => {
        const target = next.generators.find((item) => item.id === generator.id);
        if (target) change(target);
      });
      const water = generator.setpointKind === 'generator_water_temperature';
      sheet = {
        title: generator.name || s('gen.new'),
        detail: s('gen.detail'),
        action: saveAction(top.isNew, problem),
        note: failure ?? problemText(problem),
        body: (
          <div className="climate-sheet" data-testid="climate-generator-settings">
            <GlassTextInput label={s('name')} value={generator.name} onInput={(value) => editGenerator((item) => void (item.name = value))} onCommit={(value) => editGenerator((item) => void (item.name = value.trim()))} clearLabel={s('clear')} describeProblem={() => s('problem.name')} minLength={1} maxLength={NAME_LIMIT} />
            <p className="climate-sheet-label">{s('device.kind')}</p>
            <GlassChips size="dialog" ariaLabel={s('device.kind')} options={GENERATOR_KINDS.map((kind) => ({ value: kind, label: s(`genKind.${kind}`) }))} value={generator.kind} onChange={(kind) => editGenerator((item) => setGeneratorKind(item, kind))} />
            <p className="climate-sheet-label">{s('gen.services')}</p>
            <GlassList ariaLabel={s('gen.services')}>
              {SERVICES.map((item) => (
                <GlassListRow
                  key={item.service}
                  title={s(item.label)}
                  note={item.service === 'domestic_hot_water' ? s('gen.waterNote') : undefined}
                  icon={item.icon}
                  iconShape="square"
                  iconColor={item.color}
                  trailing={<GlassSwitch label={s(item.label)} checked={generator.services.includes(item.service)} onChange={(on: boolean) => editGenerator((value) => setGeneratorService(value, item.service, on))} />}
                />
              ))}
            </GlassList>
            <GlassList ariaLabel={s('device.entity')}>
              <GlassListRow title={s('device.entity')} note={generator.entity.primaryEntityId ?? s('gen.entityNone')} icon={<Heater size={17} strokeWidth={2.2} />} iconShape="square" iconColor="var(--climate-bad)" opens onPress={() => push({ k: 'pick', pick: { use: 'generator', generatorId: generator.id } })} />
              <GlassListRow
                title={s('gen.setpoint')}
                note={s('gen.setpointNote')}
                icon={<Thermometer size={17} strokeWidth={2.2} />}
                iconShape="square"
                iconColor="var(--climate-warn)"
                trailing={<GlassSwitch label={s('gen.setpoint')} checked={water} disabled={generator.kind === 'thermostove' || (!water && !canSetWater(generator))} onChange={(on: boolean) => editGenerator((value) => void (value.setpointKind = on ? 'generator_water_temperature' : 'none'))} />}
              />
            </GlassList>
            <p className="climate-sheet-label">{s('gen.circuits')}</p>
            {draft.circuits.length ? (
              <GlassChips
                size="dialog"
                multiple
                ariaLabel={s('gen.circuits')}
                options={draft.circuits.map((item) => ({ value: item.id, label: item.name || s('circ.new') }))}
                value={generator.circuitIds}
                onChange={(ids) => edit((next) => draft.circuits.forEach((item) => setGeneratorCircuit(next, generator.id, item.id, ids.includes(item.id))))}
              />
            ) : (
              <p className="climate-note">{s('gen.circuitsNone')}</p>
            )}
            {top.isNew ? null : (
              <GlassButton variant="text" className="climate-delete" onClick={() => setRemoval({ kind: 'gen', id: generator.id, name: generator.name })}>
                {s('gen.remove')}
              </GlassButton>
            )}
          </div>
        ),
      };
    }
  } else if (top?.k === 'circ') {
    const circuit = draft.circuits.find((item) => item.id === top.id);
    if (circuit) {
      const problem = circuitProblem(circuit);
      const skills = circuitSkills(circuit);
      const valves = draft.endpoints.filter((item) => item.circuitId === circuit.id);
      const controller = circuit.controller?.primaryEntityId ?? null;
      const editCircuit = (change: (value: ClimateCircuitConfig) => void) => edit((next) => {
        const target = next.circuits.find((item) => item.id === circuit.id);
        if (target) change(target);
      });
      sheet = {
        title: circuit.name || s('circ.new'),
        detail: s('circ.detail'),
        action: saveAction(top.isNew, problem),
        note: failure ?? problemText(problem),
        body: (
          <div className="climate-sheet" data-testid="climate-circuit-settings">
            <GlassTextInput label={s('name')} value={circuit.name} onInput={(value) => editCircuit((item) => void (item.name = value))} onCommit={(value) => editCircuit((item) => void (item.name = value.trim()))} clearLabel={s('clear')} describeProblem={() => s('problem.name')} minLength={1} maxLength={NAME_LIMIT} />
            <p className="climate-sheet-label">{s('device.kind')}</p>
            <GlassChips size="dialog" ariaLabel={s('device.kind')} options={CIRCUIT_KINDS.map((kind) => ({ value: kind, label: s(`circKind.${kind}`) }))} value={circuit.kind} onChange={(kind) => editCircuit((item) => void (item.kind = kind))} />
            <p className="climate-sheet-label">{s('device.can')}</p>
            <GlassList ariaLabel={s('device.can')}>
              {(['heat', 'cool'] as const).map((skill) => (
                <GlassListRow
                  key={skill}
                  title={s(`skill.${skill}`)}
                  note={skill === 'cool' ? s('circ.coolNote') : undefined}
                  icon={SKILL_ICON[skill].icon}
                  iconShape="square"
                  iconColor={SKILL_ICON[skill].color}
                  trailing={<GlassSwitch label={s(`skill.${skill}`)} checked={skills[skill]} onChange={(on: boolean) => editCircuit((item) => setCircuitSkill(item, skill, on))} />}
                />
              ))}
            </GlassList>
            <p className="climate-sheet-label">{s('circ.rooms')}</p>
            {valves.length ? (
              <GlassList ariaLabel={s('circ.rooms')}>
                {valves.map((endpoint) => (
                  <GlassListRow key={endpoint.id} title={endpoint.name} note={s('circ.valve', { room: draft.zones.find((zone) => zone.id === endpoint.zoneId)?.name ?? '' })} icon={<AirVent size={17} strokeWidth={2.2} />} iconShape="square" iconColor="var(--fn-tool)" />
                ))}
              </GlassList>
            ) : (
              <p className="climate-note">{s('circ.roomsNone')}</p>
            )}
            <p className="climate-sheet-label">{s('circ.sources')}</p>
            {draft.generators.length ? (
              <GlassChips
                size="dialog"
                multiple
                ariaLabel={s('circ.sources')}
                options={draft.generators.map((item) => ({ value: item.id, label: item.name || s('gen.new') }))}
                value={draft.generators.filter((item) => item.circuitIds.includes(circuit.id)).map((item) => item.id)}
                onChange={(ids) => edit((next) => draft.generators.forEach((item) => setGeneratorCircuit(next, item.id, circuit.id, ids.includes(item.id))))}
              />
            ) : (
              <p className="climate-note">{s('circ.sourcesNone')}</p>
            )}
            <GlassList ariaLabel={s('circ.controller')}>
              <GlassListRow title={s('circ.controller')} note={controller ? label(controller) : s('circ.controllerNone')} icon={<Thermometer size={17} strokeWidth={2.2} />} iconShape="square" iconColor="var(--fn-tool)" opens onPress={() => push({ k: 'pick', pick: { use: 'controller', circuitId: circuit.id } })} />
            </GlassList>
            {top.isNew ? null : (
              <GlassButton variant="text" className="climate-delete" onClick={() => setRemoval({ kind: 'circ', id: circuit.id, name: circuit.name })}>
                {s('gen.remove')}
              </GlassButton>
            )}
          </div>
        ),
      };
    }
  } else if (top?.k === 'add') {
    const addGenerator = (kind: ClimateGeneratorConfig['kind']) => {
      const generator = newGenerator(kind);
      generator.name = s(`genKind.${kind}`);
      edit((next) => void next.generators.push(generator));
      replaceRoot({ k: 'gen', id: generator.id, isNew: true });
    };
    sheet = {
      title: s('addSheet.title'),
      body: (
        <div className="climate-sheet" data-testid="climate-add-settings">
          <p className="climate-sheet-label">{s('addSheet.sources')}</p>
          <GlassList ariaLabel={s('addSheet.sources')}>
            <GlassListRow title={s('genKind.boiler')} note={s('addSheet.boiler')} icon={<Heater size={17} strokeWidth={2.2} />} iconShape="square" iconColor="var(--climate-bad)" opens onPress={() => addGenerator('boiler')} />
            <GlassListRow title={s('genKind.thermostove')} note={s('addSheet.stove')} icon={<Flame size={17} strokeWidth={2.2} />} iconShape="square" iconColor="var(--climate-warn)" opens onPress={() => addGenerator('thermostove')} />
            <GlassListRow title={s('genKind.heat_pump')} note={s('addSheet.heatPump')} icon={<Snowflake size={17} strokeWidth={2.2} />} iconShape="square" iconColor="var(--climate-cold)" opens onPress={() => addGenerator('heat_pump')} />
          </GlassList>
          <p className="climate-sheet-label">{s('addSheet.distribution')}</p>
          <GlassList ariaLabel={s('addSheet.distribution')}>
            <GlassListRow
              title={s('addSheet.circuit')}
              note={s('addSheet.circuitNote')}
              icon={<Waves size={17} strokeWidth={2.2} />}
              iconShape="square"
              iconColor="var(--climate-warn)"
              opens
              onPress={() => {
                const circuit = newCircuit();
                circuit.name = s('circKind.radiators');
                edit((next) => void next.circuits.push(circuit));
                replaceRoot({ k: 'circ', id: circuit.id, isNew: true });
              }}
            />
          </GlassList>
        </div>
      ),
    };
  } else if (top?.k === 'pickRoom') {
    const zone = top.zoneId ? draft.zones.find((item) => item.id === top.zoneId) : undefined;
    const used = new Set(draft.zones.filter((item) => item.id !== top.zoneId).map((item) => item.areaId).filter(Boolean));
    const free = rooms?.rooms.filter((room) => !used.has(room.id)) ?? [];
    const choose = (value: string) => {
      const room = rooms?.rooms.find((item) => item.id === value) ?? null;
      if (zone) {
        edit((next) => {
          const target = next.zones.find((item) => item.id === zone.id);
          if (!target) return;
          const oldName = areaName(target.areaId);
          if (room && (!target.name.trim() || target.name === oldName)) target.name = room.name;
          target.areaId = room?.id ?? null;
        });
        pop();
        return;
      }
      const created = newZone();
      created.name = room?.name ?? '';
      created.areaId = room?.id ?? null;
      edit((next) => void next.zones.push(created));
      replaceRoot({ k: 'room', id: created.id, isNew: true });
    };
    sheet = {
      title: s('pickRoom.title'),
      detail: s('pickRoom.detail'),
      body: (
        <div className="climate-sheet" data-testid="climate-pick-room">
          {rooms === null ? <p className="climate-note">…</p> : null}
          {rooms?.status === 'house_unavailable' ? <p className="climate-note">{s('pickRoom.unavailable')}</p> : null}
          {rooms?.status === 'available' && !free.length ? <p className="climate-note">{s('pickRoom.allUsed')}</p> : null}
          {rooms ? (
            <GlassChoiceRows
              ariaLabel={s('pickRoom.title')}
              options={[...free.map((room) => ({ value: room.id, label: room.name, note: room.floorName ?? undefined })), { value: NO_ROOM, label: s('pickRoom.none') }]}
              value={zone ? (zone.areaId ?? NO_ROOM) : null}
              onChange={(value) => choose(value === NO_ROOM ? '' : value)}
            />
          ) : null}
        </div>
      ),
    };
  } else if (top?.k === 'pick') {
    const pick = top.pick;
    const use: EntityUse = pick.use === 'device' ? 'device' : pick.use;
    const titleKey = ({ temperature: 'pick.temperature', humidity: 'pick.humidity', device: 'pick.device', generator: 'pick.generator', controller: 'pick.controller' } as const)[pick.use];
    let current: string | null = null;
    let taken = new Set<string>();
    let allowNone = false;
    if (pick.use === 'temperature' || pick.use === 'humidity') {
      const zone = draft.zones.find((item) => item.id === pick.zoneId);
      if (pick.use === 'temperature' && zone) {
        current = pick.slot < 0 ? zone.reference.primaryEntityId || null : (zone.reference.fallbacks[pick.slot] ?? null);
        taken = new Set([zone.reference.primaryEntityId, ...zone.reference.fallbacks].filter((id) => id && id !== current));
      }
      if (pick.use === 'humidity') {
        current = zone?.humidityReference?.primaryEntityId ?? null;
        allowNone = true;
      }
    } else if (pick.use === 'device') {
      current = draft.endpoints.find((item) => item.id === pick.endpointId)?.entity.primaryEntityId ?? null;
    } else if (pick.use === 'generator') {
      const generator = draft.generators.find((item) => item.id === pick.generatorId);
      current = generator?.entity.primaryEntityId ?? null;
      allowNone = generator?.kind !== 'thermostove';
    } else {
      current = draft.circuits.find((item) => item.id === pick.circuitId)?.controller?.primaryEntityId ?? null;
      allowNone = true;
    }
    const { choices, more } = entityChoices(states, registry, use, search);
    const options = [
      ...(allowNone ? [{ value: NO_ENTITY, label: s('pick.none') }] : []),
      ...choices.filter((item) => !taken.has(item.id)).map((item) => ({ value: item.id, label: item.label, note: item.id })),
    ];
    const choose = (value: string) => {
      const entityId = value === NO_ENTITY ? null : value;
      edit((next) => {
        if (pick.use === 'temperature') {
          const zone = next.zones.find((item) => item.id === pick.zoneId);
          if (!zone || !entityId) return;
          if (pick.slot < 0) zone.reference.primaryEntityId = entityId;
          else zone.reference.fallbacks[pick.slot] = entityId;
        } else if (pick.use === 'humidity') {
          const zone = next.zones.find((item) => item.id === pick.zoneId);
          if (!zone) return;
          if (entityId) zone.humidityReference = { ...(zone.humidityReference ?? { fallbacks: [] }), primaryEntityId: entityId, fallbacks: (zone.humidityReference?.fallbacks ?? []).filter((id) => id !== entityId) };
          else delete zone.humidityReference;
        } else if (pick.use === 'device') {
          const endpoint = next.endpoints.find((item) => item.id === pick.endpointId);
          if (endpoint) setDeviceEntity(endpoint, entityId, entityId ? label(entityId) : '');
        } else if (pick.use === 'generator') {
          const generator = next.generators.find((item) => item.id === pick.generatorId);
          if (generator) setGeneratorEntity(generator, entityId, entityId ? label(entityId) : '');
        } else {
          const circuit = next.circuits.find((item) => item.id === pick.circuitId);
          if (circuit) circuit.controller = entityId ? { primaryEntityId: entityId, relatedControls: circuit.controller?.relatedControls ?? [] } : null;
        }
      });
      pop();
    };
    sheet = {
      title: s(titleKey),
      body: (
        <div className="climate-sheet" data-testid="climate-pick-entity">
          <GlassSearchField value={search} onChange={setSearch} label={s('pick.search')} clearLabel={s('clear')} />
          {options.length ? (
            <GlassChoiceRows ariaLabel={s(titleKey)} options={options} value={current ?? (allowNone ? NO_ENTITY : null)} onChange={choose} />
          ) : (
            <p className="climate-note">{s('pick.empty')}</p>
          )}
          {more ? <p className="climate-note">{s('pick.more')}</p> : null}
        </div>
      ),
    };
  } else if (top?.k === 'circuitOf') {
    const endpoint = draft.endpoints.find((item) => item.id === top.endpointId);
    sheet = {
      title: s('pick.circuit'),
      body: (
        <div className="climate-sheet" data-testid="climate-pick-circuit">
          <GlassChoiceRows
            ariaLabel={s('pick.circuit')}
            options={[{ value: NO_ROOM, label: s('device.circuitNone') }, ...draft.circuits.map((item) => ({ value: item.id, label: item.name || s('circ.new') }))]}
            value={endpoint?.circuitId ?? NO_ROOM}
            onChange={(value) => {
              edit((next) => {
                const target = next.endpoints.find((item) => item.id === top.endpointId);
                if (target) setDeviceCircuit(target, value === NO_ROOM ? null : value);
              });
              pop();
            }}
          />
        </div>
      ),
    };
  }

  /* ---------- the page ---------- */

  const zones = config.zones;
  return (
    <SubPage title={s('title')} detail={s('detail')} onClose={onClose} backLabel={s('back')}>
      <GlassList title={s('rooms')} headingLevel={2} footer={zones.length ? undefined : s('roomsEmpty')}>
        {zones.map((zone) => (
          <GlassListRow
            key={zone.id}
            title={zone.name}
            note={s('roomRow', { sensor: zone.reference.primaryEntityId ? label(zone.reference.primaryEntityId) : s('noSensor'), devices: deviceCount(zone.id, config) })}
            icon={<House size={17} strokeWidth={2.2} />}
            iconShape="square"
            iconColor="var(--climate-hot)"
            opens
            onPress={() => open({ k: 'room', id: zone.id })}
          />
        ))}
        <GlassListRow title={s('addRoom')} icon={<Plus size={17} strokeWidth={2.4} />} iconShape="square" tone="climate" onPress={() => open({ k: 'pickRoom' })} />
      </GlassList>

      {onOpenPrograms ? (
        <GlassList title={s('programs')} headingLevel={2}>
          <GlassListRow title={s('programsRow')} note={s('programsNote', { days: programDays, profiles: config.profiles.length })} icon={<Clock size={17} strokeWidth={2.2} />} iconShape="square" iconColor="var(--fn-casa)" opens onPress={onOpenPrograms} />
        </GlassList>
      ) : null}

      <GlassList title={s('command')} headingLevel={2} footer={s('commandNote')}>
        <GlassListRow
          title={s('commandRow')}
          icon={<Power size={17} strokeWidth={2.2} />}
          iconShape="square"
          iconColor="var(--fn-tool)"
          trailing={<GlassSwitch label={s('commandRow')} checked={config.physicalExecutionEnabled === true} disabled={busy} onChange={(on: boolean) => void save(editConfig(config, (next) => void (next.physicalExecutionEnabled = on)))} />}
        />
      </GlassList>

      <GlassList
        title={
          <span className="climate-list-title">
            {s('plant')}
            <span className="climate-badge">{s('advanced')}</span>
          </span>
        }
        headingLevel={2}
        footer={s('plantNote')}
      >
        {config.generators.map((generator) => (
          <GlassListRow key={generator.id} title={generator.name} note={servicesOf(generator)} icon={<Heater size={17} strokeWidth={2.2} />} iconShape="square" iconColor="var(--climate-bad)" opens onPress={() => open({ k: 'gen', id: generator.id })} />
        ))}
        {config.circuits.map((circuit) => (
          <GlassListRow key={circuit.id} title={circuit.name} note={circuitNote(circuit)} icon={<Waves size={17} strokeWidth={2.2} />} iconShape="square" iconColor="var(--climate-warn)" opens onPress={() => open({ k: 'circ', id: circuit.id })} />
        ))}
        <GlassListRow title={s('addPlant')} icon={<Plus size={17} strokeWidth={2.4} />} iconShape="square" tone="climate" onPress={() => open({ k: 'add' })} />
      </GlassList>

      {message ? (
        <p className="climate-note" role="status" data-testid="climate-settings-message">
          {message}
        </p>
      ) : null}

      <GlassSheet
        isOpen={Boolean(sheet)}
        onClose={pop}
        title={sheet?.title ?? ''}
        detail={sheet?.detail}
        action={sheet?.action}
        note={sheet?.note}
        closeLabel={stack.length > 1 ? t('common.back') : undefined}
      >
        {sheet?.body}
      </GlassSheet>

      {onReset ? <FunctionResetSection fn="climate" callApi={callApi} onReset={onReset} onRestored={onRestored} onConfigure={onConfigure} /> : null}

      <GlassConfirmDialog
        isOpen={Boolean(removal)}
        onClose={() => setRemoval(null)}
        onConfirm={() => void confirmRemoval()}
        title={removal ? s(removal.kind === 'room' ? 'room.removeTitle' : 'plant.removeTitle', { name: removal.name }) : ''}
        description={removal ? s(removal.kind === 'room' ? 'room.removeText' : 'plant.removeText') : undefined}
        confirmLabel={s('remove')}
        cancelLabel={s('cancel')}
        confirmTone="danger"
        iconTone="danger"
        busy={busy}
      />
    </SubPage>
  );
}

export default ClimateSettingsPage;

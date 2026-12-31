import type { MockEntityStateMap } from '../../../../types/ha';
import type {
  EnergyContract,
  EnergyDeviceDocument,
  EnergyMeterRole,
  EnergyModuleId,
  EnergyPlant,
  EnergyTariff,
  EnergyTariffScheme,
} from '../../../../services/energyCoreClient';
import { entityProblem, type SensorKind } from '../energySensorCatalog';

/*
 * The guided setup of Energia (docs/design/sezioni/energia.html, «Configurazione»): the answers of the six
 * steps, what Domus proposes from the discovery and the profile they become on «Avvia l'Energia». Pure.
 */

export const ENERGY_SETUP_STEPS = ['plant', 'sensors', 'battery', 'tariff', 'meter', 'summary'] as const;
export type EnergySetupStep = (typeof ENERGY_SETUP_STEPS)[number];

export type PlantPart = 'solar' | 'battery' | 'wallbox';
export const PLANT_PARTS: readonly PlantPart[] = ['solar', 'battery', 'wallbox'];

export const CONTRACT_CHOICES = [3, 4.5, 6] as const;

/** One sensor of the plant, as a row of the step «Collega i sensori». */
export type SensorSlot = {
  key: string;
  module: EnergyModuleId;
  role: string;
  kind: SensorKind;
  /** Meters (kWh) feed the history and the cost; power and charge the page of now. */
  meter: boolean;
  required: boolean;
};

export type EnergySetupAnswers = {
  has: Record<PlantPart, boolean>;
  /** The entity of each slot, by slot key ("grid.net_power", "grid.import_energy"…). */
  sensors: Record<string, string | null>;
  usableKwh: number;
  reservePercent: number;
  scheme: EnergyTariffScheme;
  prices: { single: number; f1: number; f23: number; f2: number; f3: number };
  exportPrice: number;
  contractKw: number;
  contractOther: boolean;
  warn: boolean;
};

/** What the guide starts from: the plant Domus found and what the profile already holds. */
export type EnergySetupHome = {
  states: MockEntityStateMap;
  suggestion: EnergyPlant | null;
  revision: number;
  retired: readonly string[];
  tariff: EnergyTariff | null;
  contract: EnergyContract | null;
};

export type EnergySetupDraft = { step: EnergySetupStep; answers: EnergySetupAnswers };

const DRAFT_KEY = 'domus.energy.setupDraft';
const DEFAULT_PRICES = { single: 0.25, f1: 0.27, f23: 0.24, f2: 0.26, f3: 0.22 };

export function stepsOf(answers: Pick<EnergySetupAnswers, 'has'>): EnergySetupStep[] {
  return ENERGY_SETUP_STEPS.filter((step) => step !== 'battery' || answers.has.battery);
}

const firstDevice = (plant: EnergyPlant | null, module: EnergyModuleId): EnergyDeviceDocument | undefined => plant?.[module]?.devices[0];

/** Grid and battery read either one signed power or two (in and out): the suggestion decides. */
function splitOf(plant: EnergyPlant | null, module: 'grid' | 'battery'): boolean {
  const sensors = firstDevice(plant, module)?.power?.sensors ?? {};
  const split = module === 'grid' ? ['import_power', 'export_power'] : ['charge_power', 'discharge_power'];
  return !sensors.net_power && split.some((role) => sensors[role]);
}

export function slotsOf(answers: Pick<EnergySetupAnswers, 'has'>, suggestion: EnergyPlant | null): SensorSlot[] {
  const slot = (module: EnergyModuleId, role: string, kind: SensorKind, required: boolean): SensorSlot => ({ key: `${module}.${role}`, module, role, kind, meter: kind === 'energy', required });
  const slots: SensorSlot[] = splitOf(suggestion, 'grid')
    ? [slot('grid', 'import_power', 'power', true), slot('grid', 'export_power', 'power', false)]
    : [slot('grid', 'net_power', 'power', true)];
  if (answers.has.solar) slots.push(slot('solar', 'production_power', 'power', true));
  if (answers.has.battery) {
    slots.push(slot('battery', 'state_of_charge', 'soc', true));
    if (splitOf(suggestion, 'battery')) slots.push(slot('battery', 'charge_power', 'power', true), slot('battery', 'discharge_power', 'power', true));
    else slots.push(slot('battery', 'net_power', 'power', true));
  }
  // The wallbox can wait: without its sensor the rest of the house starts, and it is added later (energia.html).
  if (answers.has.wallbox) slots.push(slot('wallbox', 'charging_power', 'power', false));
  slots.push(slot('grid', 'import_energy', 'energy', false), slot('grid', 'export_energy', 'energy', false));
  if (answers.has.solar) slots.push(slot('solar', 'production_energy', 'energy', false));
  return slots;
}

function suggestedSensor(suggestion: EnergyPlant | null, slot: Pick<SensorSlot, 'module' | 'role' | 'meter'>): string | null {
  const device = firstDevice(suggestion, slot.module);
  if (!device) return null;
  if (slot.meter) return device.energy?.[slot.role as EnergyMeterRole]?.[0] ?? null;
  return device.power?.sensors[slot.role] ?? null;
}

/** The sensors of Home Assistant that fit a slot, the right ones first, by name. */
export function sensorChoices(states: MockEntityStateMap, kind: SensorKind): { id: string; name: string; unit: string | null }[] {
  return Object.keys(states)
    .filter((id) => id.startsWith('sensor.') && entityProblem(states, kind, id) === null)
    .map((id) => {
      const raw = states[id].rawAttributes ?? {};
      const name = typeof raw.friendly_name === 'string' && raw.friendly_name ? raw.friendly_name : id;
      const unit = typeof raw.unit_of_measurement === 'string' ? raw.unit_of_measurement : null;
      return { id, name, unit };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'it'));
}

export function sensorName(states: MockEntityStateMap, id: string | null): string | null {
  if (!id) return null;
  const name = states[id]?.rawAttributes?.friendly_name;
  return typeof name === 'string' && name ? name : id;
}

export function suggestAnswers(home: EnergySetupHome): EnergySetupAnswers {
  const has = {
    solar: Boolean(home.suggestion?.solar?.devices.length),
    battery: Boolean(home.suggestion?.battery?.devices.length),
    wallbox: Boolean(home.suggestion?.wallbox?.devices.length),
  };
  const sensors: Record<string, string | null> = {};
  // Every slot the plant could have: switching a part on in step 1 finds its sensors already chosen.
  for (const slot of slotsOf({ has: { solar: true, battery: true, wallbox: true } }, home.suggestion)) {
    sensors[slot.key] = suggestedSensor(home.suggestion, slot);
  }
  const usable = firstDevice(home.suggestion, 'battery')?.capacity?.usable_kwh;
  return {
    has,
    sensors,
    usableKwh: typeof usable === 'number' && usable > 0 ? usable : 10,
    reservePercent: firstDevice(home.suggestion, 'battery')?.capacity?.reserve_percent ?? 10,
    ...costAnswers(home.tariff, home.contract),
  };
}

export type CostAnswers = Pick<EnergySetupAnswers, 'scheme' | 'prices' | 'exportPrice' | 'contractKw' | 'contractOther' | 'warn'>;

/** The answers of the steps Tariffa and Contatore from what is stored: the guide and the sheets of the settings. */
export function costAnswers(tariff: EnergyTariff | null, contract: EnergyContract | null): CostAnswers {
  const power = contract?.power_kw ?? 4.5;
  return {
    scheme: tariff?.scheme ?? 'three_band',
    prices: { ...DEFAULT_PRICES, ...(tariff?.prices ?? {}) },
    exportPrice: tariff?.export_price ?? 0.1,
    contractKw: power,
    contractOther: !(CONTRACT_CHOICES as readonly number[]).includes(power),
    warn: contract?.warn ?? true,
  };
}

/** The tariff of the answers; what the steps do not ask (fixed fee, VAT) stays as stored. */
export function tariffFromAnswers(answers: Pick<EnergySetupAnswers, 'scheme' | 'prices' | 'exportPrice'>, stored: EnergyTariff | null, withExport: boolean): EnergyTariff {
  const prices: Record<string, number> = {};
  for (const key of PRICE_KEYS[answers.scheme]) prices[key] = answers.prices[key];
  return {
    scheme: answers.scheme,
    prices,
    fixed_monthly: stored?.fixed_monthly ?? null,
    vat_percent: stored?.vat_percent ?? null,
    export_price: withExport ? answers.exportPrice : stored?.export_price ?? null,
  };
}

/** Whether a step still misses an answer: «Continua» stays off. */
export function stepBlocked(answers: EnergySetupAnswers, step: EnergySetupStep, home: Pick<EnergySetupHome, 'states' | 'suggestion'>): boolean {
  if (step === 'sensors') {
    return slotsOf(answers, home.suggestion).some((slot) => {
      const id = answers.sensors[slot.key];
      if (!id) return slot.required;
      return entityProblem(home.states, slot.kind, id) !== null;
    });
  }
  if (step === 'battery') return !(answers.usableKwh > 0) || answers.reservePercent < 0 || answers.reservePercent > 90;
  if (step === 'tariff') {
    const keys = PRICE_KEYS[answers.scheme];
    return keys.some((key) => !(answers.prices[key] > 0)) || answers.exportPrice < 0;
  }
  if (step === 'meter') return !(answers.contractKw >= 0.5 && answers.contractKw <= 100);
  return false;
}

export const PRICE_KEYS: Record<EnergyTariffScheme, readonly ('single' | 'f1' | 'f23' | 'f2' | 'f3')[]> = {
  single: ['single'],
  two_band: ['f1', 'f23'],
  three_band: ['f1', 'f2', 'f3'],
};

/** Ids of new devices: free, never one retired by an earlier plant (they keep their history). */
function freeId(module: EnergyModuleId, taken: Set<string>, wanted?: string) {
  if (wanted && wanted.startsWith(`${module}-`) && !taken.has(wanted)) {
    taken.add(wanted);
    return wanted;
  }
  let index = 1;
  while (taken.has(`${module}-${index}`)) index += 1;
  const id = `${module}-${index}`;
  taken.add(id);
  return id;
}

/** The plant, the tariff and the contract that «Avvia l'Energia» saves. */
export function buildEnergyProfile(answers: EnergySetupAnswers, home: EnergySetupHome): { plant: EnergyPlant; tariff: EnergyTariff; contract: EnergyContract } {
  const taken = new Set(home.retired);
  const slots = slotsOf(answers, home.suggestion);
  const plant: EnergyPlant = {};
  const modules: EnergyModuleId[] = ['grid', ...PLANT_PARTS.filter((part) => answers.has[part])];
  for (const module of modules) {
    const suggested = firstDevice(home.suggestion, module);
    const own = slots.filter((slot) => slot.module === module);
    const sensors: Record<string, string> = {};
    const energy: Partial<Record<EnergyMeterRole, string[]>> = {};
    for (const slot of own) {
      const id = answers.sensors[slot.key];
      if (!id) continue;
      if (slot.meter) energy[slot.role as EnergyMeterRole] = [id];
      else sensors[slot.role] = id;
    }
    // A part with nothing to read yet is left out: Domus Core refuses a device without a sensor or a meter.
    if (module !== 'grid' && !Object.keys(sensors).length && !Object.keys(energy).length) continue;
    const signed = sensors.net_power !== undefined;
    const convention = module === 'grid' ? 'positive_import' : module === 'battery' ? 'positive_discharge' : undefined;
    const device: EnergyDeviceDocument = {
      id: freeId(module, taken, suggested?.id),
      name: suggested?.name ?? null,
      ha_device_id: suggested?.ha_device_id ?? null,
      power: {
        sensors,
        ...(signed && convention ? { sign_convention: suggested?.power?.sign_convention ?? convention } : {}),
      },
      ...(Object.keys(energy).length ? { energy } : {}),
      ...(module === 'battery'
        ? { capacity: { nominal_kwh: suggested?.capacity?.nominal_kwh ?? null, usable_kwh: answers.usableKwh, reserve_percent: answers.reservePercent } }
        : {}),
    };
    // The other devices Domus found (a second inverter, a second battery) are kept as they were proposed.
    const others = (home.suggestion?.[module]?.devices.slice(1) ?? []).map((other) => ({ ...other, id: freeId(module, taken, other.id) }));
    plant[module] = { devices: [device, ...others] };
  }
  const tariff = tariffFromAnswers(answers, home.tariff, answers.has.solar);
  return { plant, tariff, contract: { power_kw: answers.contractKw, warn: answers.warn } };
}

export function readEnergySetupDraft(): EnergySetupDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const draft = JSON.parse(raw) as EnergySetupDraft;
    return (ENERGY_SETUP_STEPS as readonly string[]).includes(draft.step) && draft.answers?.has && draft.answers.sensors ? draft : null;
  } catch {
    return null;
  }
}

export function writeEnergySetupDraft(draft: EnergySetupDraft | null) {
  try {
    if (draft) window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    else window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* Private window: the guide simply starts again. */
  }
}

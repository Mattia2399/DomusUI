import {
  fitsIrrigationRole, getIrrigationEntityMetadata, irrigationEntityChoices,
  type IrrigationConfigurationModel, type IrrigationConfigurationZone, type IrrigationEntityState,
} from '../irrigationConfigurationModel';
import { fromIrrigationCoreDocument, type IrrigationCoreDocument } from '../../../../services/irrigationCoreClient';

/*
 * The guided Irrigation setup (docs/design/sezioni/irrigazione-configurazione.html, chosen 2026-12-10:
 * minutes in each zone, the program by days and time): the answers of the five steps, what Domus proposes
 * from Home Assistant, and the configuration they become on "Avvia l'Irrigazione". Pure.
 */

export const SETUP_STEPS = ['valves', 'zone', 'program', 'rain', 'summary'] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

export type ZoneKind = 'lawn' | 'veg' | 'beds' | 'hedge';
export const ZONE_KINDS: readonly ZoneKind[] = ['lawn', 'veg', 'beds', 'hedge'];
/** The minutes each kind starts from, and the icon of the zone in the Irrigation. */
export const KIND_MINUTES: Record<ZoneKind, number> = { lawn: 15, veg: 12, beds: 10, hedge: 8 };
export const KIND_ICON_KEY: Record<ZoneKind, string> = { lawn: 'sprout', veg: 'leafy-green', beds: 'flower-2', hedge: 'trees' };

export const SETUP_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type SetupDay = (typeof SETUP_DAYS)[number];
export const SETUP_TIMES = ['05:00', '05:30', '06:00', '06:30', '20:00'] as const;
export const MINUTES_MIN = 1;

export type SetupZone = { entityId: string; name: string; kind: ZoneKind; minutes: number };

export type SetupAnswers = {
  /** Every valve Domus offers, in order; `chosen` are the ones that become zones. */
  valves: string[];
  chosen: string[];
  zones: Record<string, SetupZone>;
  days: SetupDay[];
  time: string;
  rain: boolean;
  rainSensor: string | null;
  /** Switch off the old automations that open the same valves. */
  legacyOff: boolean;
};

export type SetupGarden = {
  states: Record<string, IrrigationEntityState>;
  document: IrrigationCoreDocument;
  /** The old Home Assistant automations that still open the valves. */
  legacyAutomations: string[];
  /** Domus Core stays stopped until they are switched off (they may not all be listed). */
  legacyRequired?: boolean;
};

export function hasLegacyAutomations(garden: Pick<SetupGarden, 'legacyAutomations' | 'legacyRequired'>): boolean {
  return garden.legacyRequired ?? garden.legacyAutomations.length > 0;
}

const GARDEN_WORDS = /(irrig|valv|valve|zona|zone|sprinkl|giardin|garden|goccia|drip|prato|lawn|orto|aiuol|siepe|hedge|arros)/;
const PUMP_WORDS = /(pomp|pump|master|principale)/;
const KIND_WORDS: [ZoneKind, RegExp][] = [
  ['hedge', /(siepe|hedge|haie|cespugl)/],
  ['veg', /(orto|veg|potager|pomodor|insalat)/],
  ['beds', /(aiuol|fior|flower|massif|ros[ae]|bed)/],
  ['lawn', /(prato|lawn|erba|gazon|pelouse)/],
];

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function valveLabel(states: SetupGarden['states'], entityId: string): string {
  return getIrrigationEntityMetadata(entityId, states).friendlyName || entityId;
}

/** "Valvola Prato Nord" → "Prato Nord": the zone is named after what it waters. */
export function zoneNameOf(label: string): string {
  const name = label.replace(/^(valvola|valve|vanne|elettrovalvola|irrigazione|irrigation|zona|zone)\s+/i, '').trim();
  return (name || label).slice(0, 80);
}

export function zoneKindOf(label: string): ZoneKind {
  const text = plain(label);
  return KIND_WORDS.find(([, words]) => words.test(text))?.[0] ?? 'lawn';
}

function looksLikeGardenValve(states: SetupGarden['states'], entityId: string): boolean {
  const text = plain(`${entityId} ${valveLabel(states, entityId)}`);
  if (PUMP_WORDS.test(text)) return false;
  return entityId.startsWith('valve.') || GARDEN_WORDS.test(text);
}

function newZone(states: SetupGarden['states'], entityId: string): SetupZone {
  const label = valveLabel(states, entityId);
  const kind = zoneKindOf(label);
  return { entityId, name: zoneNameOf(label), kind, minutes: KIND_MINUTES[kind] };
}

/** The valves to offer: those of the right kind, the garden ones first. */
export function valveOptions(states: SetupGarden['states']): string[] {
  const options = Object.keys(states).filter((id) => /^(valve|switch|input_boolean)\./.test(id));
  return irrigationEntityChoices('zoneEntityId', options, states, { limit: 60 }).shown
    .filter((id) => fitsIrrigationRole('zoneEntityId', id, states));
}

function rainSensorOf(states: SetupGarden['states']): string | null {
  const options = Object.keys(states).filter((id) => id.startsWith('binary_sensor.'));
  const { suggested } = irrigationEntityChoices('rainSensorEntityId', options, states);
  return suggested && fitsIrrigationRole('rainSensorEntityId', suggested, states) ? suggested : null;
}

/** What Domus proposes before the first question: the garden valves, a zone each, three mornings a week. */
export function suggestAnswers(garden: SetupGarden): SetupAnswers {
  const { states } = garden;
  const proposal = garden.document.legacyMigrationProposal;
  const proposed = (proposal?.zones ?? []).filter((zone) => typeof zone.entityId === 'string' && zone.entityId && states[zone.entityId]);
  const valves = valveOptions(states);
  for (const zone of proposed) if (!valves.includes(zone.entityId)) valves.unshift(zone.entityId);
  const zones: Record<string, SetupZone> = Object.fromEntries(valves.map((id) => [id, newZone(states, id)]));
  for (const zone of proposed) {
    const minutes = Number(zone.baseDuration);
    zones[zone.entityId] = { ...zones[zone.entityId], name: zone.name || zones[zone.entityId].name, minutes: Number.isFinite(minutes) && minutes >= MINUTES_MIN ? Math.round(minutes) : zones[zone.entityId].minutes };
  }
  const chosen = proposed.length ? proposed.map((zone) => zone.entityId) : valves.filter((id) => looksLikeGardenValve(states, id));
  const program = proposal?.programs?.[0];
  const days = (program?.days ?? []).filter((day): day is SetupDay => (SETUP_DAYS as readonly string[]).includes(day));
  const rainSensor = rainSensorOf(states);
  return {
    valves,
    chosen,
    zones,
    days: days.length ? days : ['mon', 'wed', 'fri'],
    time: program?.startTime && /^\d\d:\d\d$/.test(program.startTime) ? program.startTime : '06:00',
    rain: rainSensor !== null,
    rainSensor,
    legacyOff: hasLegacyAutomations(garden),
  };
}

/** The zones in the order of the valves, as the guide shows them. */
export function chosenZones(answers: SetupAnswers): SetupZone[] {
  return answers.valves.filter((id) => answers.chosen.includes(id)).map((id) => answers.zones[id]).filter(Boolean);
}

export function totalMinutes(answers: SetupAnswers): number {
  return chosenZones(answers).reduce((sum, zone) => sum + zone.minutes, 0);
}

export function stepBlocked(answers: SetupAnswers, step: SetupStep): boolean {
  if (step === 'valves') return chosenZones(answers).length === 0;
  if (step === 'zone') return chosenZones(answers).some((zone) => !zone.name.trim());
  if (step === 'program') return answers.days.length === 0 || !/^\d\d:\d\d$/.test(answers.time);
  return false;
}

/** A zone id from its valve: `valve.prato_nord` → `prato_nord`, as Domus Core accepts it. */
export function zoneIdOf(entityId: string, taken: Set<string>): string {
  const base = (entityId.split('.')[1] ?? '').toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^[_-]+/, '').slice(0, 56) || 'zona';
  let id = base;
  for (let n = 2; taken.has(id); n += 1) id = `${base}_${n}`;
  taken.add(id);
  return id;
}

/** The configuration of "Avvia l'Irrigazione": a zone for each valve, one program, the rain. */
export function buildIrrigationConfig(answers: SetupAnswers, document: IrrigationCoreDocument, programName: string): IrrigationConfigurationModel {
  const base = fromIrrigationCoreDocument(document);
  const maximum = Math.max(MINUTES_MIN, Number(base.maximumManualDurationMin) || 60);
  const taken = new Set<string>();
  const zones: IrrigationConfigurationZone[] = chosenZones(answers).map((zone) => {
    const minutes = Math.min(maximum, Math.max(MINUTES_MIN, Math.round(zone.minutes)));
    return {
      id: zoneIdOf(zone.entityId, taken),
      name: zone.name.trim().slice(0, 80),
      entityId: zone.entityId,
      enabled: true,
      days: [],
      startTimes: [],
      baseDuration: minutes,
      manualDurationMin: minutes,
      iconKey: KIND_ICON_KEY[zone.kind],
    };
  });
  const rain = answers.rain && Boolean(answers.rainSensor);
  return {
    ...base,
    maxConcurrentZones: 1,
    parallelSafetyAcknowledged: false,
    rainSensorEnabled: rain,
    rainSensorEntityId: rain ? answers.rainSensor! : base.rainSensorEntityId,
    zones,
    programs: [{
      id: 'primo_programma',
      name: programName,
      enabled: true,
      days: SETUP_DAYS.filter((day) => answers.days.includes(day)),
      startTime: answers.time,
      zones: zones.map((zone) => ({ zoneId: zone.id, minutes: Number(zone.baseDuration) })),
    }],
  };
}

/** The first day of the week the program runs, from today. */
export function firstRunDay(days: readonly SetupDay[], time: string, now: Date): SetupDay | null {
  if (!days.length) return null;
  const today = (now.getDay() + 6) % 7;
  const [hours, minutes] = time.split(':').map(Number);
  const passed = now.getHours() * 60 + now.getMinutes() >= hours * 60 + minutes;
  for (let offset = passed ? 1 : 0; offset < 8; offset += 1) {
    const day = SETUP_DAYS[(today + offset) % 7];
    if (days.includes(day)) return day;
  }
  return null;
}

/** The answers survive closing the guide: "Configura" goes back to the step where you were. */
export type SetupDraft = { step: number; zone: number; answers: SetupAnswers };
const DRAFT_KEY = 'domus.irrigation.setup.v1';

export function readSetupDraft(): SetupDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const draft = JSON.parse(raw) as SetupDraft;
    return Number.isInteger(draft.step) && draft.answers && Array.isArray(draft.answers.valves) && Array.isArray(draft.answers.chosen) ? draft : null;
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

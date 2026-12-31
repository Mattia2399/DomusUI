import type { CalendarAgendaEvent, CalendarEventDraft } from '../services/calendarClient';
import { addDays, dayDate, type CalendarEntityInfo } from '../services/houseCalendars';

/* The calendars of the house of the Demo: a family of example, around today. */

const entity = (entityId: string, name: string, features: number, wasteTypes: CalendarEntityInfo['wasteTypes'] = {}): CalendarEntityInfo => ({ entityId, name, features, available: true, wasteTypes });

export type DemoLanguage = 'it' | 'en' | 'fr';
type Words = readonly [it: string, en: string, fr: string];

const CALENDARS: readonly [id: string, name: Words, features: number][] = [
  ['calendar.famiglia', ['Famiglia', 'Family', 'Famille'], 7],
  ['calendar.lavoro', ['Lavoro', 'Work', 'Travail'], 0],
  ['calendar.scuola', ['Scuola', 'School', 'École'], 7],
];

/** The colours of the prototype, for these three. */
export const DEMO_CALENDAR_COLORS: Readonly<Record<string, string>> = {
  'calendar.famiglia': '#bf5af2',
  'calendar.lavoro': '#0a84ff',
  'calendar.scuola': '#30b0c7',
};

const WASTE: readonly [type: string, name: Words, color: string, weekday: number][] = [
  ['organic', ['Umido', 'Organic', 'Biodéchets'], '#a2845e', 1],
  ['paper', ['Carta', 'Paper', 'Papier'], '#3b82f6', 3],
  ['plastic', ['Plastica', 'Plastic', 'Plastique'], '#eab308', 5],
];

const at = (language: DemoLanguage) => ({ it: 0, en: 1, fr: 2 })[language];

export function demoCalendarEntities(language: DemoLanguage): CalendarEntityInfo[] {
  const word = at(language);
  return [
    ...CALENDARS.map(([id, name, features]) => entity(id, name[word], features)),
    entity('calendar.domus_ui', 'Domus UI', 7, Object.fromEntries(WASTE.map(([type, name, color]) => [type, { name: name[word], icon: '', color }]))),
  ];
}

// Calendar, title, days from today, start, end, place; without a time it lasts whole days, up to the last number.
const EVENTS: readonly [string, Words, number, string, string, Words | null, number?][] = [
  ['famiglia', ['Dentista', 'Dentist', 'Dentiste'], 0, '17:30', '18:15', ['Studio Rossi', 'Main Street clinic', 'Cabinet Martin']],
  ['famiglia', ['Calcetto', 'Football night', 'Foot à cinq'], 0, '20:30', '21:30', ['Centro sportivo', 'Sports centre', 'Centre sportif']],
  ['lavoro', ['Riunione di team', 'Team meeting', 'Réunion d’équipe'], 0, '09:00', '10:00', ['Online', 'Online', 'En ligne']],
  ['scuola', ['Colazione a scuola', 'School breakfast', 'Petit-déjeuner à l’école'], 0, '07:45', '08:30', ['Aula 2', 'Room 2', 'Salle 2']],
  ['lavoro', ['Consegna del progetto', 'Project delivery', 'Livraison du projet'], 1, '11:00', '12:00', ['Ufficio', 'Office', 'Bureau']],
  ['scuola', ['Saggio di musica', 'Music recital', 'Audition de musique'], 1, '17:30', '19:00', ['Teatro comunale', 'Town theatre', 'Théâtre municipal']],
  ['scuola', ['Settimana corta', 'Short school week', 'Semaine courte'], 2, '', '', null, 4],
  ['famiglia', ['Spesa grande', 'Big shop', 'Grandes courses'], 2, '18:00', '19:00', ['Mercato', 'Market', 'Marché']],
  ['famiglia', ['Cena dai nonni', 'Dinner at the grandparents’', 'Dîner chez les grands-parents'], 3, '20:00', '22:30', null],
  ['famiglia', ['Gita in montagna', 'Day in the mountains', 'Sortie en montagne'], 5, '08:00', '17:00', ['Campo Felice', 'Green Valley', 'La vallée']],
  ['famiglia', ['Compleanno di Giulia', 'Giulia’s birthday', 'Anniversaire de Giulia'], 6, '', '', null, 6],
  ['famiglia', ['Idraulico', 'Plumber', 'Plombier'], 8, '09:00', '10:30', ['A casa', 'At home', 'À la maison']],
  ['lavoro', ['Riunione di team', 'Team meeting', 'Réunion d’équipe'], 7, '09:00', '10:00', ['Online', 'Online', 'En ligne']],
  ['famiglia', ['Revisione auto', 'Car check', 'Contrôle technique'], 11, '08:30', '09:30', ['Officina', 'Garage', 'Garage']],
  ['lavoro', ['Riunione di team', 'Team meeting', 'Réunion d’équipe'], -7, '09:00', '10:00', ['Online', 'Online', 'En ligne']],
  ['famiglia', ['Tagliando caldaia', 'Boiler service', 'Entretien de la chaudière'], -6, '08:30', '09:30', ['A casa', 'At home', 'À la maison']],
  ['lavoro', ['Trasferta', 'Business trip', 'Déplacement'], -5, '', '', ['Milano', 'Milan', 'Milan'], -4],
  ['famiglia', ['Cinema', 'Cinema', 'Cinéma'], -3, '21:00', '23:15', ['Multisala', 'Multiplex', 'Multiplexe']],
  ['scuola', ['Colloqui', 'Parents’ evening', 'Réunion parents-profs'], -11, '15:00', '16:30', ['Aula 5', 'Room 5', 'Salle 5']],
];

let made: { today: string; language: DemoLanguage; events: Record<string, CalendarAgendaEvent[]> } | null = null;
const listeners = new Set<() => void>();

export function subscribeDemoCalendars(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const iso = (day: string, clock: string) => new Date(`${day}T${clock}:00`).toISOString();

function build(today: string, language: DemoLanguage) {
  const word = at(language);
  const events: Record<string, CalendarAgendaEvent[]> = {};
  const push = (entityId: string, event: CalendarAgendaEvent) => {
    (events[entityId] ??= []).push(event);
  };
  EVENTS.forEach(([calendar, title, from, start, end, place, last], index) => {
    const day = addDays(today, from);
    push(`calendar.${calendar}`, {
      uid: `demo-${index}`,
      summary: title[word],
      location: place?.[word],
      start: start ? iso(day, start) : day,
      end: end ? iso(day, end) : addDays(today, (last ?? from) + 1),
      allDay: !start,
    });
  });
  for (let offset = -45; offset <= 75; offset += 1) {
    const day = addDays(today, offset);
    const weekday = dayDate(day).getDay();
    WASTE.filter((entry) => entry[3] === weekday).forEach(([type, name]) => {
      push('calendar.domus_ui', { uid: `domus-ui-waste:${type}:${day}`, summary: name[word], start: day, end: addDays(day, 1), allDay: true });
    });
    if (weekday === 2 || weekday === 5) {
      push('calendar.domus_ui', { uid: `domus-ui-irrigation:prato:${day}:06:30`, summary: ['Prato', 'Lawn', 'Pelouse'][word], start: iso(day, '06:30'), end: iso(day, '06:45'), allDay: false });
    }
  }
  return { today, language, events };
}

export function demoCalendarEvents(today: string, language: DemoLanguage) {
  if (!made || made.today !== today || made.language !== language) made = build(today, language);
  return made.events;
}

function change(entityId: string, next: (events: CalendarAgendaEvent[]) => CalendarAgendaEvent[]) {
  if (!made) return;
  made = { ...made, events: { ...made.events, [entityId]: next(made.events[entityId] ?? []) } };
  listeners.forEach((listener) => listener());
}

let added = 0;
export const demoCalendarChange = {
  create: (entityId: string, draft: CalendarEventDraft) => change(entityId, (events) => [...events, { ...draft, uid: `demo-new-${(added += 1)}` }]),
  update: (entityId: string, uid: string, draft: CalendarEventDraft) => change(entityId, (events) => events.map((event) => (event.uid === uid ? { ...draft, uid } : event))),
  remove: (entityId: string, uid: string) => change(entityId, (events) => events.filter((event) => event.uid !== uid)),
};

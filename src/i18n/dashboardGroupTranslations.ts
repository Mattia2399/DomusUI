import { useCallback } from 'react';
import { useI18n } from './I18nProvider';

/* The words of a group of cards on the Dashboard (gruppi-card.html, roadmap 44): they arrive with it. */

const it = {
  open: 'Apri il gruppo {name}',
  close: 'Chiudi il gruppo',
  allOff: 'Spegni tutto',
  lightsOne: '1 luce accesa',
  lightsMany: '{n} luci accese',
  lightsOff: 'Luci spente',
  cardsOne: '1 dispositivo',
  cardsMany: '{n} dispositivi',
  empty: 'Nessuna card',
  emptyNote: 'Aggiungi le card in Modifica.',
  pick: 'Scegli {name} per un gruppo',
  pickedOne: '1 card',
  pickedMany: '{n} card',
  group: 'Raggruppa',
  pickCancel: 'Annulla la scelta',
  pickBar: 'Card scelte per un gruppo',
  defaultName: 'Gruppo',
  activeOne: '1 acceso',
  activeMany: '{n} accesi',
  allQuiet: 'Tutto spento',
  alertUnavailable: '{name} non risponde',
  alertWindow: 'Finestra aperta',
  alertDoor: 'Porta aperta',
  alertOpen: '{name} aperto',
  alertBattery: 'Batteria scarica',
  brightness: 'Luminosità',
  brightnessAll: 'Luminosità di tutte le luci del gruppo',
  lightsOffShort: 'Spente',
  sceneRun: 'Avvia la scena {name}',
};

type Words = typeof it;

const en: Words = {
  open: 'Open the group {name}',
  close: 'Close the group',
  allOff: 'Turn all off',
  lightsOne: '1 light on',
  lightsMany: '{n} lights on',
  lightsOff: 'Lights off',
  cardsOne: '1 device',
  cardsMany: '{n} devices',
  empty: 'No cards',
  emptyNote: 'Add the cards in Edit.',
  pick: 'Choose {name} for a group',
  pickedOne: '1 card',
  pickedMany: '{n} cards',
  group: 'Group',
  pickCancel: 'Clear the choice',
  pickBar: 'Cards chosen for a group',
  defaultName: 'Group',
  activeOne: '1 on',
  activeMany: '{n} on',
  allQuiet: 'All off',
  alertUnavailable: '{name} is not responding',
  alertWindow: 'Window open',
  alertDoor: 'Door open',
  alertOpen: '{name} open',
  alertBattery: 'Low battery',
  brightness: 'Brightness',
  brightnessAll: 'Brightness of all the lights of the group',
  lightsOffShort: 'Off',
  sceneRun: 'Start the scene {name}',
};

const fr: Words = {
  open: 'Ouvrir le groupe {name}',
  close: 'Fermer le groupe',
  allOff: 'Tout éteindre',
  lightsOne: '1 lumière allumée',
  lightsMany: '{n} lumières allumées',
  lightsOff: 'Lumières éteintes',
  cardsOne: '1 appareil',
  cardsMany: '{n} appareils',
  empty: 'Aucune carte',
  emptyNote: 'Ajoutez les cartes en Modification.',
  pick: 'Choisir {name} pour un groupe',
  pickedOne: '1 carte',
  pickedMany: '{n} cartes',
  group: 'Regrouper',
  pickCancel: 'Annuler le choix',
  pickBar: 'Cartes choisies pour un groupe',
  defaultName: 'Groupe',
  activeOne: '1 allumé',
  activeMany: '{n} allumés',
  allQuiet: 'Tout est éteint',
  alertUnavailable: '{name} ne répond pas',
  alertWindow: 'Fenêtre ouverte',
  alertDoor: 'Porte ouverte',
  alertOpen: '{name} ouvert',
  alertBattery: 'Batterie faible',
  brightness: 'Luminosité',
  brightnessAll: 'Luminosité de toutes les lumières du groupe',
  lightsOffShort: 'Éteintes',
  sceneRun: 'Lancer la scène {name}',
};

const WORDS: Record<string, Words> = { it, en, fr };

export type DashboardGroupWordKey = keyof Words;

export function useDashboardGroupWords() {
  const { locale } = useI18n();
  return useCallback(
    (key: DashboardGroupWordKey, values?: Record<string, string | number>) => {
      const words = WORDS[locale.slice(0, 2)] ?? it;
      return Object.entries(values ?? {}).reduce((text, [name, value]) => text.split(`{${name}}`).join(String(value)), words[key] ?? it[key] ?? key);
    },
    [locale],
  );
}

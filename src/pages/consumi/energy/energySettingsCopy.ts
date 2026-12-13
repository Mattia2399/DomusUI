import { useCallback } from 'react';
import { useI18n } from '../../../i18n/I18nProvider';

/*
 * The settings of Energia in sheets (docs/design/sezioni/consumi-resto.html, «Impostazioni»).
 * The words ship with the settings, never with the startup catalog.
 */
const it = {
  'plant': 'Impianto',
  'plantNote': 'Tocca un dispositivo per cambiarne i sensori, i contatori e il nome.',
  'add': 'Aggiungi all’impianto',
  'total': 'Sensore totale · {name}',
  'totalNote': 'Misura tutti i dispositivi insieme',
  'toComplete': 'Da completare',
  'offline': 'Non risponde',
  'noReading': 'Nessuna lettura ora',
  'historyOnly': 'Solo storico',
  'remove': 'Togli dall’impianto',
  'removeTitle': 'Togliere {name} dall’impianto?',
  'removeText': 'Domus non leggerà più i suoi sensori e contatori. In Home Assistant resta tutto com’è.',
  'removeConfirm': 'Togli',
  'costs': 'Costi',
  'tariff': 'Tariffa',
  'tariffNone': 'Non impostata',
  'tariffRemove': 'Togli la tariffa',
  'contract': 'Contatore',
  'contractNone': 'Potenza non impostata',
  'contractRow': '{kw} kW · avviso all’80%',
  'contractRowOff': '{kw} kW · senza avviso',
  'contractDetail': 'La potenza del tuo contatore, in bolletta alla voce «potenza impegnata».',
  'contractPower': 'Potenza del contatore (kW)',
  'contractWarn': 'Avvisami prima che stacchi',
  'contractWarnNote': 'Dall’80% della potenza, in pagina, in Casa e nel Centro Attenzione',
  'contractProblem': 'La potenza va da 0,5 a 100 kW.',
  'contractRemove': 'Togli la potenza',
  'appliances': 'Elettrodomestici',
  'appliancesRow': 'Cosa conto',
  'appliancesNone': 'Nessuna presa scelta',
  'appliancesOne': '1 presa o sensore',
  'appliancesMany': '{n} prese e sensori',
  'appliancesNote': 'Le prese e i sensori di energia che compaiono in «Cosa consuma di più».',
  'appliancesDetail': 'Scegli i contatori di energia (kWh) delle prese e degli elettrodomestici.',
  'appliancesEmpty': 'Home Assistant non ha contatori di energia in kWh oltre a quelli dell’impianto.',
  'appliancesNothing': 'Nessun sensore con questo nome.',
  'search': 'Cerca',
  'clear': 'Cancella',
  'done': 'Fatto',
  'saved': 'Impostazioni salvate.',
  'saveFailed': 'Non è stato salvato: {message}',
};

type Key = keyof typeof it;

const en: Record<Key, string> = {
  'plant': 'Plant',
  'plantNote': 'Tap a device to change its sensors, meters and name.',
  'add': 'Add to the plant',
  'total': 'Total sensor · {name}',
  'totalNote': 'Measures every device together',
  'toComplete': 'To complete',
  'offline': 'Not responding',
  'noReading': 'No reading now',
  'historyOnly': 'History only',
  'remove': 'Remove from the plant',
  'removeTitle': 'Remove {name} from the plant?',
  'removeText': 'Domus will stop reading its sensors and meters. Everything stays as it is in Home Assistant.',
  'removeConfirm': 'Remove',
  'costs': 'Costs',
  'tariff': 'Tariff',
  'tariffNone': 'Not set',
  'tariffRemove': 'Remove the tariff',
  'contract': 'Meter',
  'contractNone': 'Power not set',
  'contractRow': '{kw} kW · warning at 80%',
  'contractRowOff': '{kw} kW · no warning',
  'contractDetail': 'The power of your meter, on the bill as «contracted power».',
  'contractPower': 'Meter power (kW)',
  'contractWarn': 'Warn me before it trips',
  'contractWarnNote': 'From 80% of the power, on the page, in Home and in the Attention Center',
  'contractProblem': 'The power goes from 0.5 to 100 kW.',
  'contractRemove': 'Remove the power',
  'appliances': 'Appliances',
  'appliancesRow': 'What I count',
  'appliancesNone': 'No plug chosen',
  'appliancesOne': '1 plug or sensor',
  'appliancesMany': '{n} plugs and sensors',
  'appliancesNote': 'The plugs and energy sensors shown in «What uses the most».',
  'appliancesDetail': 'Choose the energy meters (kWh) of plugs and appliances.',
  'appliancesEmpty': 'Home Assistant has no energy meters in kWh besides those of the plant.',
  'appliancesNothing': 'No sensor with this name.',
  'search': 'Search',
  'clear': 'Clear',
  'done': 'Done',
  'saved': 'Settings saved.',
  'saveFailed': 'Not saved: {message}',
};

const fr: Record<Key, string> = {
  'plant': 'Installation',
  'plantNote': 'Touchez un appareil pour changer ses capteurs, ses compteurs et son nom.',
  'add': 'Ajouter à l’installation',
  'total': 'Capteur total · {name}',
  'totalNote': 'Mesure tous les appareils ensemble',
  'toComplete': 'À compléter',
  'offline': 'Ne répond pas',
  'noReading': 'Aucune mesure maintenant',
  'historyOnly': 'Historique seulement',
  'remove': 'Retirer de l’installation',
  'removeTitle': 'Retirer {name} de l’installation ?',
  'removeText': 'Domus ne lira plus ses capteurs et compteurs. Dans Home Assistant, rien ne change.',
  'removeConfirm': 'Retirer',
  'costs': 'Coûts',
  'tariff': 'Tarif',
  'tariffNone': 'Non défini',
  'tariffRemove': 'Retirer le tarif',
  'contract': 'Compteur',
  'contractNone': 'Puissance non définie',
  'contractRow': '{kw} kW · alerte à 80 %',
  'contractRowOff': '{kw} kW · sans alerte',
  'contractDetail': 'La puissance de votre compteur, sur la facture sous «puissance souscrite».',
  'contractPower': 'Puissance du compteur (kW)',
  'contractWarn': 'M’avertir avant la coupure',
  'contractWarnNote': 'Dès 80 % de la puissance, sur la page, dans Maison et dans le Centre d’attention',
  'contractProblem': 'La puissance va de 0,5 à 100 kW.',
  'contractRemove': 'Retirer la puissance',
  'appliances': 'Appareils',
  'appliancesRow': 'Ce que je compte',
  'appliancesNone': 'Aucune prise choisie',
  'appliancesOne': '1 prise ou capteur',
  'appliancesMany': '{n} prises et capteurs',
  'appliancesNote': 'Les prises et capteurs d’énergie affichés dans «Ce qui consomme le plus».',
  'appliancesDetail': 'Choisissez les compteurs d’énergie (kWh) des prises et des appareils.',
  'appliancesEmpty': 'Home Assistant n’a pas de compteurs d’énergie en kWh en dehors de l’installation.',
  'appliancesNothing': 'Aucun capteur avec ce nom.',
  'search': 'Rechercher',
  'clear': 'Effacer',
  'done': 'OK',
  'saved': 'Réglages enregistrés.',
  'saveFailed': 'Non enregistré : {message}',
};

const CATALOG = { it, en, fr } as const;

export type EnergySettingsCopy = (key: Key, params?: Record<string, string | number>) => string;

export function translateEnergySettings(locale: string, key: Key, params?: Record<string, string | number>) {
  const text = CATALOG[locale === 'en' || locale === 'fr' ? locale : 'it'][key];
  return params ? text.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match)) : text;
}

export function useEnergySettingsCopy(): EnergySettingsCopy {
  const { locale } = useI18n();
  return useCallback((key, params) => translateEnergySettings(locale, key, params), [locale]);
}

/**
 * Copy of the list of people to notify (PersonRecipientList) and of the rows that
 * open it. Not part of the main dictionary: screens that never choose recipients
 * do not carry it.
 */

import type { AppLocale } from './I18nProvider';

const it = {
  'summary.one': '1 persona',
  'summary.many': '{count} persone',
  sheetTitle: 'Scegli i destinatari',
  search: 'Cerca persone',
  clearSearch: 'Cancella la ricerca',
  loading: 'Caricamento delle persone…',
  error: 'Non è stato possibile caricare le persone.',
  retry: 'Riprova',
  unauthorized: 'Solo un amministratore può scegliere i destinatari.',
  unsupported: 'Selezione destinatari non disponibile',
  offline: 'Connettiti a Home Assistant per aggiornare i destinatari.',
  empty: 'Nessuna persona disponibile',
  emptyHint: 'Configura le persone in Home Assistant prima di scegliere i destinatari.',
  noMatch: 'Nessuna persona corrisponde alla ricerca.',
  limit: 'Puoi scegliere al massimo {count} persone.',
  unnamed: 'Persona senza nome',
  removed: 'Persona rimossa',
  removedHint: 'Non esiste più in Home Assistant. Puoi toglierla dai destinatari.',
  remove: 'Rimuovi {name}',
  'status.ready': 'Pronto',
  'status.temporarily_unavailable': 'Temporaneamente non disponibile',
  'status.notifications_disabled': 'Notifiche disattivate',
  'status.no_devices': 'Deve configurare un dispositivo',
  'status.no_profile': 'Profilo Domus non configurato',
  'status.no_account': 'Nessun account Home Assistant collegato',
  'status.account_disabled': 'Account Home Assistant disattivato',
  'status.account_unavailable': 'Account non disponibile',
  'status.profile_unavailable': 'Profilo temporaneamente non disponibile',
  'status.ambiguous': 'Identità persona da controllare',
  'status.unknown': 'Stato non disponibile',
  'hint.temporarily_unavailable': 'I dispositivi configurati non sono raggiungibili in questo momento.',
  'hint.notifications_disabled': 'La persona ha disattivato le notifiche Domus.',
  'hint.ambiguous': 'Home Assistant contiene più identità con lo stesso identificatore.',
} as const;

export type PersonRecipientCopyKey = keyof typeof it;

const en: Record<PersonRecipientCopyKey, string> = {
  'summary.one': '1 person',
  'summary.many': '{count} people',
  sheetTitle: 'Choose recipients',
  search: 'Search people',
  clearSearch: 'Clear search',
  loading: 'Loading people…',
  error: 'People could not be loaded.',
  retry: 'Retry',
  unauthorized: 'Only an administrator can choose recipients.',
  unsupported: 'Choosing recipients is not available',
  offline: 'Connect to Home Assistant to update the recipients.',
  empty: 'No people available',
  emptyHint: 'Set up people in Home Assistant before choosing recipients.',
  noMatch: 'No one matches the search.',
  limit: 'You can choose at most {count} people.',
  unnamed: 'Unnamed person',
  removed: 'Removed person',
  removedHint: 'They no longer exist in Home Assistant. You can remove them from the recipients.',
  remove: 'Remove {name}',
  'status.ready': 'Ready',
  'status.temporarily_unavailable': 'Temporarily unavailable',
  'status.notifications_disabled': 'Notifications off',
  'status.no_devices': 'Needs to set up a device',
  'status.no_profile': 'Domus profile not set up',
  'status.no_account': 'No Home Assistant account linked',
  'status.account_disabled': 'Home Assistant account disabled',
  'status.account_unavailable': 'Account not available',
  'status.profile_unavailable': 'Profile temporarily unavailable',
  'status.ambiguous': 'Person identity needs checking',
  'status.unknown': 'Status not available',
  'hint.temporarily_unavailable': 'Their devices cannot be reached right now.',
  'hint.notifications_disabled': 'This person turned Domus notifications off.',
  'hint.ambiguous': 'Home Assistant has more than one identity with the same identifier.',
};

const fr: Record<PersonRecipientCopyKey, string> = {
  'summary.one': '1 personne',
  'summary.many': '{count} personnes',
  sheetTitle: 'Choisir les destinataires',
  search: 'Rechercher des personnes',
  clearSearch: 'Effacer la recherche',
  loading: 'Chargement des personnes…',
  error: 'Impossible de charger les personnes.',
  retry: 'Réessayer',
  unauthorized: 'Seul un administrateur peut choisir les destinataires.',
  unsupported: 'Choix des destinataires indisponible',
  offline: 'Connectez-vous à Home Assistant pour mettre à jour les destinataires.',
  empty: 'Aucune personne disponible',
  emptyHint: 'Configurez les personnes dans Home Assistant avant de choisir les destinataires.',
  noMatch: 'Aucune personne ne correspond à la recherche.',
  limit: 'Vous pouvez choisir au maximum {count} personnes.',
  unnamed: 'Personne sans nom',
  removed: 'Personne supprimée',
  removedHint: 'Elle n’existe plus dans Home Assistant. Vous pouvez la retirer des destinataires.',
  remove: 'Retirer {name}',
  'status.ready': 'Prêt',
  'status.temporarily_unavailable': 'Temporairement indisponible',
  'status.notifications_disabled': 'Notifications désactivées',
  'status.no_devices': 'Doit configurer un appareil',
  'status.no_profile': 'Profil Domus non configuré',
  'status.no_account': 'Aucun compte Home Assistant lié',
  'status.account_disabled': 'Compte Home Assistant désactivé',
  'status.account_unavailable': 'Compte indisponible',
  'status.profile_unavailable': 'Profil temporairement indisponible',
  'status.ambiguous': 'Identité de la personne à vérifier',
  'status.unknown': 'État indisponible',
  'hint.temporarily_unavailable': 'Ses appareils ne sont pas joignables pour le moment.',
  'hint.notifications_disabled': 'Cette personne a désactivé les notifications Domus.',
  'hint.ambiguous': 'Home Assistant contient plusieurs identités avec le même identifiant.',
};

const COPY: Record<AppLocale, Record<PersonRecipientCopyKey, string>> = { it, en, fr };

export function personRecipientCopy(locale: AppLocale) {
  const table = COPY[locale] ?? COPY.it;
  return (key: PersonRecipientCopyKey, parameters?: Record<string, string | number>) =>
    (table[key] ?? it[key]).replace(/\{([a-z]+)\}/g, (match, name: string) =>
      parameters && name in parameters ? String(parameters[name]) : match,
    );
}

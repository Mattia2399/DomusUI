import { useCallback } from 'react';
import { useI18n, type AppLocale } from './I18nProvider';

/** The words of Settings › People and access › Roles and permissions; they load with the page. */
const it = {
  note: 'Queste regole limitano i controlli mostrati da Domus. I permessi di Home Assistant restano indipendenti.',
  loading: 'Caricamento degli account…',
  loadError: 'Non è stato possibile leggere gli account.',
  unsupported: 'Questa funzione richiede la versione aggiornata dell’integrazione Domus in Home Assistant.',
  retry: 'Riprova',
  roleAdmin: 'Amministratore',
  roleResident: 'Residente',
  roleMember: 'Membro',
  roleRestricted: 'Accesso limitato',
  roleWallPanel: 'Pannello',
  roleLocked: 'Bloccato',
  roleAdminDescription: 'Gestisce Domus, persone, accessi e configurazione.',
  roleResidentDescription: 'Accesso completo alla casa, senza funzioni amministrative.',
  roleMemberDescription: 'Accesso standard alle funzioni della casa.',
  roleRestrictedDescription: 'Solo le aree essenziali.',
  roleWallPanelDescription: 'Account tecnico per un pannello condiviso.',
  role: 'Ruolo',
  grants: 'Permessi personali',
  grantsDescription: 'Si aggiungono al ruolo.',
  grantsAdmin: 'Un amministratore ha già questi permessi.',
  grantsResident: 'Un residente ha già questi permessi.',
  adminOnlyForHa: 'Amministratore è disponibile solo per gli amministratori di Home Assistant.',
  legacyAdmin: 'Questo account non è amministratore di Home Assistant: il ruolo Amministratore non si può applicare del tutto. Scegli Residente per dare l’accesso completo alla casa.',
  legacyBadge: 'Da rivedere',
  grantAccess: 'Controllo accessi',
  grantAccessDescription: 'Può comandare serrature, cancelli e garage.',
  grantSecurity: 'Controllo allarme',
  grantSecurityDescription: 'Può inserire e disinserire il sistema di allarme.',
  save: 'Salva',
  conflict: 'Le autorizzazioni sono state aggiornate da un’altra sessione.',
  saveError: 'Non è stato possibile salvare. Nulla è cambiato.',
  notManageable: 'Questo account non può essere modificato.',
  unknownAccount: 'Questo account non esiste più in Home Assistant.',
  roleRequiresHaAdmin: 'Solo un amministratore di Home Assistant può avere il ruolo Amministratore.',
  denied: 'Solo un amministratore di Home Assistant può gestire i ruoli Domus.',
  lockedTitle: 'Le autorizzazioni non sono leggibili',
  lockedBody:
    'I ruoli salvati non si possono usare: tutti gli account vedono solo l’essenziale. Ripristina le autorizzazioni per tornare ai ruoli predefiniti.',
  reset: 'Ripristina autorizzazioni Domus',
  resetDescription: 'Tutti gli account tornano al ruolo predefinito.',
  resetBody:
    'Le assegnazioni di ruoli e permessi di Domus vengono eliminate e ogni account torna al ruolo predefinito: amministratore per gli amministratori di Home Assistant, membro per gli altri. Gli utenti di Home Assistant e i loro permessi non cambiano.',
  resetConfirm: 'Ripristina',
  resetDone: 'Autorizzazioni ripristinate.',
  resetError: 'Il ripristino non è riuscito. Nulla è stato eliminato.',
};

type PeopleAccessCopyKey = keyof typeof it;

const en: Record<PeopleAccessCopyKey, string> = {
  note: 'These rules limit the controls Domus shows. Home Assistant permissions stay independent.',
  loading: 'Loading the accounts…',
  loadError: 'The accounts could not be read.',
  unsupported: 'This feature needs the updated Domus integration in Home Assistant.',
  retry: 'Try again',
  roleAdmin: 'Administrator',
  roleResident: 'Resident',
  roleMember: 'Member',
  roleRestricted: 'Limited access',
  roleWallPanel: 'Panel',
  roleLocked: 'Locked',
  roleAdminDescription: 'Manages Domus, people, access and configuration.',
  roleResidentDescription: 'Full access to the home, without administration.',
  roleMemberDescription: 'Standard access to the home.',
  roleRestrictedDescription: 'Only the essential areas.',
  roleWallPanelDescription: 'Technical account for a shared panel.',
  role: 'Role',
  grants: 'Personal permissions',
  grantsDescription: 'They add to the role.',
  grantsAdmin: 'An administrator already has these permissions.',
  grantsResident: 'A resident already has these permissions.',
  adminOnlyForHa: 'Administrator is available only to Home Assistant administrators.',
  legacyAdmin: 'This account is not a Home Assistant administrator, so the Administrator role cannot fully apply. Choose Resident to give full access to the home.',
  legacyBadge: 'Needs review',
  grantAccess: 'Access control',
  grantAccessDescription: 'Can operate locks, gates and garage doors.',
  grantSecurity: 'Alarm control',
  grantSecurityDescription: 'Can arm and disarm the alarm system.',
  save: 'Save',
  conflict: 'The permissions were updated from another session.',
  saveError: 'Saving failed. Nothing changed.',
  notManageable: 'This account cannot be changed.',
  unknownAccount: 'This account no longer exists in Home Assistant.',
  roleRequiresHaAdmin: 'Only a Home Assistant administrator can have the Administrator role.',
  denied: 'Only a Home Assistant administrator can manage Domus roles.',
  lockedTitle: 'The permissions cannot be read',
  lockedBody:
    'The saved roles cannot be used: every account sees only the essentials. Restore the permissions to go back to the default roles.',
  reset: 'Restore Domus permissions',
  resetDescription: 'Every account goes back to its default role.',
  resetBody:
    'The Domus role and permission assignments are removed and every account goes back to its default role: administrator for Home Assistant administrators, member for everyone else. Home Assistant users and their permissions do not change.',
  resetConfirm: 'Restore',
  resetDone: 'Permissions restored.',
  resetError: 'The restore failed. Nothing was deleted.',
};

const fr: Record<PeopleAccessCopyKey, string> = {
  note: 'Ces règles limitent les commandes affichées par Domus. Les autorisations de Home Assistant restent indépendantes.',
  loading: 'Chargement des comptes…',
  loadError: 'Impossible de lire les comptes.',
  unsupported: 'Cette fonction nécessite la version à jour de l’intégration Domus dans Home Assistant.',
  retry: 'Réessayer',
  roleAdmin: 'Administrateur',
  roleResident: 'Résident',
  roleMember: 'Membre',
  roleRestricted: 'Accès limité',
  roleWallPanel: 'Panneau',
  roleLocked: 'Verrouillé',
  roleAdminDescription: 'Gère Domus, les personnes, les accès et la configuration.',
  roleResidentDescription: 'Accès complet à la maison, sans fonctions d’administration.',
  roleMemberDescription: 'Accès standard aux fonctions de la maison.',
  roleRestrictedDescription: 'Uniquement les zones essentielles.',
  roleWallPanelDescription: 'Compte technique pour un panneau partagé.',
  role: 'Rôle',
  grants: 'Autorisations personnelles',
  grantsDescription: 'Elles s’ajoutent au rôle.',
  grantsAdmin: 'Un administrateur dispose déjà de ces autorisations.',
  grantsResident: 'Un résident dispose déjà de ces autorisations.',
  adminOnlyForHa: 'Administrateur est réservé aux administrateurs de Home Assistant.',
  legacyAdmin: 'Ce compte n’est pas administrateur de Home Assistant : le rôle Administrateur ne peut pas s’appliquer entièrement. Choisissez Résident pour donner un accès complet à la maison.',
  legacyBadge: 'À revoir',
  grantAccess: 'Contrôle des accès',
  grantAccessDescription: 'Peut commander serrures, portails et garages.',
  grantSecurity: 'Contrôle de l’alarme',
  grantSecurityDescription: 'Peut armer et désarmer le système d’alarme.',
  save: 'Enregistrer',
  conflict: 'Les autorisations ont été modifiées depuis une autre session.',
  saveError: 'L’enregistrement a échoué. Rien n’a changé.',
  notManageable: 'Ce compte ne peut pas être modifié.',
  unknownAccount: 'Ce compte n’existe plus dans Home Assistant.',
  roleRequiresHaAdmin: 'Seul un administrateur de Home Assistant peut avoir le rôle Administrateur.',
  denied: 'Seul un administrateur de Home Assistant peut gérer les rôles Domus.',
  lockedTitle: 'Les autorisations sont illisibles',
  lockedBody:
    'Les rôles enregistrés ne peuvent pas être utilisés : chaque compte ne voit que l’essentiel. Rétablissez les autorisations pour revenir aux rôles par défaut.',
  reset: 'Rétablir les autorisations Domus',
  resetDescription: 'Chaque compte revient à son rôle par défaut.',
  resetBody:
    'Les attributions de rôles et d’autorisations Domus sont supprimées et chaque compte revient à son rôle par défaut : administrateur pour les administrateurs de Home Assistant, membre pour les autres. Les utilisateurs de Home Assistant et leurs autorisations ne changent pas.',
  resetConfirm: 'Rétablir',
  resetDone: 'Autorisations rétablies.',
  resetError: 'Le rétablissement a échoué. Rien n’a été supprimé.',
};

const COPY: Record<AppLocale, Record<PeopleAccessCopyKey, string>> = { it, en, fr };

export type { PeopleAccessCopyKey };

export function usePeopleAccessCopy() {
  const { locale } = useI18n();
  return useCallback(
    (key: PeopleAccessCopyKey, values?: Record<string, string>) => {
      const text = COPY[locale]?.[key] ?? it[key];
      return values ? text.replace(/\{(\w+)\}/g, (match, name: string) => values[name] ?? match) : text;
    },
    [locale],
  );
}

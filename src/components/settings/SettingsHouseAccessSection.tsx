import type { AccessAdminCallApi } from '../../services/accessAdminClient';
import { SettingsPeoplePage } from './SettingsPeoplePage';
import type {
  HouseAccessView,
  PersonAccountLinking,
  ProfileHouseMember,
} from './settingsHouseAccessModel';

export type SettingsHouseAccessSectionProps = {
  view: HouseAccessView;
  houseMembers: readonly ProfileHouseMember[];
  /** Present only for administrators on a bridge that supports it. */
  personLinking?: PersonAccountLinking;
  /** The Home Assistant connection, for Roles and permissions (access.manage only). */
  onCallApi?: AccessAdminCallApi;
};

/**
 * Persone e accessi in the style of impostazioni.html: one page for the people, the accounts and the
 * roles; the old addresses of Members, Roles and Guests open it too. The old address of Sharing shows
 * nothing here: SettingsDashboard sends it to Dati e backup, where the sharing is now.
 */
export function SettingsHouseAccessSection({
  view,
  houseMembers,
  personLinking,
  onCallApi,
}: SettingsHouseAccessSectionProps) {
  if (view === 'share') return null;
  return <SettingsPeoplePage houseMembers={houseMembers} personLinking={personLinking} onCallApi={onCallApi} />;
}

export default SettingsHouseAccessSection;

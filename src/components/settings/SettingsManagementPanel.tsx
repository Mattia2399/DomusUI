import React from 'react';
import type { HaConnectionStatus } from '../../hooks/useHaLiveConnection';
import type { DashboardResetProgressReporter } from '../../services/dashboardReset';
import DeferredGlassLoader from '../ui/DeferredGlassLoader';
import type { AccessAdminCallApi } from '../../services/accessAdminClient';
import type { SettingsManagementSectionId } from './settingsManagementRegistry';
import type {
  HouseAccessView,
  PersonAccountLinking,
  ProfileHouseMember,
} from './settingsHouseAccessModel';

// Each page loads only when it is opened.
const SettingsConnectionPage = React.lazy(() => import('./SettingsConnectionPage'));
const SettingsDataBackupSection = React.lazy(
  () => import('./SettingsDataBackupSection'),
);
const SettingsHouseAccessSection = React.lazy(
  () => import('./SettingsHouseAccessSection'),
);

export type SettingsManagementPanelProps = {
  initialSection?: SettingsManagementSectionId;
  userAvatarAlt?: string;
  userRoleLabel?: string;
  houseMembers?: ProfileHouseMember[];
  personLinking?: PersonAccountLinking;
  haUrl: string;
  onUrlChange: (value: string) => void;
  haToken: string;
  onTokenChange: (value: string) => void;
  haRememberToken: boolean;
  onRememberTokenChange: (value: boolean) => void;
  haStatus: HaConnectionStatus;
  haError: string | null;
  haManagedByParent?: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
  onStartOAuth: () => Promise<void>;
  isOAuthBusy: boolean;
  onDownloadBackup: () => void;
  onRestoreBackup: (file: File) => Promise<void>;
  onResetAll: (reportProgress?: DashboardResetProgressReporter) => Promise<void>;
  onRestoreStarterTemplate?: () => Promise<void>;
  /** Route-driven house access subpage. */
  houseAccessView?: HouseAccessView;
  /** The Home Assistant connection, for Roles and permissions (access.manage only). */
  onCallApi?: AccessAdminCallApi;
};

/**
 * The pages of Impostazioni that MainBoard gives to SettingsDashboard (managedSectionContent), because
 * MainBoard holds what they change: Persone e accessi, Connessione, Dati e backup.
 */
export function SettingsManagementPanel({
  initialSection = 'members',
  userAvatarAlt,
  userRoleLabel,
  houseMembers = [],
  personLinking,
  haUrl,
  onUrlChange,
  haToken,
  onTokenChange,
  haRememberToken,
  onRememberTokenChange,
  haStatus,
  haError,
  haManagedByParent,
  onConnect,
  onDisconnect,
  onStartOAuth,
  isOAuthBusy,
  onDownloadBackup,
  onRestoreBackup,
  onResetAll,
  onRestoreStarterTemplate,
  houseAccessView = 'overview',
  onCallApi,
}: SettingsManagementPanelProps) {
  const activeSection = initialSection;
  return (
    <div className="w-full text-[color:var(--ui-text-primary)]">
      <React.Suspense fallback={<DeferredGlassLoader />}>
        {activeSection === 'members' ? (
          <SettingsHouseAccessSection
            view={houseAccessView}
            houseMembers={houseMembers}
            personLinking={personLinking}
            onCallApi={onCallApi}
          />
        ) : null}

        {activeSection === 'ha' ? (
          <SettingsConnectionPage
            onCallApi={onCallApi}
            haUrl={haUrl}
            onUrlChange={onUrlChange}
            haToken={haToken}
            onTokenChange={onTokenChange}
            haRememberToken={haRememberToken}
            onRememberTokenChange={onRememberTokenChange}
            haStatus={haStatus}
            haError={haError}
            haManagedByParent={haManagedByParent}
            onConnect={onConnect}
            onDisconnect={onDisconnect}
            onStartOAuth={onStartOAuth}
            isOAuthBusy={isOAuthBusy}
          />
        ) : null}

        {activeSection === 'config' ? (
          <SettingsDataBackupSection
            onDownloadBackup={onDownloadBackup}
            onRestoreBackup={onRestoreBackup}
            onResetAll={onResetAll}
            onRestoreStarterTemplate={onRestoreStarterTemplate}
            currentUserName={userAvatarAlt?.trim() || undefined}
            currentUserRole={userRoleLabel?.trim() || undefined}
          />
        ) : null}
      </React.Suspense>
    </div>
  );
}

export default SettingsManagementPanel;

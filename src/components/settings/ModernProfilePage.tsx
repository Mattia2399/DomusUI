import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Bell,
  CheckCircle2,
  Clock3,
  Fingerprint,
  KeyRound,
  Mail,
  MapPin,
  TriangleAlert,
  UserRound,
  XCircle,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import type { HaConnectionStatus } from '../../hooks/useHaLiveConnection';
import type { DashboardRuntimeMode } from '../../security/dashboardAccess';
import type { HaFrontendPreferencesCallApi } from '../../services/haFrontendPreferences';
import { useDeviceAuth } from '../../hooks/useDeviceAuth';
import { usePersonalDevices } from '../../hooks/usePersonalDevices';
import { appendSecurityAuditEvent } from '../../services/securityAuth';
import { PROFILE_ROUTE } from '../../navigation/settingsRoutes';
import { SubPage } from '../ui/SubPage';
import { GlassList } from '../ui/GlassList';
import { GlassListRow } from '../ui/GlassListRow';
import { GlassSkeleton } from '../ui/GlassSkeleton';
import { GlassSheet } from '../ui/GlassSheet';
import GlassSwitch from '../ui/GlassSwitch';
import { GlassConfirmDialog } from '../ui/GlassConfirmDialog';
import './profilePage.css';
import ProfileStartupPanelPreference from './ProfileStartupPanelPreference';
import { SignOutListAction } from './SignOutListAction';
import type { PersonalDevicesAvailability } from './profileDevices/PersonalDevicesView';
import type {
  ProfileMovementMapPoint,
  ProfileMovementTimelineEntry,
  ProfileSectionId,
} from './profileModels';
import type { ProfileHouseMember } from './settingsHouseAccessModel';

// Only users who open My devices download its screens and dialogs.
const PersonalDevicesView = lazy(() => import('./profileDevices/PersonalDevicesView'));

// Appearance and language are device settings: Settings › This device.
// The Profile is the top of Settings: its pages live below `/settings/profile`.
type ProfileView = 'overview' | 'personal' | 'activity' | 'devices' | 'security';

type ModernProfilePageProps = {
  isOpen: boolean;
  onClose: () => void;
  initialSection?: ProfileSectionId;
  currentUserId?: string;
  haUserId?: string;
  userAvatarUrl?: string;
  userAvatarAlt?: string;
  userEmail?: string;
  userRoleLabel?: string;
  houseMembers?: ProfileHouseMember[];
  /** Presence trackers declared by the current user's Person; activity only. */
  presenceTrackerCount?: number;
  /** The integration offers Domus personal devices (`profile_devices_v1`). */
  profileDevicesSupported?: boolean;
  movementTimeline?: ProfileMovementTimelineEntry[];
  movementPoints?: ProfileMovementMapPoint[];
  movementUpdatedLabel?: string;
  haStatus: HaConnectionStatus;
  navigationRoute?: string;
  onNavigate?: (path: string) => void;
  runtimeMode?: DashboardRuntimeMode;
  onCallApi?: HaFrontendPreferencesCallApi;
  onNotify?: (type: 'info' | 'warning' | 'alert', message: string) => unknown;
  onSignOut?: () => void;
};

function resolveInitialView(section: ProfileSectionId | undefined): ProfileView {
  if (section === 'movements') {
    return 'activity';
  }
  if (section === 'security') {
    return 'security';
  }
  return 'overview';
}

function resolveProfileViewFromRoute(route: string | undefined): ProfileView | null {
  if (!route) {
    return null;
  }
  const path = route.split(/[?#]/, 1)[0].replace(/\/+$/, '');
  if (path === `${PROFILE_ROUTE}/personal`) return 'personal';
  if (path === `${PROFILE_ROUTE}/activity`) return 'activity';
  if (path === `${PROFILE_ROUTE}/devices`) return 'devices';
  if (path === `${PROFILE_ROUTE}/security`) return 'security';
  return path === PROFILE_ROUTE ? 'overview' : null;
}

const profilePathByView: Record<ProfileView, string> = {
  overview: PROFILE_ROUTE,
  personal: `${PROFILE_ROUTE}/personal`,
  activity: `${PROFILE_ROUTE}/activity`,
  devices: `${PROFILE_ROUTE}/devices`,
  security: `${PROFILE_ROUTE}/security`,
};

export function ModernProfilePage({
  isOpen,
  onClose,
  initialSection,
  currentUserId,
  haUserId,
  userAvatarUrl,
  userAvatarAlt,
  userEmail,
  userRoleLabel,
  houseMembers = [],
  presenceTrackerCount = 0,
  profileDevicesSupported = false,
  movementTimeline = [],
  movementPoints = [],
  movementUpdatedLabel,
  haStatus,
  navigationRoute,
  onNavigate,
  runtimeMode = 'demo',
  onCallApi,
  onNotify,
  onSignOut,
}: ModernProfilePageProps) {
  const { t } = useI18n();
  const [view, setView] = useState<ProfileView>(
    () => resolveProfileViewFromRoute(navigationRoute) ?? resolveInitialView(initialSection),
  );
  const [securityBusy, setSecurityBusy] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [securityAvailable, setSecurityAvailable] = useState(false);
  const [securityFeedback, setSecurityFeedback] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  const currentMember = useMemo(
    () =>
      houseMembers.find((member) => member.isCurrent) ??
      houseMembers.find((member) => member.userId && member.userId === currentUserId) ??
      houseMembers[0],
    [currentUserId, houseMembers],
  );
  const displayName = userAvatarAlt?.trim() || currentMember?.name?.trim() || t('profile.fallback.name');
  // Only a real address is shown; no placeholder text stands in for a missing email.
  const accountEmail = userEmail?.trim() || '';
  const displayEmail = accountEmail || t('profile.fallback.account');
  const displayRole = userRoleLabel?.trim() || currentMember?.roleLabel?.trim() || t('profile.fallback.role');
  const isConnected = haStatus === 'connected';
  // The person and its tracker report the same move: show it once, keeping the first (the person).
  const historyEntries = movementTimeline
    .filter((entry, index, all) =>
      all.findIndex((other) => other.title === entry.title && other.timestampLabel === entry.timestampLabel) === index)
    .slice(0, 12);
  const deviceAuth = useDeviceAuth({
    id: currentUserId || displayEmail,
    name: displayEmail,
    displayName,
  });
  const devicesReachable: PersonalDevicesAvailability = !profileDevicesSupported || runtimeMode !== 'real'
    ? 'unsupported'
    : isConnected && onCallApi
      ? 'ready'
      : 'offline';
  // Read when the profile opens; the overview count and the devices page share it.
  const personalDevices = usePersonalDevices({
    callApi: onCallApi,
    enabled: isOpen && devicesReachable === 'ready',
  });
  const personalDeviceCount = personalDevices.state.snapshot?.profile.personalDevices.length;
  // An older integration answers without the profile commands.
  const devicesAvailability: PersonalDevicesAvailability =
    personalDevices.state.loadError === 'unsupported' && personalDeviceCount === undefined
      ? 'unsupported'
      : devicesReachable;

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setView(resolveProfileViewFromRoute(navigationRoute) ?? resolveInitialView(initialSection));
    setSecurityFeedback(null);
  }, [initialSection, isOpen, navigationRoute]);

  useEffect(() => {
    let active = true;
    void deviceAuth.isBiometricAvailable().then((available) => {
      if (active) {
        setSecurityAvailable(available);
      }
    });
    return () => {
      active = false;
    };
  }, [deviceAuth]);

  if (!isOpen) {
    return null;
  }

  const closeSheet = () => {
    setView('overview');
    onNavigate?.(PROFILE_ROUTE);
  };

  /** The phones are opened from Avvisi e notifiche, and closing them goes back there. */
  const closePhones = () => {
    setView('overview');
    onNavigate?.('/settings/attention');
  };

  const openView = (nextView: Exclude<ProfileView, 'overview'>) => {
    setView(nextView);
    onNavigate?.(profilePathByView[nextView]);
  };

  const handleVerifyOrEnroll = async () => {
    if (!securityAvailable || securityBusy) {
      return;
    }
    setSecurityBusy(true);
    setSecurityFeedback(null);
    const wasEnrolled = deviceAuth.isEnrolled;
    try {
      const verified = await deviceAuth.verifyOrEnroll(t('profile.deviceConfirmation.title'));
      if (!verified) {
        appendSecurityAuditEvent({
          tone: 'warning',
          message: t('profile.deviceConfirmation.failed'),
          context: t('profile.title'),
        });
        setSecurityFeedback({
          tone: 'error',
          text: t('profile.deviceConfirmation.failed'),
        });
        return;
      }
      appendSecurityAuditEvent({
        tone: 'success',
        message: wasEnrolled ? t('profile.deviceConfirmation.verified') : t('profile.deviceConfirmation.enrolled'),
        context: t('profile.title'),
      });
      setSecurityFeedback({
        tone: 'success',
        text: wasEnrolled
          ? t('profile.deviceConfirmation.verified')
          : t('profile.deviceConfirmation.enrolled'),
      });
    } finally {
      setSecurityBusy(false);
    }
  };

  const handleRemoveCredential = () => {
    if (!deviceAuth.isEnrolled) {
      return;
    }
    setRemoveOpen(false);
    deviceAuth.clearCredential();
    appendSecurityAuditEvent({
      tone: 'warning',
      message: t('profile.deviceConfirmation.removed'),
      context: t('profile.title'),
    });
    setSecurityFeedback({
      tone: 'success',
      text: t('profile.deviceConfirmation.removed'),
    });
  };

  // A page of the list of Settings (impostazioni.html): over the list on a phone, in its column on a
  // wide screen. Its pages open as sheets over it, each at its own address.
  return (
    <SubPage
      title={t('profile.title')}
      detail={t('profile.overview.detail')}
      backLabel={t('profile.back')}
      onClose={onClose}
      className="modern-profile-page"
    >
      <div className="page-stack">
        <section className="page-glass flex flex-col items-center rounded-3xl p-5 text-center" aria-label={displayName}>
          <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-[color:var(--ui-accent)] text-2xl font-bold text-[color:var(--ui-accent-contrast)]">
            {userAvatarUrl && !avatarFailed
              ? <img src={userAvatarUrl} alt="" className="h-full w-full object-cover" onError={() => setAvatarFailed(true)} />
              : displayName.slice(0, 1).toUpperCase()}
          </span>
          <strong className="mt-2 text-xl">{displayName}</strong>
          <span className="text-sm text-[color:var(--ui-text-secondary)]">
            {[displayRole, accountEmail].filter(Boolean).join(' · ')}
          </span>
        </section>

        <GlassList caption={t('profile.account.group')} ariaLabel={t('profile.account.group')}>
          <GlassListRow
            title={t('profile.personal.title')}
            note={t('profile.personal.subtitle')}
            icon={<UserRound size={17} />}
            iconShape="square"
            tone="tool"
            opens
            onPress={() => openView('personal')}
          />
          <GlassListRow
            title={t('profile.overview.security')}
            note={t('profile.overview.securityDetail')}
            icon={<KeyRound size={17} />}
            iconShape="square"
            tone="security"
            opens
            onPress={() => openView('security')}
          />
        </GlassList>

        <GlassList caption={t('profile.group.preferences')} ariaLabel={t('profile.group.preferences')}>
          <GlassListRow
            title={t('settings.overview.alerts')}
            note={t('profile.overview.notificationsDetail')}
            icon={<Bell size={17} />}
            iconShape="square"
            tone="danger"
            opens
            onPress={() => onNavigate?.('/settings/attention')}
          />
          {runtimeMode === 'real' ? (
            <ProfileStartupPanelPreference
              runtimeMode={runtimeMode}
              haStatus={haStatus}
              haUserId={haUserId}
              onCallApi={onCallApi}
              onNotify={onNotify}
            />
          ) : null}
        </GlassList>

        <GlassList ariaLabel={t('profile.activity.title')}>
          <GlassListRow
            title={t('profile.activity.title')}
            note={t('profile.overview.activityDetail')}
            icon={<MapPin size={17} />}
            iconShape="square"
            tone="waste"
            opens
            onPress={() => openView('activity')}
          />
        </GlassList>

        {onSignOut ? <SignOutListAction onSignOut={onSignOut} /> : null}
      </div>

      {/* The pages of the Profile are sheets over it, as in impostazioni.html; each keeps its address. */}
      <GlassSheet
        isOpen={view === 'personal'}
        onClose={closeSheet}
        title={t('profile.view.personal')}
        detail={t('profile.title')}
      >
        <GlassList ariaLabel={t('profile.account.group')} footer={t('profile.account.managedNote')}>
          <GlassListRow
            title={t('profile.account.displayName')}
            note={t('profile.account.displayNameSource')}
            icon={<UserRound size={17} />}
            iconShape="square"
            tone="tool"
            value={displayName}
          />
          {accountEmail ? (
            <GlassListRow
              title={t('profile.account.email')}
              icon={<Mail size={17} />}
              iconShape="square"
              tone="accent"
              value={accountEmail}
            />
          ) : null}
          <GlassListRow
            title={t('profile.account.role')}
            note={t('profile.account.roleSubtitle')}
            icon={<BadgeCheck size={17} />}
            iconShape="square"
            tone="security"
            value={displayRole}
          />
        </GlassList>
      </GlassSheet>

      <GlassSheet
        isOpen={view === 'activity'}
        onClose={closeSheet}
        title={t('profile.activity.title')}
        detail={t('profile.title')}
      >
        <div className="page-stack">
          <div data-testid="profile-activity-summary">
            <GlassList caption={t('profile.activity.lastPosition')} ariaLabel={t('profile.activity.lastPosition')}>
              <GlassListRow
                title={movementPoints[0]?.zoneLabel || movementPoints[0]?.label || t('profile.status.unavailable')}
                note={[
                  movementUpdatedLabel || t('profile.activity.noRecentData'),
                  presenceTrackerCount === 0
                    ? t('profile.activity.sourcesNone')
                    : presenceTrackerCount === 1
                      ? t('profile.activity.sourcesOne')
                      : t('profile.activity.sourcesMany', { count: presenceTrackerCount }),
                ].join(' · ')}
                icon={<MapPin size={17} />}
                iconShape="square"
                tone="waste"
              />
            </GlassList>
          </div>
          <GlassList caption={t('profile.activity.history')} ariaLabel={t('profile.activity.history')}>
            {historyEntries.length > 0 ? (
              historyEntries.map((entry) => (
                <GlassListRow
                  key={entry.id}
                  title={entry.title}
                  note={entry.subtitle || undefined}
                  icon={entry.isCurrent ? <MapPin size={17} /> : <Clock3 size={17} />}
                  iconShape="square"
                  tone={entry.isCurrent ? 'waste' : 'tool'}
                  value={entry.timestampLabel}
                />
              ))
            ) : (
              <GlassListRow
                title={t('profile.activity.emptyTitle')}
                note={t('profile.activity.emptySubtitle')}
                muted
              />
            )}
          </GlassList>
        </div>
      </GlassSheet>

      <GlassSheet
        isOpen={view === 'devices'}
        onClose={closePhones}
        title={t('settings.avvisi.phones')}
        detail={t('profile.devices.sheetDetail')}
      >
        <Suspense fallback={<GlassSkeleton shape="rows" label={t('profile.devices.loading')} />}>
          <PersonalDevicesView
            controller={personalDevices}
            availability={devicesAvailability}
            callApi={onCallApi}
          />
        </Suspense>
      </GlassSheet>

      <GlassSheet
        isOpen={view === 'security'}
        onClose={closeSheet}
        title={t('profile.overview.security')}
        detail={t('profile.title')}
      >
        <GlassList
          ariaLabel={t('profile.overview.security')}
          footer={t('profile.deviceConfirmation.finalNote')}
        >
          <GlassListRow
            title={t('profile.deviceConfirmation.faceTitle')}
            note={t('profile.deviceConfirmation.faceNote')}
            icon={<Fingerprint size={17} />}
            iconShape="square"
            tone="accent"
            trailing={
              <GlassSwitch
                checked={deviceAuth.isEnrolled}
                onChange={(value) => (value ? void handleVerifyOrEnroll() : setRemoveOpen(true))}
                label={t('profile.deviceConfirmation.faceTitle')}
                disabled={deviceAuth.isEnrolled ? securityBusy : !securityAvailable || securityBusy}
                busy={securityBusy}
              />
            }
          />
          {deviceAuth.isEnrolled ? (
            <GlassListRow
              title={securityBusy ? t('profile.deviceConfirmation.verifying') : t('profile.deviceConfirmation.verify')}
              command
              disabled={!securityAvailable || securityBusy}
              onPress={() => void handleVerifyOrEnroll()}
            />
          ) : null}
        </GlassList>

        {!securityAvailable ? (
          <p className="profile-sheet-note is-warning" role="status">
            <TriangleAlert size={15} aria-hidden="true" />
            {t('profile.deviceConfirmation.unavailable')}
          </p>
        ) : null}

        {securityFeedback ? (
          <p className={`profile-sheet-note ${securityFeedback.tone === 'success' ? 'is-success' : 'is-danger'}`} role="status">
            {securityFeedback.tone === 'success' ? (
              <CheckCircle2 size={15} aria-hidden="true" />
            ) : (
              <XCircle size={15} aria-hidden="true" />
            )}
            {securityFeedback.text}
          </p>
        ) : null}
      </GlassSheet>

      <GlassConfirmDialog
        isOpen={removeOpen}
        onClose={() => setRemoveOpen(false)}
        onConfirm={handleRemoveCredential}
        title={t('profile.deviceConfirmation.removeTitle')}
        description={t('profile.deviceConfirmation.removePrompt')}
        confirmLabel={t('profile.deviceConfirmation.remove')}
        cancelLabel={t('profile.deviceConfirmation.cancel')}
        icon={<Fingerprint size={22} />}
        iconTone="danger"
        confirmTone="danger"
      />
    </SubPage>
  );
}

export default ModernProfilePage;

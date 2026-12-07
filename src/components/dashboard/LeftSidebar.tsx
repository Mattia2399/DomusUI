import React from 'react';
import { useAccessControl } from '../../security/AccessControlProvider';
import {
  Bell,
  ExternalLink,
  PencilLine,
  Settings,
} from 'lucide-react';
import type { SidebarQuickPath } from '../../hooks/useProfileSettings';
import type { HaConnectionStatus } from '../../hooks/useHaLiveConnection';
import { useNotifications } from '../../context/NotificationProvider';
import { useI18n } from '../../i18n/I18nProvider';
import { DashboardProfileAvatar } from './DashboardProfileAvatar';
import { LazyDashboardNotificationsPanel } from './LazyDashboardNotificationsPanel';
import {
  getDashboardNavigationIcon,
  normalizeDashboardNavigationPath,
  resolveDashboardNavigationEntries,
} from './dashboardNavigation';
import { isPathActiveForLocation } from '../../utils/navigationPathMatch';
import { navigationBarRoutes, useNavigationBar } from '../../navigation/navigationBarPreferences';
import { activeNavigationIndex } from '../../navigation/activeNavigation';
import { GlassLoader } from '../ui/GlassLoader';

type LeftSidebarProps = {
  isEditMode: boolean;
  userAvatarUrl?: string;
  userAvatarAlt?: string;
  haStatus: HaConnectionStatus;
  quickPaths: SidebarQuickPath[];
  activeRoute?: string;
  isSettingsActive?: boolean;
  canToggleEditMode: boolean;
  /** The pencil is opening the Dashboard for editing, or Fine is saving. */
  isEditBusy?: boolean;
  onPathClick: (entry: SidebarQuickPath) => void;
  onToggleEditMode: () => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  showHomeAssistantReturn?: boolean;
  canReturnToHomeAssistant?: boolean;
  onReturnToHomeAssistant?: () => void;
  onPrefetchRoute?: (path: string) => void;
  onPrefetchEditMode?: () => void;
};

const COMPACT_SIDEBAR_MAX_WIDTH_PX = 1535;
const COMPACT_SIDEBAR_MAX_HEIGHT_PX = 760;
// The active destination: the neutral drop of glass, as in the bar of the phone, and the icon in the
// colour of the text (REGOLE-app.md §3, docs/design/vetro/vetro-comandi.html, 07/12/2026).
const ACTIVE_ENTRY_CLASS = 'relative isolate text-[color:var(--ui-text-primary)]';

function ActiveDrop() {
  return <span aria-hidden="true" data-testid="sidebar-drop" className="liquid-glass-drop pointer-events-none absolute inset-0 -z-10" />;
}

export function LeftSidebar({
  isEditMode,
  userAvatarUrl,
  userAvatarAlt,
  haStatus,
  quickPaths,
  activeRoute,
  isSettingsActive = false,
  canToggleEditMode,
  isEditBusy = false,
  onPathClick,
  onToggleEditMode,
  onOpenProfile,
  onOpenSettings,
  showHomeAssistantReturn = false,
  canReturnToHomeAssistant = true,
  onReturnToHomeAssistant,
  onPrefetchRoute,
  onPrefetchEditMode,
}: LeftSidebarProps) {
  const { t } = useI18n();
  const [isNotificationsOpen, setIsNotificationsOpen] = React.useState(false);
  const [isCompactSidebar, setIsCompactSidebar] = React.useState(false);
  const { unreadCount } = useNotifications();

  React.useEffect(() => {
    const updateSidebarDensity = () => {
      setIsCompactSidebar(
        window.innerWidth <= COMPACT_SIDEBAR_MAX_WIDTH_PX ||
          window.innerHeight <= COMPACT_SIDEBAR_MAX_HEIGHT_PX,
      );
    };

    updateSidebarDensity();
    window.addEventListener('resize', updateSidebarDensity);
    return () => window.removeEventListener('resize', updateSidebarDensity);
  }, []);

  const badgeValue = unreadCount > 99 ? '99+' : `${unreadCount}`;
  const { can } = useAccessControl();
  // Dashboard, then the entries chosen on this device (up to 7); the photo stays at the top.
  const deviceEntries = useNavigationBar();
  const navigationQuickPaths = resolveDashboardNavigationEntries(quickPaths, navigationBarRoutes(deviceEntries, 'side'), t, can);
  // Edit belongs to the Dashboard and to who may edit it: elsewhere, and to the others, there is no pencil
  // at all, not even a dimmed one (it stays while editing, to leave). dashboard-modifica.html, 02/12.
  const isDashboardRoute =
    !activeRoute ||
    normalizeDashboardNavigationPath(activeRoute.split(/[?#]/, 1)[0]) === '/' ||
    isPathActiveForLocation('/home', activeRoute);
  const showEditToggle = (isDashboardRoute && canToggleEditMode) || isEditMode;
  // The entry of the page in view: the most precise one, or Casa for a function opened from Casa (REGOLE-app.md §3).
  const activeIndex = activeNavigationIndex(navigationQuickPaths.map((entry) => entry.path), activeRoute, { casaForFunctions: true });
  const isPathEntryActive = (entry: SidebarQuickPath) => navigationQuickPaths.indexOf(entry) === activeIndex;
  // A function in Impostazioni (Clima, Rifiuti) lights Casa, not the gear as well.
  const settingsActive = isSettingsActive && activeIndex < 0;
  const sidebarWidthClass = isCompactSidebar ? 'w-14 sm:w-[3.75rem] lg:w-[4.25rem]' : 'w-14 sm:w-16 lg:w-20';
  const sidebarPaddingClass = isCompactSidebar ? 'py-4 sm:py-5' : 'py-5 sm:py-7';
  const profileMarginClass = isCompactSidebar ? 'mb-5 sm:mb-6' : 'mb-8 sm:mb-10';
  const navGapClass = isCompactSidebar ? 'gap-2 sm:gap-3' : 'gap-4 sm:gap-6';
  const navButtonSizeClass = isCompactSidebar
    ? 'w-10 h-10 sm:w-11 sm:h-11 rounded-xl'
    : 'w-11 h-11 sm:w-12 sm:h-12 rounded-2xl';
  const iconSize = isCompactSidebar ? 19 : 21;
  const utilityIconSize = isCompactSidebar ? 18 : 20;

  return (
    <>
      <LazyDashboardNotificationsPanel
        isOpen={isNotificationsOpen}
        onClose={() => setIsNotificationsOpen(false)}
      />

      {/* The glass of the bars, the same as the bar of the phone (DESIGN.md §4). */}
      <aside className={`liquid-glass-navigation relative z-50 rounded-[2rem] ${sidebarWidthClass} h-full min-h-0`}>
      <div className={`relative z-10 h-full min-h-0 flex flex-col items-center ${sidebarPaddingClass}`}>
        <button
          type="button"
          onPointerEnter={() => onPrefetchRoute?.('/profile')}
          onPointerDown={() => onPrefetchRoute?.('/profile')}
          onFocus={() => onPrefetchRoute?.('/profile')}
          onClick={onOpenProfile}
          className={`relative h-9 w-9 overflow-visible rounded-full sm:h-10 sm:w-10 ${profileMarginClass} focus:outline-none focus:ring-2 focus:ring-[color:var(--ui-focus-ring)]`}
          aria-label={t('navigation.profile.open')}
          title={`Home Assistant: ${haStatus}`}
        >
          <DashboardProfileAvatar
            userAvatarUrl={userAvatarUrl}
            userName={userAvatarAlt}
            haStatus={haStatus}
          />
        </button>

        <nav className={`flex min-h-0 flex-1 flex-col ${navGapClass} overflow-y-auto overscroll-contain hide-scrollbar`}>
          {navigationQuickPaths.map((entry) => {
            const Icon = getDashboardNavigationIcon(entry.icon);
            const active = isPathEntryActive(entry);
            return (
              <button
                key={entry.id}
                type="button"
                onPointerEnter={() => onPrefetchRoute?.(entry.path)}
                onPointerDown={() => onPrefetchRoute?.(entry.path)}
                onFocus={() => onPrefetchRoute?.(entry.path)}
                onClick={() => onPathClick(entry)}
                title={`${entry.label} (${entry.path})`}
                aria-current={active ? 'page' : undefined}
                className={`group ${navButtonSizeClass} flex items-center justify-center transition-colors ${
                  active
                    ? ACTIVE_ENTRY_CLASS
                    : 'text-[color:var(--ui-text-secondary)] hover:text-[color:var(--ui-text-primary)] hover:bg-[color:var(--ui-fill-tertiary)]'
                }`}
                aria-label={t('navigation.open', { label: entry.label })}
              >
                {active ? <ActiveDrop /> : null}
                <Icon
                  size={iconSize}
                  strokeWidth={active ? 1.85 : 2}
                  fill={active ? 'currentColor' : 'none'}
                  className={active ? '' : 'group-hover:scale-105 transition-transform'}
                />
              </button>
            );
          })}
        </nav>

        {showEditToggle ? (
        <div className={`relative ${isCompactSidebar ? 'mb-2' : 'mb-3'}`}>
          {/* In evidence, in the colour of the app; while editing it is full and is "Fine". */}
          <button
            type="button"
            onPointerEnter={onPrefetchEditMode}
            onPointerDown={onPrefetchEditMode}
            onFocus={onPrefetchEditMode}
            onClick={isEditBusy ? undefined : onToggleEditMode}
            disabled={!canToggleEditMode}
            aria-label={isEditMode ? t('navigation.edit.exit') : t('navigation.edit.enter')}
            aria-pressed={isEditMode}
            aria-busy={isEditBusy || undefined}
            title={isEditMode ? t('navigation.edit.exit') : t('navigation.edit.enter')}
            className={`${navButtonSizeClass} flex items-center justify-center transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
              isEditMode
                ? 'bg-[color:var(--ui-accent)] text-[color:var(--ui-accent-contrast)]'
                : 'bg-[color:color-mix(in_srgb,var(--ui-accent)_12%,transparent)] text-[color:var(--ui-accent)] hover:bg-[color:color-mix(in_srgb,var(--ui-accent)_18%,transparent)]'
            }`}
          >
            {isEditBusy ? <GlassLoader size="sm" /> : <PencilLine size={utilityIconSize} />}
          </button>
        </div>
        ) : null}

        <div className={`relative ${isCompactSidebar ? 'mb-2' : 'mb-4'}`}>
          <button
            type="button"
            onClick={() => {
              setIsNotificationsOpen((prev) => !prev);
            }}
            className={`relative ${navButtonSizeClass} flex items-center justify-center transition-colors ${
              isNotificationsOpen
                ? 'liquid-glass-selection text-[color:var(--ui-accent)]'
                : 'text-[color:var(--ui-text-secondary)] hover:text-[color:var(--ui-text-primary)] hover:bg-[color:var(--ui-fill-tertiary)]'
            }`}
            aria-label={t('navigation.notifications.open')}
          >
            <Bell size={utilityIconSize} />
            {unreadCount > 0 ? (
              <span className="absolute -right-1 -top-1 min-w-[1.15rem] h-[1.15rem] px-1 rounded-full bg-[color:var(--ui-danger)] text-[10px] font-semibold leading-[1.15rem] text-[color:var(--ui-danger-contrast)] text-center shadow-[0_0_0_2px_var(--ui-bg-elevated)]">
                {badgeValue}
              </span>
            ) : null}
          </button>
        </div>

        <button
          type="button"
          onPointerEnter={() => onPrefetchRoute?.('/settings')}
          onPointerDown={() => onPrefetchRoute?.('/settings')}
          onFocus={() => onPrefetchRoute?.('/settings')}
          onClick={onOpenSettings}
          className={`${navButtonSizeClass} flex items-center justify-center transition-colors ${
            settingsActive
              ? ACTIVE_ENTRY_CLASS
              : 'text-[color:var(--ui-text-secondary)] hover:text-[color:var(--ui-text-primary)] hover:bg-[color:var(--ui-fill-tertiary)]'
          }`}
          aria-label={t('navigation.settings.open')}
          aria-current={settingsActive ? 'page' : undefined}
          title={t('navigation.settings')}
        >
          {settingsActive ? <ActiveDrop /> : null}
          <Settings size={utilityIconSize} />
        </button>

        {showHomeAssistantReturn ? (
          <button
            type="button"
            onClick={onReturnToHomeAssistant}
            disabled={!canReturnToHomeAssistant}
            className={`mt-2 ${navButtonSizeClass} flex items-center justify-center text-[color:var(--ui-text-secondary)] transition-colors hover:bg-[color:var(--ui-fill-tertiary)] hover:text-[color:var(--ui-text-primary)] disabled:cursor-not-allowed disabled:opacity-35`}
            aria-label={t('navigation.homeAssistant.return')}
            title={canReturnToHomeAssistant
              ? t('navigation.homeAssistant.return')
              : t('navigation.homeAssistant.finishEditing')}
          >
            <ExternalLink size={utilityIconSize} />
          </button>
        ) : null}

      </div>
      </aside>
    </>
  );
}

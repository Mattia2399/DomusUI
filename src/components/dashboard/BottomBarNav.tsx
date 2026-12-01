import { useEffect } from 'react';
import type { SidebarQuickPath } from '../../hooks/useProfileSettings';
import { getApplicationRoute, type ApplicationRouteId } from '../../navigation/applicationRoutes';
import { activeNavigationIndex, isProfileTabRoute } from '../../navigation/activeNavigation';
import { navigationBarRoutes, useNavigationBar } from '../../navigation/navigationBarPreferences';
import { useAccessControl } from '../../security/AccessControlProvider';
import type { HaConnectionStatus } from '../../services/haConnectionState';
import { useI18n } from '../../i18n/I18nProvider';
import {
  getDashboardNavigationIcon,
  resolveDashboardNavigationEntries,
} from './dashboardNavigation';
import { DashboardProfileAvatar } from './DashboardProfileAvatar';

type BottomBarNavProps = {
  /** Steps aside with the page while the mobile side menu is open. */
  isPushedByDrawer?: boolean;
  isEditMode: boolean;
  quickPaths: SidebarQuickPath[];
  activeRoute?: string;
  isSettingsActive?: boolean;
  onPathClick: (entry: SidebarQuickPath) => void;
  onOpenSettings: () => void;
  onPrefetchRoute?: (path: string) => void;
  /** Settings opens with the person at its top, so its tab shows their photo. */
  userAvatarUrl?: string;
  userName?: string;
  haStatus?: HaConnectionStatus;
  /**
   * The look of the bar in Impostazioni › Barra di navigazione: these entries, in the page and not
   * fixed at the bottom, and out of reach (a picture of the bar, not a second bar).
   */
  preview?: { entries: readonly ApplicationRouteId[] };
};

type BottomBarPrimaryAction = {
  entry: SidebarQuickPath;
};

export function BottomBarNav({
  isPushedByDrawer = false,
  isEditMode,
  quickPaths,
  activeRoute,
  isSettingsActive = false,
  onPathClick,
  onOpenSettings,
  onPrefetchRoute,
  userAvatarUrl,
  userName,
  haStatus = 'disconnected',
  preview,
}: BottomBarNavProps) {
  const { t } = useI18n();
  const { can } = useAccessControl();
  // Dashboard, then the entries chosen on this device (the first 3), then the photo.
  const deviceEntries = useNavigationBar();
  const barRoutes = navigationBarRoutes(preview?.entries ?? deviceEntries, 'phone');
  const primaryActions = resolveDashboardNavigationEntries(quickPaths, barRoutes, t, can).map(
    (entry) => ({ entry }) satisfies BottomBarPrimaryAction,
  );

  // The page in view among the entries of this device.
  // Read once, on the entries before access filters them, so the bar does not blink while access loads.
  const barPaths = barRoutes.map((id) => getApplicationRoute(id).path);
  const barIndex = activeNavigationIndex(barPaths, activeRoute, { casaForFunctions: false });
  const entryIndex = barIndex < 0 ? -1 : primaryActions.findIndex(({ entry }) => entry.path === barPaths[barIndex]);
  // The photo is the page it opens (Impostazioni itself); its pages are not in the bar.
  const onProfile = isProfileTabRoute(activeRoute);
  const profileActive = isSettingsActive && barIndex < 0 && onProfile;
  // The drop sits under the active destination: one of the routes, or the photo last.
  const activeIndex = profileActive ? primaryActions.length : entryIndex;
  // On a phone the bar is there only on its own pages; elsewhere the page has the ‹ (REGOLE-app.md §3).
  const hidden = !preview && barIndex < 0 && !onProfile;
  useEffect(() => {
    if (preview || typeof document === 'undefined') return undefined;
    // The page leaves the bar its room only while the bar is there (pageKit.css, --page-bar-space).
    document.documentElement.toggleAttribute('data-nav-bar-shown', !hidden);
    return () => document.documentElement.removeAttribute('data-nav-bar-shown');
  }, [hidden, preview]);
  const tabClassName = (active: boolean) =>
    `group relative z-10 flex h-12 min-w-0 items-center justify-center rounded-full transition-[color,transform] duration-[420ms] ease-[cubic-bezier(0.34,1.56,0.64,1)] active:scale-[0.94] ${
      active
        ? 'scale-110 text-[color:var(--ui-text-primary)]'
        : 'text-[color:var(--ui-text-secondary)] hover:text-[color:var(--ui-text-primary)]'
    }`;

  return (
    <div
      data-drawer-push={preview ? undefined : 'bottom'}
      data-drawer-open={preview ? undefined : isPushedByDrawer}
      data-testid={preview ? 'bottom-bar-preview' : undefined}
      data-hidden={preview ? undefined : hidden}
      inert={preview || hidden ? true : undefined}
      aria-hidden={hidden || undefined}
      className={
        preview
          ? 'pointer-events-none relative'
          : 'app-bottom-bar mobile-drawer-push pointer-events-none fixed inset-x-0 bottom-0 z-[170] px-3 pb-[calc(env(safe-area-inset-bottom)+0.5rem)]'
      }
    >
      <nav
        className={`liquid-glass-navigation liquid-glass-tabbar relative mx-auto max-w-[21rem] transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none ${
          hidden ? 'pointer-events-none translate-y-[calc(100%+1.5rem)] opacity-0' : 'pointer-events-auto'
        }`}
        aria-label={t('navigation.main')}
      >
          <div
            className="relative grid p-1.5"
            style={{ gridTemplateColumns: `repeat(${primaryActions.length + 1}, minmax(0, 1fr))` }}
          >
            {/* A drop of glass under the active tab; it slides to the next one. */}
            <span aria-hidden="true" className="pointer-events-none absolute inset-1.5">
              <span
                data-testid="bottom-bar-drop"
                data-index={activeIndex}
                className="liquid-glass-drop absolute inset-y-0 left-0"
                style={{
                  width: `${100 / (primaryActions.length + 1)}%`,
                  transform: `translateX(${Math.max(activeIndex, 0) * 100}%)`,
                  opacity: activeIndex < 0 ? 0 : 1,
                }}
              />
            </span>

            {primaryActions.map((action, index) => {
              const entry = action.entry;
              const Icon = getDashboardNavigationIcon(entry.icon);
              const active = index === entryIndex;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onPointerEnter={() => onPrefetchRoute?.(entry.path)}
                  onPointerDown={() => onPrefetchRoute?.(entry.path)}
                  onFocus={() => onPrefetchRoute?.(entry.path)}
                  onClick={() => {
                    onPathClick(entry);
                  }}
                  className={tabClassName(active)}
                  aria-label={t('navigation.open', { label: entry.label })}
                  aria-current={active ? 'page' : undefined}
                >
                  <Icon size={22} strokeWidth={active ? 2.1 : 1.85} aria-hidden="true" />
                </button>
              );
            })}

            <button
              type="button"
              onPointerEnter={() => onPrefetchRoute?.('/settings')}
              onPointerDown={() => onPrefetchRoute?.('/settings')}
              onFocus={() => onPrefetchRoute?.('/settings')}
              onClick={onOpenSettings}
              className={tabClassName(profileActive)}
              aria-label={t('navigation.open', { label: t('navigation.settings') })}
              aria-current={profileActive ? 'page' : undefined}
            >
              {/* The photo alone, as the account tab of an iOS app; the label stays for assistive technology. */}
              <span className="flex h-8 w-8 items-center justify-center rounded-full">
                <DashboardProfileAvatar userAvatarUrl={userAvatarUrl} userName={userName} haStatus={haStatus} size="sm" />
              </span>
            </button>
          </div>
      </nav>
    </div>
  );
}

import type { AccessCapability } from '../../security/accessControl';
import { canOpenRoute } from '../../navigation/routeAccess';
import {
  CalendarDays,
  HelpCircle,
  Home,
  LayoutGrid,
  Lightbulb,
  MonitorSmartphone,
  Music2,
  Rocket,
} from 'lucide-react';
import { functionLookOf, type DomusFunctionLook } from '../../navigation/functionIcons';
import {
  getApplicationRoute,
  type ApplicationRouteId,
  type SidebarQuickPath,
  type SidebarQuickPathIconKey,
} from '../../navigation/applicationRoutes';
import {
  isPathActiveForCurrentLocation,
  isPathActiveForLocation,
} from '../../utils/navigationPathMatch';
import type { TranslationKey } from '../../i18n/translations';

export const PRIMARY_DASHBOARD_ROUTE_IDS = ['home', 'rooms', 'security', 'consumi'] as const;
export const TOOL_DASHBOARD_ROUTE_IDS = ['automation'] as const;
// The entries of the app bar are chosen per device: navigation/navigationBarPreferences.ts.
// The phone menu keeps PRIMARY_ and TOOL_DASHBOARD_ROUTE_IDS.

const DASHBOARD_NAVIGATION_LABELS: Partial<Record<ApplicationRouteId, string>> = {
  home: 'Dashboard',
};

const DASHBOARD_NAVIGATION_TRANSLATION_KEYS: Record<ApplicationRouteId, TranslationKey> = {
  home: 'navigation.dashboard',
  rooms: 'navigation.rooms',
  casa: 'navigation.casa',
  automation: 'navigation.automations',
  security: 'navigation.security',
  consumi: 'navigation.consumption',
  irrigation: 'navigation.irrigation',
  calendar: 'navigation.calendar',
};

const DASHBOARD_NAVIGATION_ICONS: Record<SidebarQuickPathIconKey, DomusFunctionLook['icon']> = {
  dashboard: LayoutGrid,
  devices: MonitorSmartphone,
  settings: functionLookOf('settings').icon,
  automation: Rocket,
  security: functionLookOf('security').icon,
  help: HelpCircle,
  home: Home,
  rooms: functionLookOf('rooms').icon,
  chart: functionLookOf('energy').icon,
  light: Lightbulb,
  climate: functionLookOf('climate').icon,
  media: Music2,
  cube: functionLookOf('casa').icon,
  irrigation: functionLookOf('irrigation').icon,
  calendar: CalendarDays,
};

export function normalizeDashboardNavigationPath(path: string) {
  const normalized = path.trim().toLowerCase();
  if (!normalized) return '/';
  return normalized.length > 1 && normalized.endsWith('/')
    ? normalized.slice(0, -1)
    : normalized;
}

/**
 * The entries of a navigation, in the order of `routeIds`, with the name and the icon of their route
 * (they are no longer customized). `_quickPaths` is the list the callers already hold; it is not read.
 */
export function resolveDashboardNavigationEntries(
  _quickPaths: SidebarQuickPath[],
  routeIds: readonly ApplicationRouteId[],
  translate?: (key: TranslationKey) => string,
  /** Access Control: only the pages the account may open (navigation/routeAccess.ts). */
  can?: (capability: AccessCapability) => boolean,
) {
  const allowedRouteIds = can
    ? routeIds.filter((routeId) => canOpenRoute(getApplicationRoute(routeId).path, can))
    : routeIds;

  return allowedRouteIds.map((routeId) => {
    const route = getApplicationRoute(routeId);
    return {
      ...route,
      label: translate
        ? translate(DASHBOARD_NAVIGATION_TRANSLATION_KEYS[routeId])
        : DASHBOARD_NAVIGATION_LABELS[routeId] ?? route.label,
    };
  });
}

export function isPrimaryDashboardNavigationEntry(entry: SidebarQuickPath) {
  const primaryPaths = PRIMARY_DASHBOARD_ROUTE_IDS.map((routeId) =>
    normalizeDashboardNavigationPath(getApplicationRoute(routeId).path),
  );
  return primaryPaths.includes(normalizeDashboardNavigationPath(entry.path));
}

/** The entry of the page in view: by its route only (the entries are no longer selected to be edited). */
export function isDashboardNavigationEntryActive({
  entry,
  activeRoute,
}: {
  entry: SidebarQuickPath;
  activeRoute?: string;
}) {
  return activeRoute
    ? isPathActiveForLocation(entry.path, activeRoute)
    : isPathActiveForCurrentLocation(entry.path);
}

export function getDashboardNavigationIcon(icon: SidebarQuickPathIconKey) {
  return DASHBOARD_NAVIGATION_ICONS[icon] ?? LayoutGrid;
}

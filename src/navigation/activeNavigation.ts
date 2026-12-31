import { CALENDAR_ROUTE, FUNCTION_ROUTES } from './functionRoutes';
import { isPathActiveForCurrentLocation, isPathActiveForLocation } from '../utils/navigationPathMatch';

/*
 * Which entry of the app bar the page in view lights. docs/design/app/REGOLE-app.md §3.
 * - The most precise entry wins: Irrigazione can stand in the bar as its own entry.
 * - At the side (tablet, desktop) a function opened from Casa lights Casa, when it is not an entry itself.
 *   On a phone it lights nothing: the bottom bar is not there (BottomBarNav).
 */

const pathOf = (route: string) => route.split(/[?#]/, 1)[0].replace(/\/+$/, '').toLowerCase() || '/';

const currentRoute = () => (typeof window === 'undefined' ? '' : `${window.location.pathname}${window.location.search}${window.location.hash}`);

function isActive(path: string, activeRoute?: string) {
  return activeRoute ? isPathActiveForLocation(path, activeRoute) : isPathActiveForCurrentLocation(path);
}

export function activeNavigationIndex(
  paths: readonly string[],
  activeRoute: string | undefined,
  { casaForFunctions }: { casaForFunctions: boolean },
): number {
  const route = activeRoute ?? currentRoute();
  // The root of the app is the Dashboard.
  if (pathOf(route) === '/') return paths.indexOf('/home');
  let best = -1;
  paths.forEach((path, index) => {
    if (isActive(path, activeRoute) && (best < 0 || path.length > paths[best].length)) best = index;
  });
  if (best >= 0 || !casaForFunctions) return best;
  return [...Object.values(FUNCTION_ROUTES), CALENDAR_ROUTE].some((route) => isActive(route, activeRoute)) ? paths.indexOf('/casa') : -1;
}

/** The page the photo (Profilo) opens: Impostazioni itself, not its pages. */
export function isProfileTabRoute(activeRoute?: string) {
  return pathOf(activeRoute ?? currentRoute()) === '/settings';
}

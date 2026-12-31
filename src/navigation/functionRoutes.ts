/*
 * The pages of the functions of Casa (REGOLE-app.md §5–§6). A small file on its own so that the bar
 * (activeNavigation) can read the addresses without pulling the Casa model into the Dashboard bundle.
 */

import type { DomusFunctionId } from './functionIcons';

export type CasaFunctionId = 'security' | 'climate' | 'energy' | 'irrigation' | 'waste';

/**
 * Rifiuti has no page: Casa opens its sheet, or its configuration "Raccolta rifiuti" as a subpage
 * (REGOLE-app.md §6). These addresses open Casa with one of them.
 */
export const WASTE_ROUTES = {
  sheet: '/casa?waste=sheet',
  calendar: '/casa?waste=calendar',
} as const;

/** The calendar of the house: a tile of Casa and the button of its panel open it. */
export const CALENDAR_ROUTE = '/calendar';

/** The page of each function that exists today. Climate has only its Settings page; Waste lives in Casa. */
export const FUNCTION_ROUTES: Readonly<Record<CasaFunctionId, string>> = {
  security: '/security',
  climate: '/settings/climate',
  energy: '/consumi/energia',
  irrigation: '/irrigation',
  waste: WASTE_ROUTES.sheet,
};

/**
 * The function whose page an address opens, for its loader (REGOLE-app.md §10): the rings with the
 * icon of the function. The other pages (Dashboard, Profilo, the subpages of Impostazioni, the tools)
 * have none: the three rings of the app.
 */
export function loaderFunctionOfRoute(route: string): DomusFunctionId | undefined {
  const path = route.split(/[?#]/, 1)[0].replace(/\/+$/, '').toLowerCase() || '/';
  if (path === '/settings') return 'settings';
  if (path === '/casa') return 'casa';
  if (path === '/rooms' || path.startsWith('/rooms/')) return 'rooms';
  const fn = (Object.keys(FUNCTION_ROUTES) as CasaFunctionId[]).find((id) => {
    const home = FUNCTION_ROUTES[id];
    return path === home || path.startsWith(`${home}/`);
  });
  return fn;
}

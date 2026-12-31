import { useState } from 'react';
import { useEmbeddedRouteSync } from './useEmbeddedRouteSync';

type DashboardRouteOptions = {
  browserNavigation: boolean;
  location: { pathname: string; search: string; hash: string };
  navigate: (path: string, options?: { replace?: boolean }) => void;
  prefetch: (path: string) => void;
};

export function useDashboardRoute({ browserNavigation, location, navigate, prefetch }: DashboardRouteOptions) {
  const [internalNavigationRoute, setInternalNavigationRoute] = useState(() =>
    typeof window === 'undefined' || !browserNavigation ? '/home' : window.location.href,
  );
  // Inside Home Assistant each page is an address of the panel, so Back stays in Domus UI.
  useEmbeddedRouteSync(internalNavigationRoute, setInternalNavigationRoute, !browserNavigation);

  const { pathname, search, hash } = location;
  const browserRoute = `${pathname}${search}${hash}`;

  function navigateToRoute(path: string, options?: { replace?: boolean }) {
    if (!browserNavigation) {
      setInternalNavigationRoute(path);
      return;
    }
    if (path === browserRoute) return;
    if (options?.replace) {
      navigate(path, { replace: true });
    } else {
      navigate(path);
    }
  }

  function navigateWithinDashboard(path: string, options?: { replace?: boolean }) {
    prefetch(path);
    navigateToRoute(path, options);
  }

  function navigateFromBar(target: string) {
    // Hash-only entries keep the query; query-only entries replace it and the hash.
    const path = target.startsWith('#')
      ? `${pathname}${search}${target}`
      : target.startsWith('?')
        ? `${pathname}${target}`
        : target;
    navigateToRoute(path);
    return path;
  }

  return {
    currentNavigationRoute: browserNavigation ? browserRoute : internalNavigationRoute,
    internalNavigationRoute,
    setInternalNavigationRoute,
    navigateWithinDashboard,
    navigateFromBar,
  };
}

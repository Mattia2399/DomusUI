import { useEffect, useRef } from 'react';

// Inside the Home Assistant panel the app changes page in memory, so the phone
// Back button used to leave Domus UI. Each page now becomes a real Home
// Assistant address (/domusos/rooms): Home Assistant keeps the history and the
// panel tells the app when Back or Forward changes it.

const HOME_ROUTE = '/home';
// A page the app opens right after following Home Assistant (a redirect, an
// edit kept open) replaces that history entry instead of adding one.
const FOLLOW_UP_REPLACE_MS = 1000;
const MAX_ROUTE_LENGTH = 512;

function splitRoute(route: string) {
  const match = /^([^?#]*)(.*)$/.exec(route) ?? ['', route, ''];
  return { pathname: match[1], rest: match[2] };
}

export function isSafePanelRoute(route: unknown): route is string {
  return (
    typeof route === 'string' &&
    route.length <= MAX_ROUTE_LENGTH &&
    route.startsWith('/') &&
    !route.startsWith('//') &&
    !route.includes('\\')
  );
}

// Domus route -> address inside the panel ("/home" is the panel itself).
export function toPanelRoute(route: string) {
  const { pathname, rest } = splitRoute(route);
  return pathname === HOME_ROUTE || pathname === '' || pathname === '/' ? `/${rest}` : route;
}

// Address inside the panel -> Domus route.
export function fromPanelRoute(route: string) {
  const { pathname, rest } = splitRoute(route);
  return pathname === '' || pathname === '/' ? `${HOME_ROUTE}${rest}` : route;
}

export function useEmbeddedRouteSync(
  route: string,
  setRoute: (route: string) => void,
  enabled: boolean,
) {
  const syncedRouteRef = useRef<string | null>(null);
  const replaceUntilRef = useRef(0);
  const setRouteRef = useRef(setRoute);
  const routeRef = useRef(route);
  setRouteRef.current = setRoute;
  routeRef.current = route;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || window.parent === window) return undefined;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window.parent) return;
      const payload = event.data as { type?: unknown; route?: unknown } | null;
      if (!payload || payload.type !== 'ha-panel-route' || !isSafePanelRoute(payload.route)) return;
      const next = fromPanelRoute(payload.route);
      syncedRouteRef.current = next;
      if (next === routeRef.current) return;
      replaceUntilRef.current = Date.now() + FOLLOW_UP_REPLACE_MS;
      setRouteRef.current(next);
    };
    window.addEventListener('message', onMessage);
    window.parent.postMessage({ type: 'ha-panel-request-route' }, window.location.origin);
    return () => window.removeEventListener('message', onMessage);
  }, [enabled]);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || window.parent === window) return;
    // Until Home Assistant has said where it is, the first page is its own.
    if (syncedRouteRef.current === null || route === syncedRouteRef.current) return;
    if (!isSafePanelRoute(route)) return;
    const replace = Date.now() < replaceUntilRef.current;
    replaceUntilRef.current = 0;
    syncedRouteRef.current = route;
    window.parent.postMessage(
      { type: 'ha-panel-navigate', route: toPanelRoute(route), replace },
      window.location.origin,
    );
  }, [enabled, route]);
}

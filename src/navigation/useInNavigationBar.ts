import { useEffect, useState } from 'react';
import type { ApplicationRouteId } from './applicationRoutes';
import { navigationBarRoutes, useNavigationBar } from './navigationBarPreferences';

/*
 * For the pages that can be an entry of the bar (Sicurezza, Irrigazione). A file of its own so that it
 * loads with those pages and not with the Dashboard (Home-*.js budget).
 */

/** The width where the app shows the bottom bar instead of the side one (MainBoard: the xs viewport). */
export const PHONE_BAR_QUERY = '(max-width: 639.98px)';

/** Whether this device shows the bottom bar of a phone, following the width of the window. */
export function usePhoneBar() {
  const query = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(PHONE_BAR_QUERY).matches;
  const [phone, setPhone] = useState(query);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const list = window.matchMedia(PHONE_BAR_QUERY);
    const update = () => setPhone(list.matches);
    update();
    list.addEventListener?.('change', update);
    return () => list.removeEventListener?.('change', update);
  }, []);
  return phone;
}

/**
 * Whether a page is an entry of the bar of this device, as the bar shows it now (3 on a phone, 7 at the
 * side). A page in the bar has no ‹; a page out of it has the ‹ and, on a phone, no bar (REGOLE-app.md §3).
 */
export function useInNavigationBar(id: ApplicationRouteId) {
  const entries = useNavigationBar();
  const phone = usePhoneBar();
  return navigationBarRoutes(entries, phone ? 'phone' : 'side').includes(id);
}

import { useCallback, useState } from 'react';

/*
 * How the page of the calendar looks on this device: the view, and the calendars that are off. Kept in
 * this browser only, out of the "ha.dashboard." keys that follow the user and the backups.
 */

export const CALENDAR_PAGE_STORAGE_KEY = 'domusui.calendar.v1';

export const CALENDAR_PAGE_VIEWS = ['day', 'week', 'month'] as const;
export type CalendarPageView = (typeof CALENDAR_PAGE_VIEWS)[number];
export type CalendarPagePreferences = { view: CalendarPageView; hidden: readonly string[] };

export function readCalendarPagePreferences(): CalendarPagePreferences {
  let saved: Partial<Record<keyof CalendarPagePreferences, unknown>> | null = null;
  try {
    saved = JSON.parse(window.localStorage.getItem(CALENDAR_PAGE_STORAGE_KEY) ?? 'null');
  } catch {
    // A browser that keeps nothing opens on the month, with every calendar.
  }
  return {
    view: CALENDAR_PAGE_VIEWS.find((view) => view === saved?.view) ?? 'month',
    hidden: Array.isArray(saved?.hidden) ? saved.hidden.filter((id): id is string => typeof id === 'string') : [],
  };
}

export function useCalendarPagePreferences() {
  const [preferences, setPreferences] = useState(readCalendarPagePreferences);
  const change = useCallback((next: Partial<CalendarPagePreferences>) => {
    setPreferences((current) => {
      const changed = { ...current, ...next };
      try {
        window.localStorage.setItem(CALENDAR_PAGE_STORAGE_KEY, JSON.stringify(changed));
      } catch {
        // It lasts for this visit.
      }
      return changed;
    });
  }, []);
  return [preferences, change] as const;
}

import { useCalendarWords } from '../../components/calendar/calendarWords';
import { addDays, isoDay, readNextCalendarEvent } from '../../services/houseCalendars';
import type { MockEntityStateMap } from '../../types/ha';

/** What the tile of the calendar says: the next event, or that there is nothing. Null without calendars. */
export function useCalendarTile(haStates: MockEntityStateMap, now: Date): string | null {
  const words = useCalendarWords(now);
  const next = readNextCalendarEvent(haStates, now);
  if (next === null) return null;
  if (!next.title) return words.first(words.w('nothing'));
  const day = next.start < now ? words.today : isoDay(next.start);
  const name = day <= addDays(words.today, 1) ? words.dayName(day) : words.first(words.date(day, { weekday: 'short', day: 'numeric' }));
  return `${name}${next.allDay || next.start < now ? '' : ` ${words.clock(next.start)}`} · ${next.title}`;
}

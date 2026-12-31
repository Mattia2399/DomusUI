import { useI18n } from '../../i18n/I18nProvider';
import { useHouseCalendarTranslations } from '../../i18n/houseCalendarTranslations';
import { addDays, dayDate, isoDay, type HouseCalendar, type HouseEvent } from '../../services/houseCalendars';

const MINUTE = 60_000;

/** How the calendar says days, times and what comes next. */
export function useCalendarWords(now: Date) {
  const w = useHouseCalendarTranslations();
  const { locale, formatDate } = useI18n();
  const today = isoDay(now);
  const first = (text: string) => text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
  const date = (day: string, options: Intl.DateTimeFormatOptions) => formatDate(dayDate(day), options);
  const dayName = (day: string) => (day === today ? w('today') : day === addDays(today, 1) ? w('tomorrow') : first(date(day, { weekday: 'long' })));
  const dayMonth = (day: string) => date(day, { day: 'numeric', month: 'long' });
  const fullDay = (day: string) => date(day, { weekday: 'long', day: 'numeric', month: 'long' });
  // 24 hours in every language, as Irrigazione: the columns of the hours are drawn for it.
  const clock = (moment: Date) => formatDate(moment, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const count = (events: number) => (events === 0 ? w('countNone') : events === 1 ? w('countOne') : w('countMany', { n: events }));
  const span = (ms: number) => {
    const minutes = Math.max(1, Math.round(ms / MINUTE));
    const hours = Math.floor(minutes / 60);
    return [hours ? w('hour', { n: hours }) : null, minutes % 60 || !hours ? w('min', { n: minutes % 60 || minutes }) : null].filter(Boolean).join(' ');
  };
  return {
    w,
    today,
    date,
    dayName,
    dayMonth,
    fullDay,
    /** "21–27 dicembre", "28 dic – 3 gen": each language puts the month where it wants. */
    days: (from: string, to: string, month: 'long' | 'short') => new Intl.DateTimeFormat(locale, { day: 'numeric', month }).formatRange(dayDate(from), dayDate(to)),
    clock,
    count,
    first,
    dayLabel: (day: string, events: number) => `${fullDay(day)}, ${count(events)}`,
    isRunning: (event: HouseEvent) => event.start <= now,
    /** "Tra 1 h 10 min", "Domani alle 09:00", "Venerdì 25 dicembre alle 13:00". */
    whenNext: (event: HouseEvent) => {
      if (event.start <= now) {
        return isoDay(event.end) === today || event.end.getTime() - now.getTime() < 86_400_000 / 2
          ? w('endsIn', { time: span(event.end.getTime() - now.getTime()) })
          : `${w('running')}, ${w('until', { date: dayMonth(event.lastDay) })}`;
      }
      if (event.firstDay === today) return w('startsIn', { time: span(event.start.getTime() - now.getTime()) });
      return w('startsAt', { day: event.firstDay === addDays(today, 1) ? w('tomorrow') : first(fullDay(event.firstDay)), time: clock(event.start) });
    },
    hours: (event: HouseEvent) => (event.allDay ? w('allDay') : `${clock(event.start)} – ${clock(event.end)}`),
    nameOf: (calendar: Pick<HouseCalendar, 'kind' | 'name'>) => (calendar.kind === 'waste' ? w('waste') : calendar.kind === 'irrigation' ? w('irrigation') : calendar.name),
  };
}

export type CalendarWords = ReturnType<typeof useCalendarWords>;

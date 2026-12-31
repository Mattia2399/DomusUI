import React from 'react';
import clsx from 'clsx';
import { CalendarDays, Trash2, TriangleAlert } from 'lucide-react';
import { addDays, daysFrom, dayDate, eventsOn, hourBlocks, isoDay, isPast, monthDays, type HouseCalendar, type HouseEvent } from '../../services/houseCalendars';
import type { CalendarWords } from './calendarWords';
import './calendar.css';

/*
 * The pieces of the calendar, the same in its panel and in its page
 * (docs/design/calendario/calendario.html).
 */

export type CalendarView = {
  events: readonly HouseEvent[];
  calendars: readonly HouseCalendar[];
  now: Date;
  words: CalendarWords;
  onOpen: (event: HouseEvent) => void;
};

const tint = (color: string) => ({ '--event': color }) as React.CSSProperties;

/** The dots under a day: one for each calendar with something that day, three at most. */
function Dots({ events }: { events: readonly HouseEvent[] }) {
  const colors = [...new Map(events.map((event) => [event.calendarId, event.color])).values()].slice(0, 3);
  return (
    <span className="hcal-dots" aria-hidden="true">
      {colors.map((color) => (
        <i key={color} style={tint(color)} />
      ))}
    </span>
  );
}

/** What is happening or comes next, in large, in the colour of its calendar. */
export function NextEvent({ event, words, onOpen }: { event: HouseEvent; words: CalendarWords; onOpen: (event: HouseEvent) => void }) {
  return (
    <button type="button" className="hcal-next" style={tint(event.color)} onClick={() => onOpen(event)}>
      <small>{words.isRunning(event) ? words.w('running') : words.w('next')}</small>
      <b>{event.title}</b>
      <span>{[words.hours(event), event.location].filter(Boolean).join(' · ')}</span>
      <em>{words.whenNext(event)}</em>
    </button>
  );
}

export function FailedCalendars({ names, words, onRetry }: { names: readonly string[]; words: CalendarWords; onRetry: () => void }) {
  if (names.length === 0) return null;
  return (
    <div className="hcal-failed" role="status">
      <TriangleAlert size={18} strokeWidth={2.2} aria-hidden="true" />
      <span>{words.w(names.length === 1 ? 'failedOne' : 'failedMany', { names: names.join(', ') })}</span>
      <button type="button" onClick={onRetry}>
        {words.w('retry')}
      </button>
    </div>
  );
}

type DaysProps = Pick<CalendarView, 'events' | 'words'> & { selected: string; onSelect: (day: string) => void };

/** Seven days in a row. */
export function WeekStrip({ from, events, words, selected, onSelect, dots = true }: DaysProps & { from: string; dots?: boolean }) {
  return (
    <div className="hcal-strip" role="group" aria-label={words.w('week')}>
      {daysFrom(from, 7).map((day) => {
        const held = eventsOn(events, day);
        return (
          <button key={day} type="button" className={clsx(day === words.today && 'is-today')} aria-pressed={day === selected} aria-label={words.dayLabel(day, held.length)} onClick={() => onSelect(day)}>
            <small>{words.date(day, { weekday: 'short' }).replace('.', '')}</small>
            <b>{dayDate(day).getDate()}</b>
            {dots ? <Dots events={held} /> : null}
          </button>
        );
      })}
    </div>
  );
}

/** Monday to Sunday over the columns of a month. */
function WeekdayNames({ words }: { words: CalendarWords }) {
  return daysFrom('2024-01-01', 7).map((day) => (
    <span key={day} className="hcal-weekday" aria-hidden="true">
      {words.date(day, { weekday: 'short' }).replace('.', '')}
    </span>
  ));
}

/** A small month, with the dots. */
export function MiniMonth({ events, words, selected, onSelect }: DaysProps) {
  return (
    <div className="hcal-month is-mini" role="group" aria-label={words.date(selected, { month: 'long', year: 'numeric' })}>
      <WeekdayNames words={words} />
      {monthDays(selected).map((day) => {
        const held = eventsOn(events, day);
        return (
          <button
            key={day}
            type="button"
            className={clsx(day === words.today && 'is-today', day.slice(0, 7) !== selected.slice(0, 7) && 'is-out')}
            aria-pressed={day === selected}
            aria-label={words.dayLabel(day, held.length)}
            onClick={() => onSelect(day)}
          >
            <b>{dayDate(day).getDate()}</b>
            <Dots events={held} />
          </button>
        );
      })}
    </div>
  );
}

/** One event of a day over a cell of the month or the top of the week: it joins those beside it when it lasts longer. */
function DayBar({ event, day, named, onOpen }: { event: HouseEvent; day: string; named: boolean; onOpen?: (event: HouseEvent) => void }) {
  const className = clsx('hcal-bar', event.firstDay < day && 'from-before', event.lastDay > day && 'goes-on');
  const words = event.firstDay === day || named ? event.title : '\u00a0';
  return onOpen ? (
    <button type="button" className={className} style={tint(event.color)} aria-label={event.title} onClick={() => onOpen(event)}>
      {words}
    </button>
  ) : (
    <span className={className} style={tint(event.color)}>
      {words}
    </span>
  );
}

/** A large month, with the titles in the days. */
export function MonthGrid({ events, words, selected, onSelect }: DaysProps) {
  const days = monthDays(selected);
  const room = days.length > 35 ? 3 : 4;
  return (
    <div className="hcal-month is-large" role="group" aria-label={words.date(selected, { month: 'long', year: 'numeric' })}>
      <WeekdayNames words={words} />
      {days.map((day) => {
        const held = eventsOn(events, day);
        const shown = held.length > room ? room - 1 : held.length;
        return (
          <button
            key={day}
            type="button"
            className={clsx(day === words.today && 'is-today', day.slice(0, 7) !== selected.slice(0, 7) && 'is-out')}
            aria-pressed={day === selected}
            aria-label={[words.dayLabel(day, held.length), ...held.map((event) => event.title)].join(', ')}
            onClick={() => onSelect(day)}
          >
            <b>{dayDate(day).getDate()}</b>
            {held.slice(0, shown).map((event) => (
              <DayBar key={event.key} event={event} day={day} named={dayDate(day).getDay() === 1} />
            ))}
            {held.length > shown ? <em>{words.w('more', { n: held.length - shown })}</em> : null}
          </button>
        );
      })}
    </div>
  );
}

function EventIcon({ event }: { event: HouseEvent }) {
  const Icon = event.kind === 'waste' ? Trash2 : CalendarDays;
  return <Icon size={22} strokeWidth={1.9} aria-hidden="true" style={event.iconColor ? { color: event.iconColor } : undefined} />;
}

/** The events of a day, one per row. */
export function DayRows({ day, empty, events, calendars, now, words, onOpen }: CalendarView & { day: string; empty?: string }) {
  const held = eventsOn(events, day);
  if (held.length === 0) return <p className="hcal-group hcal-none">{empty ?? words.w('nothing')}</p>;
  return (
    <div className="hcal-group">
      {held.map((event) => {
        const calendar = calendars.find((entry) => entry.id === event.calendarId);
        const long = event.lastDay > event.firstDay ? words.w('until', { date: words.dayMonth(event.lastDay) }) : event.allDay && event.kind !== 'waste' ? words.w('allDay') : null;
        return (
          <button key={event.key} type="button" className={clsx('hcal-row', isPast(event, day, now) && 'is-past')} style={tint(event.color)} onClick={() => onOpen(event)}>
            <span className="hcal-row-time">
              {event.allDay ? (
                <EventIcon event={event} />
              ) : (
                <>
                  {words.clock(event.start)}
                  <small>{words.clock(event.end)}</small>
                </>
              )}
            </span>
            <i aria-hidden="true" />
            <span className="hcal-row-text">
              <b>{event.title}</b>
              <span>{[long, event.location, calendar ? words.nameOf(calendar) : null].filter(Boolean).join(' · ')}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** The days one under the other, each with its events; the empty ones only when asked. */
export function Agenda({ from, count, keepEmpty = false, selected, ...view }: CalendarView & { from: string; count: number; keepEmpty?: boolean; selected: string }) {
  const { events, words } = view;
  return daysFrom(from, count)
    .filter((day) => keepEmpty || day === selected || day === words.today || eventsOn(events, day).length > 0)
    .map((day) => (
      <section key={day} className="hcal-day" data-day={day} aria-label={words.fullDay(day)}>
        <h4>
          <span>{words.dayName(day)}</span>
          <em>{words.dayMonth(day)}</em>
        </h4>
        <DayRows day={day} empty={day === words.today ? words.w('freeToday') : undefined} {...view} />
      </section>
    ));
}

/** What lasts the whole day, over its hours. */
export function AllDayChips({ day, events, onOpen }: Pick<CalendarView, 'events' | 'onOpen'> & { day: string }) {
  const held = eventsOn(events, day).filter((event) => event.allDay);
  if (held.length === 0) return null;
  return (
    <div className="hcal-chips">
      {held.map((event) => (
        <button key={event.key} type="button" style={tint(event.color)} onClick={() => onOpen(event)}>
          {event.title}
        </button>
      ))}
    </div>
  );
}

/** Seven days over the hours: their names, and what lasts the whole day. */
export function WeekHead({ from, onOpen, ...days }: DaysProps & { from: string; onOpen: (event: HouseEvent) => void }) {
  const whole = daysFrom(from, 7).map((day) => ({ day, held: eventsOn(days.events, day).filter((event) => event.allDay) }));
  return (
    <>
      <div className="hcal-week-head">
        <WeekStrip from={from} dots={false} {...days} />
      </div>
      <div className="hcal-week-whole">
        {whole.map(({ day, held }) => (
          <div key={day}>
            {held.slice(0, 3).map((event) => (
              <DayBar key={event.key} event={event} day={day} named={day === from} onOpen={onOpen} />
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

const FIRST_HOUR = 6;

/** One or seven days, hour by hour, with the line of now. It opens on now, or on the first event. */
export function HoursGrid({ days, hour, events, now, words, onOpen }: Omit<CalendarView, 'calendars'> & { days: readonly string[]; hour: number }) {
  const scroller = React.useRef<HTMLDivElement>(null);
  const columns = days.map((day) => ({ day, blocks: hourBlocks(events, day) }));
  const earliest = Math.min(FIRST_HOUR * 60, ...columns.flatMap(({ blocks }) => blocks.map((block) => block.from)));
  const first = Math.floor(earliest / 60);
  const top = (minutes: number) => ((minutes / 60 - first) * hour);
  const hours = Array.from({ length: 23 - first }, (_, index) => first + index + 1);
  const today = isoDay(now);
  const minutesNow = now.getHours() * 60 + now.getMinutes();
  const aim = days.includes(today) ? minutesNow : Math.min(...columns.flatMap(({ blocks }) => blocks.map((block) => block.from)), 24 * 60);
  const shown = days.join();
  React.useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = Math.max(0, top(aim === 24 * 60 ? 8 * 60 : aim) - 90);
    // On another day, not at every minute that passes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);
  return (
    <div ref={scroller} className="hcal-hours" tabIndex={0} role="group" aria-label={words.w('time')}>
      <div className="hcal-hours-body" style={{ height: top(1440) + 10 }}>
        <div className="hcal-hours-axis" aria-hidden="true">
          {hours.map((at) => (
            <span key={at} style={{ top: top(at * 60) }}>
              {String(at).padStart(2, '0')}:00
            </span>
          ))}
        </div>
        <div className="hcal-hours-days">
          {hours.map((at) => (
            <i key={at} aria-hidden="true" className="hcal-hours-line" style={{ top: top(at * 60) }} />
          ))}
          {columns.map(({ day, blocks }) => (
            <div key={day} className="hcal-hours-day">
              {blocks.map(({ event, from, to, column, columns: many }) => {
                const height = Math.max(((to - from) / 60) * hour - 2, 20);
                // In a week the columns are narrow: those that overlap are laid over each other, a third apart.
                const step = days.length > 1 ? Math.min(30, 70 / Math.max(1, many - 1)) : 100 / many;
                return (
                  <button
                    key={event.key}
                    type="button"
                    className={clsx('hcal-block', height < 36 && 'is-short', isPast(event, day, now) && 'is-past')}
                    style={{ ...tint(event.color), top: top(from) + 1, height, left: `calc(${column * step}% + 2px)`, width: days.length > 1 ? `calc(${100 - column * step}% - 4px)` : `calc(${step}% - 4px)`, zIndex: column + 1 }}
                    onClick={() => onOpen(event)}
                  >
                    <b>{event.title}</b>
                    {days.length === 1 || height >= 48 ? <span>{words.hours(event)}</span> : null}
                  </button>
                );
              })}
              {day === today && minutesNow >= first * 60 ? <span className="hcal-now" aria-hidden="true" style={{ top: top(minutesNow) }} /> : null}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The time now, once every half minute. */
export function useNow() {
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

/** The days to ask for around a day: the weeks of its month, and a week more. */
export function rangeAround(day: string) {
  const days = monthDays(day);
  return { from: days[0], to: addDays(days[days.length - 1], 7) };
}

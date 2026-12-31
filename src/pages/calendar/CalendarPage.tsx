import React from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Layers, Plus } from 'lucide-react';
import { Agenda, AllDayChips, DayRows, FailedCalendars, HoursGrid, MiniMonth, MonthGrid, rangeAround, useNow, WeekHead, WeekStrip } from '../../components/calendar/CalendarPieces';
import { useCalendarWords } from '../../components/calendar/calendarWords';
import { useCalendarEditor } from '../../components/calendar/useCalendarEditor';
import { usePanelServices } from '../../components/devices/panels/panelServicesContext';
import { GlassButton } from '../../components/ui/GlassButton';
import { GlassEmpty } from '../../components/ui/GlassEmpty';
import { GlassSegmented } from '../../components/ui/GlassSegmented';
import { GlassSheet } from '../../components/ui/GlassSheet';
import { GlassSkeleton } from '../../components/ui/GlassSkeleton';
import { PageFrame, usePageFrame } from '../../components/ui/PageFrame';
import { PageHeader, PageHeaderButton } from '../../components/ui/PageHeader';
import { useHouseCalendars } from '../../hooks/useHouseCalendars';
import { useI18n } from '../../i18n/I18nProvider';
import { FUNCTION_ROUTES, WASTE_ROUTES } from '../../navigation/functionRoutes';
import { useInNavigationBar } from '../../navigation/useInNavigationBar';
import { addDays, daysFrom, eventsOn, mondayOf, shiftMonth } from '../../services/houseCalendars';
import type { MockEntityStateMap } from '../../types/ha';
import { CALENDAR_PAGE_VIEWS, useCalendarPagePreferences, type CalendarPageView } from './calendarPagePreferences';

export type CalendarPageProps = {
  haStates: MockEntityStateMap;
  onNavigate: (path: string) => void;
};

/**
 * The calendar of the house (docs/design/calendario/calendario.html): day, week and month, with every
 * calendar of Home Assistant, the waste and the irrigation. On a phone the days stand under the period and
 * an event opens in a sheet; on a wide page they stand at the right, and an event opens in their place.
 * It reads the house through the services of the panels (PanelServicesProvider).
 */
export function CalendarPage(props: CalendarPageProps) {
  return (
    <PageFrame>
      <CalendarContent {...props} />
    </PageFrame>
  );
}

function CalendarContent({ haStates, onNavigate }: CalendarPageProps) {
  const { locale, t } = useI18n();
  const wide = usePageFrame()?.layout === 'column';
  const demo = Boolean(usePanelServices()?.houseDemo);
  const inBar = useInNavigationBar('calendar');
  const now = useNow();
  const words = useCalendarWords(now);
  const { today, w } = words;
  const [{ view, hidden }, setPreferences] = useCalendarPagePreferences();
  const [day, setDay] = React.useState(today);
  const range = rangeAround(day);
  const house = useHouseCalendars({ haStates, ...range, today, language: locale });
  const events = house.events.filter((event) => !hidden.includes(event.calendarId));
  const editor = useCalendarEditor({
    house,
    words,
    now,
    hidden,
    onHide: (id, hide) => setPreferences({ hidden: hide ? [...hidden, id] : hidden.filter((other) => other !== id) }),
    onOpenWaste: () => onNavigate(WASTE_ROUTES.sheet),
    onOpenIrrigation: () => onNavigate(FUNCTION_ROUTES.irrigation),
    onSaved: (saved, calendarId) => {
      setDay(saved);
      // What was just written has to be seen.
      if (hidden.includes(calendarId)) setPreferences({ hidden: hidden.filter((other) => other !== calendarId) });
    },
  });
  const { openNew } = editor;
  const list = React.useRef<HTMLDivElement>(null);

  // The days asked for follow the period: the count of today stays the last one read.
  const [todayEvents, setTodayEvents] = React.useState<number | null>(null);
  const counted = !house.loading && range.from <= today && today <= range.to ? eventsOn(events, today).length : null;
  if (counted !== null && counted !== todayEvents) setTodayEvents(counted);

  const choose = (chosen: string) => {
    setDay(chosen);
    if (wide) {
      editor.close();
      return;
    }
    window.requestAnimationFrame(() => {
      const box = list.current;
      const target = box?.querySelector<HTMLElement>(`[data-day="${chosen}"]`);
      if (box && target) box.scrollTo?.({ top: target.offsetTop - box.offsetTop, behavior: 'smooth' });
    });
  };
  const move = (step: number) => {
    setDay(view === 'month' ? shiftMonth(day, step, today) : addDays(day, step * (view === 'week' ? 7 : 1)));
    list.current?.scrollTo?.({ top: 0 });
    if (wide) editor.close();
  };

  const monday = mondayOf(day);
  const sunday = addDays(monday, 6);
  const period =
    view === 'month' ? words.date(day, { month: 'long', year: 'numeric' })
    : view === 'week' ? words.days(monday, sunday, monday.slice(0, 7) === sunday.slice(0, 7) ? 'long' : 'short')
    : words.date(day, { weekday: 'long', day: 'numeric', month: wide ? 'long' : 'short' });

  const shared = { events, calendars: house.calendars, now, words, onOpen: editor.openEvent };
  const days = { events, words, selected: day, onSelect: choose };
  // The days of another month are on their way: their empty rows would say that nothing is planned.
  const waiting = house.loading && eventsOn(events, day).length === 0;
  const rows = waiting ? <GlassSkeleton shape="rows" count={3} label={w('loading')} /> : <DayRows day={day} empty={day === today ? w('freeToday') : undefined} {...shared} />;
  const dayTitle = `${words.dayName(day)}, ${words.dayMonth(day)}`;

  const segments = (
    <GlassSegmented<CalendarPageView>
      ariaLabel={w('view')}
      options={CALENDAR_PAGE_VIEWS.map((value) => ({ value, label: w(value) }))}
      value={view}
      onChange={(next) => setPreferences({ view: next })}
      className="hcal-views"
    />
  );
  const bar = (
    <div className="hcal-period">
      <h2 aria-live="polite">{words.first(period)}</h2>
      {day === today ? null : (
        <GlassButton variant="pill" size="compact" onClick={() => choose(today)}>
          {w('today')}
        </GlassButton>
      )}
      <PageHeaderButton label={w('previous')} icon={<ChevronLeft />} onClick={() => move(-1)} />
      <PageHeaderButton label={w('following')} icon={<ChevronRight />} onClick={() => move(1)} />
      {wide ? segments : null}
    </div>
  );

  const none = !house.loading && house.calendars.length === 0;
  const header = (
    <PageHeader
      title={w('title')}
      detail={wide && todayEvents !== null ? w('todayCount', { count: words.count(todayEvents) }) : undefined}
      // The Demo has no Casa: from there the way back is the Dashboard.
      onBack={inBar ? undefined : () => onNavigate(demo ? '/home' : '/casa')}
      backLabel={demo ? undefined : w('back')}
      tools={
        none ? undefined : (
          <>
            <PageHeaderButton label={w('calendars')} icon={<Layers />} onClick={editor.openCalendars} />
            {openNew ? <PageHeaderButton label={w('newEvent')} icon={<Plus />} onClick={() => openNew(day)} /> : null}
          </>
        )
      }
    />
  );
  if (none) {
    return (
      <div className="page-wrap hcal hcal-page">
        {header}
        <GlassEmpty icon={<CalendarDays size={26} strokeWidth={2} />} tone="app" title={w('none')} note={w('noneText')} />
      </div>
    );
  }
  const failed = <FailedCalendars names={house.failed} words={words} onRetry={house.retry} />;

  if (!wide) {
    return (
      <div className="page-wrap hcal hcal-page">
        {header}
        {segments}
        {failed}
        {bar}
        {view === 'month' ? <MiniMonth {...days} /> : <WeekStrip from={monday} {...days} />}
        {view === 'day' ? (
          <>
            <AllDayChips day={day} events={events} onOpen={editor.openEvent} />
            <div className="hcal-box">
              <HoursGrid days={[day]} hour={58} events={events} now={now} words={words} onOpen={editor.openEvent} />
            </div>
          </>
        ) : (
          <div ref={list} className="hcal-page-list">
            {view === 'month' ? (
              <section className="hcal-day" aria-label={words.fullDay(day)}>
                <h4>
                  <span>{words.dayName(day)}</span>
                  <em>{words.dayMonth(day)}</em>
                </h4>
                {rows}
              </section>
            ) : waiting ? rows : (
              <Agenda from={monday} count={7} keepEmpty selected={day} {...shared} />
            )}
          </div>
        )}
        <GlassSheet isOpen={editor.isOpen} onClose={editor.close} title={editor.title}>
          <div className="hcal">{editor.body}</div>
        </GlassSheet>
      </div>
    );
  }

  return (
    <div className="page-wrap hcal hcal-page is-wide">
      {header}
      {bar}
      {failed}
      <div className="hcal-columns">
        {view === 'month' ? (
          <MonthGrid {...days} />
        ) : view === 'week' ? (
          <div className="hcal-box">
            <WeekHead from={monday} {...days} onOpen={editor.openEvent} />
            <HoursGrid days={daysFrom(monday, 7)} hour={46} events={events} now={now} words={words} onOpen={editor.openEvent} />
          </div>
        ) : (
          <div className="hcal-box">
            <AllDayChips day={day} events={events} onOpen={editor.openEvent} />
            <HoursGrid days={[day]} hour={52} events={events} now={now} words={words} onOpen={editor.openEvent} />
          </div>
        )}
        {editor.isOpen ? (
          <EditorColumn key={editor.kind} editor={editor} backLabel={t('common.back')} />
        ) : (
          <section className="hcal-side" aria-label={view === 'day' ? words.date(day, { month: 'long', year: 'numeric' }) : dayTitle}>
            <div className="hcal-side-head">
              <h2>{words.first(view === 'day' ? words.date(day, { month: 'long', year: 'numeric' }) : dayTitle)}</h2>
            </div>
            {view === 'day' ? <MiniMonth {...days} /> : null}
            <div className="hcal-page-list">{view === 'day' ? <Agenda from={addDays(day, 1)} count={5} selected="" {...shared} /> : rows}</div>
          </section>
        )}
      </div>
    </div>
  );
}

type Editor = ReturnType<typeof useCalendarEditor>;

/** On a wide page: in the place of the days, until ‹ or Esc. */
function EditorColumn({ editor, backLabel }: { editor: Editor; backLabel: string }) {
  const title = React.useRef<HTMLHeadingElement>(null);
  const { close } = editor;
  React.useEffect(() => {
    title.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);
  return (
    <section className="hcal-side" aria-label={editor.title}>
      <div className="hcal-side-head">
        <PageHeaderButton label={backLabel} icon={<ChevronLeft />} onClick={close} />
        <h2 ref={title} tabIndex={-1}>
          {editor.title}
        </h2>
      </div>
      <div className="hcal-page-list">{editor.body}</div>
    </section>
  );
}

export default CalendarPage;

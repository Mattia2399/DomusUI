import React from 'react';
import { CalendarDays } from 'lucide-react';
import { Agenda, FailedCalendars, MiniMonth, NextEvent, rangeAround, useNow, WeekStrip } from '../../../calendar/CalendarPieces';
import { useCalendarWords } from '../../../calendar/calendarWords';
import { useCalendarEditor } from '../../../calendar/useCalendarEditor';
import { useHouseCalendars } from '../../../../hooks/useHouseCalendars';
import { useI18n } from '../../../../i18n/I18nProvider';
import { addDays, eventsOn, nextEvent, rgbOf } from '../../../../services/houseCalendars';
import type { MockEntityStateMap } from '../../../../types/ha';
import { GlassButton } from '../../../ui/GlassButton';
import { GlassEmpty } from '../../../ui/GlassEmpty';
import { GlassSkeleton } from '../../../ui/GlassSkeleton';
import type { PanelEntry, PanelSpec } from '../registry';
import { PanelSurfaceContext } from '../shell/panelSurface';
import { accentOf } from './shared';

/*
 * The calendar (docs/design/calendario/calendario.html, version A): what comes next in large, the week,
 * and the days one under the other. Every calendar of the house, each with its colour; the panel takes
 * the one of the next event. In the window of Stanze the month stands at the left and the days at the right.
 */

export type CalendarPanelInput = {
  /** The entity of the card: what the panel belongs to, and where a new event starts. */
  entityId?: string;
  name: string;
  haStates: MockEntityStateMap;
  onOpenCalendar?: () => void;
  onOpenWaste?: () => void;
  onOpenIrrigation?: () => void;
};

const DAYS = 7;
/** With nothing planned the panel is of the grey of the app, not of a calendar. */
const NEUTRAL = '#8e8e93';

function useCalendarSpec({ entityId, name, haStates, onOpenCalendar, onOpenWaste, onOpenIrrigation }: CalendarPanelInput): PanelSpec {
  const { locale } = useI18n();
  const now = useNow();
  const words = useCalendarWords(now);
  const { today, w } = words;
  const wide = React.useContext(PanelSurfaceContext) === 'dialog';
  const [day, setDay] = React.useState(today);
  const range = rangeAround(today);
  const month = addDays(today, 31);
  const house = useHouseCalendars({ haStates, from: range.from, to: range.to > month ? range.to : month, today, language: locale });
  const editor = useCalendarEditor({ house, words, now, preferred: entityId, onOpenWaste, onOpenIrrigation, onSaved: setDay });
  const list = React.useRef<HTMLDivElement>(null);
  const next = nextEvent(house.events, now);
  const view = { events: house.events, calendars: house.calendars, now, words, onOpen: editor.openEvent };
  const { openNew } = editor;

  const choose = (chosen: string) => {
    setDay(chosen);
    // The list goes to that day, already there or drawn by this choice.
    window.requestAnimationFrame(() => {
      const box = list.current;
      const target = box?.querySelector<HTMLElement>(`[data-day="${chosen}"]`);
      if (box && target) box.scrollTo?.({ top: target.offsetTop - box.offsetTop, behavior: 'smooth' });
    });
  };

  const waiting = house.loading && house.events.length === 0;
  const agenda = waiting ? (
    <GlassSkeleton shape="rows" count={4} label={w('loading')} />
  ) : (
    <Agenda from={wide ? day : today} count={DAYS} selected={day} {...view} />
  );
  const failed = <FailedCalendars names={house.failed} words={words} onRetry={house.retry} />;
  const hero = next ? <NextEvent event={next} words={words} onOpen={editor.openEvent} /> : null;
  const toPage = onOpenCalendar ? (
    <GlassButton variant="soft" onClick={onOpenCalendar}>
      {w('open')}
    </GlassButton>
  ) : null;
  const empty = !house.loading && house.calendars.length === 0;

  return {
    owner: entityId ?? name,
    name: w('title'),
    status: waiting ? w('loading') : w('todayCount', { count: words.count(eventsOn(house.events, today).length) }),
    accent: accentOf(rgbOf(next?.color ?? NEUTRAL)),
    tint: Boolean(next),
    heroKind: 'data',
    hero: null,
    noRow: true,
    page: editor.isOpen ? { title: editor.title, onBack: editor.close, content: <div className="hcal">{editor.body}</div> } : undefined,
    free: empty ? (
      <GlassEmpty icon={<CalendarDays size={26} strokeWidth={2} />} tone="app" title={w('none')} note={w('noneText')} />
    ) : wide ? (
      <div className="hcal hcal-panel is-window">
        <div className="hcal-panel-side">
          {failed}
          {hero}
          <MiniMonth events={house.events} words={words} selected={day} onSelect={choose} />
          {toPage}
        </div>
        <div ref={list} className="hcal-panel-list">
          {agenda}
        </div>
      </div>
    ) : (
      <div className="hcal hcal-panel">
        {failed}
        {hero}
        <WeekStrip from={today} events={house.events} words={words} selected={day} onSelect={choose} />
        <div ref={list} className="hcal-panel-list">
          {agenda}
        </div>
        {toPage}
      </div>
    ),
    action: openNew && !editor.isOpen ? { kind: 'add', label: w('newEvent'), onPress: () => openNew(day < today ? today : day) } : undefined,
  };
}

export const calendarEntry: PanelEntry<CalendarPanelInput> = { useSpec: useCalendarSpec };

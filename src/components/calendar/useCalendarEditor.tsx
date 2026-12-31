import React from 'react';
import type { HouseCalendars } from '../../hooks/useHouseCalendars';
import { useCan } from '../../security/AccessControlProvider';
import {
  addDays,
  CALENDAR_COLORS,
  checkCalendarForm,
  daysBetween,
  draftOfForm,
  formOfEvent,
  newCalendarForm,
  type CalendarForm,
  type CalendarFormProblem,
  type HouseCalendar,
  type HouseEvent,
} from '../../services/houseCalendars';
import { usePanelServices } from '../devices/panels/panelServicesContext';
import { GlassButton } from '../ui/GlassButton';
import { GlassSwatches } from '../ui/GlassSwatches';
import { GlassSwitch } from '../ui/GlassSwitch';
import { saveCalendarColor } from './calendarColorStore';
import type { CalendarWords } from './calendarWords';
import './calendar.css';

/*
 * What opens over the calendar: an event, the form of a new one, the list of the calendars. The same in
 * the panel, in the sheet of a phone and in the column of the page.
 */

type Open =
  | { kind: 'event'; key: string }
  | { kind: 'form'; form: CalendarForm; problem?: CalendarFormProblem; failed?: boolean }
  | { kind: 'calendars' };

export type CalendarEditorOptions = {
  house: HouseCalendars;
  words: CalendarWords;
  now: Date;
  /** The calendar a new event starts in, when it can take one. */
  preferred?: string;
  /** Calendars off on this device: only the page has them. */
  hidden?: readonly string[];
  onHide?: (id: string, hide: boolean) => void;
  onOpenWaste?: () => void;
  onOpenIrrigation?: () => void;
  /** An event was saved on this day, in this calendar. */
  onSaved?: (day: string, calendarId: string) => void;
};

export function useCalendarEditor({ house, words, now, preferred, hidden = [], onHide, onOpenWaste, onOpenIrrigation, onSaved }: CalendarEditorOptions) {
  const { w } = words;
  const [open, setOpen] = React.useState<Open | null>(null);
  const writable = house.calendars.filter((calendar) => calendar.canCreate);
  const event = open?.kind === 'event' ? house.events.find((entry) => entry.key === open.key) : undefined;
  // What was open may have gone: deleted here or somewhere else.
  const shown = open?.kind === 'event' && !event ? null : open;
  const close = React.useCallback(() => setOpen(null), []);

  const save = async (form: CalendarForm) => {
    const problem = checkCalendarForm(form);
    if (problem) {
      setOpen({ kind: 'form', form, problem });
      return;
    }
    const draft = draftOfForm(form);
    const saved = form.uid ? await house.update(form.entityId, form.uid, draft) : await house.create(form.entityId, draft);
    if (!saved) {
      setOpen({ kind: 'form', form, failed: true });
      return;
    }
    setOpen(null);
    onSaved?.(form.day, form.entityId);
  };

  const title = !shown ? '' : shown.kind === 'event' ? w('event') : shown.kind === 'calendars' ? w('calendars') : shown.form.uid ? w('editEvent') : w('newEvent');
  const body = !shown ? null : shown.kind === 'event' && event ? (
    <EventDetail
      key={event.key}
      event={event}
      calendar={house.calendars.find((calendar) => calendar.id === event.calendarId)}
      words={words}
      busy={house.busy}
      onEdit={() => setOpen({ kind: 'form', form: formOfEvent(event) })}
      onRemove={() => house.remove(event.entityId, event.uid)}
      onOpenFunction={event.kind === 'waste' ? onOpenWaste : event.kind === 'irrigation' ? onOpenIrrigation : undefined}
    />
  ) : shown.kind === 'form' ? (
    <EventForm
      form={shown.form}
      problem={shown.problem}
      failed={shown.failed}
      calendars={writable}
      words={words}
      busy={house.busy}
      onChange={(form) => setOpen({ kind: 'form', form })}
      onSave={() => void save(shown.form)}
    />
  ) : (
    <CalendarList calendars={house.calendars} hidden={hidden} words={words} onHide={onHide} />
  );

  return {
    isOpen: shown !== null,
    /** Changes with what is shown: to start again from the top. */
    kind: shown?.kind,
    title,
    body,
    close,
    openEvent: React.useCallback((entry: HouseEvent) => setOpen({ kind: 'event', key: entry.key }), []),
    openCalendars: React.useCallback(() => setOpen({ kind: 'calendars' }), []),
    /** Without a calendar that takes events there is no "+". */
    openNew: writable.length
      ? (day: string) => setOpen({ kind: 'form', form: newCalendarForm((writable.find((calendar) => calendar.id === preferred) ?? writable[0]).id, day, now) })
      : undefined,
  };
}

const tint = (color: string | undefined) => ({ '--event': color }) as React.CSSProperties;

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="hcal-fact">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function EventDetail({ event, calendar, words, busy, onEdit, onRemove, onOpenFunction }: {
  event: HouseEvent;
  calendar?: HouseCalendar;
  words: CalendarWords;
  busy: boolean;
  onEdit: () => void;
  onRemove: () => Promise<boolean>;
  onOpenFunction?: () => void;
}) {
  const { w } = words;
  const [sure, setSure] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const note =
    event.kind === 'waste' ? w('wasteNote')
    : event.kind === 'irrigation' ? w('irrigationNote')
    : event.canUpdate || event.canDelete ? null
    : event.recurring ? w('recurringNote')
    : w('readOnlyNote');
  const remove = () => {
    if (!sure) {
      setSure(true);
      return;
    }
    setFailed(false);
    void onRemove().then((removed) => {
      if (!removed) {
        setSure(false);
        setFailed(true);
      }
    });
  };
  return (
    <div className="hcal-detail" style={tint(event.color)}>
      <h4>{event.title}</h4>
      <dl className="hcal-group">
        <Fact label={w('when')}>{words.first(event.lastDay > event.firstDay ? `${words.dayMonth(event.firstDay)} – ${words.dayMonth(event.lastDay)}` : words.fullDay(event.firstDay))}</Fact>
        <Fact label={w('time')}>{words.hours(event)}</Fact>
        {event.location ? <Fact label={w('place')}>{event.location}</Fact> : null}
        {event.description ? <Fact label={w('notes')}>{event.description}</Fact> : null}
        {calendar ? (
          <Fact label={w('calendar')}>
            <i className="hcal-dot" aria-hidden="true" />
            {words.nameOf(calendar)}
          </Fact>
        ) : null}
      </dl>
      {event.canUpdate || event.canDelete ? (
        <div className="hcal-actions">
          {event.canUpdate ? (
            <GlassButton variant="soft" disabled={busy} onClick={onEdit}>
              {w('edit')}
            </GlassButton>
          ) : null}
          {event.canDelete ? (
            <GlassButton variant={sure ? 'destructive' : 'soft'} className={sure ? undefined : 'is-danger'} disabled={busy} onClick={remove}>
              {w(sure ? 'removeSure' : 'remove')}
            </GlassButton>
          ) : null}
        </div>
      ) : null}
      {onOpenFunction ? (
        <GlassButton variant="soft" onClick={onOpenFunction}>
          {w(event.kind === 'waste' ? 'openWaste' : 'openIrrigation')}
        </GlassButton>
      ) : null}
      {failed ? <p className="hcal-note is-error" role="alert">{w('removeFailed')}</p> : null}
      {note ? <p className="hcal-note">{note}</p> : null}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="hcal-fact">
      <span>{label}</span>
      {children}
    </label>
  );
}

function EventForm({ form, problem, failed, calendars, words, busy, onChange, onSave }: {
  form: CalendarForm;
  problem?: CalendarFormProblem;
  failed?: boolean;
  calendars: readonly HouseCalendar[];
  words: CalendarWords;
  busy: boolean;
  onChange: (form: CalendarForm) => void;
  onSave: () => void;
}) {
  const { w } = words;
  const set = (change: Partial<CalendarForm>) => onChange({ ...form, ...change });
  // The first day moves the last one with it: an event of three days stays of three days.
  const moveDay = (day: string) => set({ day, lastDay: day && form.day ? addDays(day, Math.max(0, daysBetween(form.day, form.lastDay))) : day });
  const many = form.allDay || form.lastDay !== form.day;
  const wrong = problem ? w(problem === 'title' ? 'problemTitle' : problem === 'day' ? 'problemDay' : 'problemEnd') : failed ? w('saveFailed') : null;
  return (
    <form
      className="hcal-detail"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <input className="hcal-title" type="text" maxLength={200} aria-label={w('formTitle')} aria-invalid={problem === 'title' || undefined} placeholder={w('formTitle')} value={form.title} onChange={(event) => set({ title: event.target.value })} />
      {/* An event stays in its calendar: Home Assistant cannot move it. */}
      {!form.uid && calendars.length > 1 ? (
        <div className="hcal-choices" role="radiogroup" aria-label={w('calendar')}>
          {calendars.map((calendar) => (
            <button key={calendar.id} type="button" role="radio" aria-checked={calendar.id === form.entityId} style={tint(calendar.color)} onClick={() => set({ entityId: calendar.id })}>
              <i className="hcal-dot" aria-hidden="true" />
              {words.nameOf(calendar)}
            </button>
          ))}
        </div>
      ) : null}
      <div className="hcal-group">
        <div className="hcal-fact">
          <span>{w('allDay')}</span>
          <GlassSwitch label={w('allDay')} checked={form.allDay} onChange={(allDay) => set({ allDay, lastDay: allDay ? form.lastDay : form.day })} />
        </div>
        <Field label={w(many ? 'formFirst' : 'formDay')}>
          <input type="date" value={form.day} onChange={(event) => moveDay(event.target.value)} />
        </Field>
        {form.allDay ? null : (
          <Field label={w('formFrom')}>
            <input type="time" value={form.from} onChange={(event) => set({ from: event.target.value })} />
          </Field>
        )}
        {many ? (
          <Field label={w('formLast')}>
            <input type="date" min={form.day} value={form.lastDay} onChange={(event) => set({ lastDay: event.target.value })} />
          </Field>
        ) : null}
        {form.allDay ? null : (
          <Field label={w('formTo')}>
            <input type="time" value={form.to} onChange={(event) => set({ to: event.target.value })} />
          </Field>
        )}
        <Field label={w('place')}>
          <input type="text" maxLength={200} placeholder={w('optional')} value={form.location} onChange={(event) => set({ location: event.target.value })} />
        </Field>
        <Field label={w('notes')}>
          <input type="text" maxLength={2000} placeholder={w('optional')} value={form.notes} onChange={(event) => set({ notes: event.target.value })} />
        </Field>
      </div>
      {wrong ? <p className="hcal-note is-error" role="alert">{wrong}</p> : null}
      <GlassButton variant="filled" type="submit" pending={busy}>
        {w('save')}
      </GlassButton>
    </form>
  );
}

function CalendarList({ calendars, hidden, words, onHide }: { calendars: readonly HouseCalendar[]; hidden: readonly string[]; words: CalendarWords; onHide?: (id: string, hide: boolean) => void }) {
  const { w } = words;
  const services = usePanelServices();
  // The colour is saved in the registry of Home Assistant: for who manages the house.
  const canColor = useCan('house.manage');
  const [coloring, setColoring] = React.useState<string | null>(null);
  const [failed, setFailed] = React.useState(false);
  const choose = (id: string, color: string) => {
    setFailed(false);
    void saveCalendarColor(services?.houseDemo ? undefined : services?.callApi, id, color).then((saved) => setFailed(!saved));
  };
  return (
    <div className="hcal-detail">
      <div className="hcal-group">
        {calendars.map((calendar) => {
          const name = words.nameOf(calendar);
          const own = canColor && calendar.kind === 'calendar';
          return (
            <React.Fragment key={calendar.id}>
              <div className="hcal-fact" style={tint(calendar.color)}>
                {own ? (
                  <button type="button" className="hcal-color" aria-label={w('colorOf', { name })} aria-expanded={coloring === calendar.id} onClick={() => setColoring((current) => (current === calendar.id ? null : calendar.id))}>
                    <i className="hcal-dot" aria-hidden="true" />
                  </button>
                ) : (
                  <span className="hcal-color">
                    <i className="hcal-dot" aria-hidden="true" />
                  </span>
                )}
                <b>{name}</b>
                <GlassSwitch label={name} checked={!hidden.includes(calendar.id)} onChange={(on) => onHide?.(calendar.id, !on)} />
              </div>
              {own && coloring === calendar.id ? (
                <GlassSwatches
                  nowrap
                  className="hcal-swatches"
                  ariaLabel={w('colorOf', { name })}
                  swatches={CALENDAR_COLORS.map((color, index) => ({ value: color, color, label: w('colorNumber', { n: index + 1 }) }))}
                  value={calendar.color}
                  onChange={(color) => choose(calendar.id, color)}
                />
              ) : null}
            </React.Fragment>
          );
        })}
      </div>
      {failed ? <p className="hcal-note is-error" role="alert">{w('colorFailed')}</p> : null}
      <p className="hcal-note">{[w('calendarsNote'), canColor ? w('colorNote') : null].filter(Boolean).join(' ')}</p>
    </div>
  );
}

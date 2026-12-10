import React, { useMemo, useState } from 'react';
import { BellRing, CalendarDays, Clock3, Plus, Users } from 'lucide-react';
import { useI18n } from '../../../i18n/I18nProvider';
import { personRecipientCopy } from '../../../i18n/personRecipientTranslations';
import { usePersonRecipients } from '../../../components/people/usePersonRecipients';
import { GlassButton } from '../../../components/ui/GlassButton';
import { GlassDatePicker } from '../../../components/ui/GlassDatePicker';
import { GlassList } from '../../../components/ui/GlassList';
import { GlassChoiceRows, GlassListRow } from '../../../components/ui/GlassListRow';
import { GlassLoader } from '../../../components/ui/GlassLoader';
import { GlassSegmented } from '../../../components/ui/GlassSegmented';
import { GlassSheet } from '../../../components/ui/GlassSheet';
import { GlassSkeleton } from '../../../components/ui/GlassSkeleton';
import { GlassSwitch } from '../../../components/ui/GlassSwitch';
import { GlassTimePicker } from '../../../components/ui/GlassTimePicker';
import { GlassWeekStrip } from '../../../components/ui/GlassWeekStrip';
import { resolveWasteTypeIcon } from '../../../components/waste/wasteTypeIcons';
import type { MockEntityStateMap } from '../../../types/ha';
import type { WasteCollectionCallApi, WasteCollectionDocument, WasteException, WasteNotificationResult } from '../../../services/wasteCollectionClient';
import type { WasteCollectionState, WasteSaveOutcome } from './useWasteCollection';
import { wasteLook } from './WasteSheet';
import { WasteTypeSheet, type WasteTypeDraft } from './WasteTypeSheet';
import { FunctionResetSection } from '../../../components/functionReset/FunctionResetSection';
import {
  calendarSources,
  createWasteId,
  hasActiveCalendar,
  itemsByDay,
  localIso,
  newRule,
  newType,
  reminderHasRecipients,
  rulesOfType,
  sortedExceptions,
  weekFrom,
  withCalendar,
  withException,
  withoutException,
  withoutSource,
  withoutType,
  withSource,
  withType,
} from './wasteModel';
import './waste.css';

const PersonRecipientList = React.lazy(() =>
  import('../../../components/people/PersonRecipientList').then((module) => ({ default: module.PersonRecipientList })),
);

const MAX_RECIPIENTS = 32;

type Sheet = 'calendars' | 'time' | 'people' | 'legacy' | null;
type Feedback = WasteSaveOutcome | 'required' | 'sent' | 'partial' | 'nobody' | 'testFailed' | null;

function friendlyName(entityId: string, states: MockEntityStateMap) {
  const name = states[entityId]?.rawAttributes?.friendly_name;
  return typeof name === 'string' && name.trim() ? name.trim() : entityId;
}

export type WasteCalendarPageProps = {
  waste: WasteCollectionState;
  connected: boolean;
  canManage: boolean;
  haStates: MockEntityStateMap;
  callApi?: WasteCollectionCallApi;
  now?: Date;
  /** «Ricomincia da zero» is done: back to Casa. */
  onReset?: () => void;
};

/**
 * Raccolta rifiuti, the configuration of Rifiuti (casa.html, wsub): the week, the kinds with their days,
 * the calendars of Home Assistant, the exceptions and the reminder. Every change is saved at once
 * (useWasteCollection); the content of a SubPage of Casa.
 */
export function WasteCalendarPage({ waste, connected, canManage, haStates, callApi, now = new Date(), onReset }: WasteCalendarPageProps) {
  const { t, locale } = useI18n();
  const peopleCopy = useMemo(() => personRecipientCopy(locale), [locale]);
  const { document, preview, status } = waste;
  const [typeDraft, setTypeDraft] = useState<WasteTypeDraft | null>(null);
  const [exceptionDraft, setExceptionDraft] = useState<{ exception: WasteException; isNew: boolean } | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [time, setTime] = useState('20:00');
  const [legacyPeople, setLegacyPeople] = useState<string[]>([]);
  /** "La sera prima" on the screen only, until a person is chosen (as the alerts of Sicurezza). */
  const [waitingToStart, setWaitingToStart] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [testing, setTesting] = useState(false);

  const recipientsApi = React.useCallback(
    <T,>(message: Record<string, unknown>, options?: { reportError?: boolean; throwOnError?: boolean }): Promise<T | null> =>
      callApi ? (callApi(message, options) as Promise<T | null>) : Promise.resolve(null),
    [callApi],
  );
  const people = usePersonRecipients(callApi ? recipientsApi : undefined);

  const calendarEntities = useMemo(
    () => Object.keys(haStates).filter((entityId) => entityId.startsWith('calendar.') && entityId !== 'calendar.domus_ui').sort((a, b) => friendlyName(a, haStates).localeCompare(friendlyName(b, haStates))),
    [haStates],
  );

  if (!connected || !callApi) {
    return (
      <GlassList>
        <GlassListRow title={t('waste.home.offline')} muted />
      </GlassList>
    );
  }
  if (status === 'loading' || (!document && status !== 'error')) {
    return <GlassSkeleton shape="rows" label={t('waste.home.loading')} />;
  }
  if (status === 'error' || !document) {
    return (
      <GlassList>
        <GlassListRow title={t('waste.home.error')} action={{ label: t('waste.home.retry'), onPress: () => void waste.load() }} />
      </GlassList>
    );
  }

  const busy = waste.saving || testing;
  const blocked = !canManage || busy;
  const commit = async (next: WasteCollectionDocument) => {
    if (!canManage) return false;
    setFeedback(null);
    const outcome = await waste.save(next);
    if (outcome !== 'saved') setFeedback(outcome);
    return outcome === 'saved';
  };

  /* ---------- the week ---------- */
  const days = itemsByDay(preview);
  const week = weekFrom(now);
  const dayName = (date: Date) => new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric' }).format(date);
  const shortDate = (iso: string) => {
    const text = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${iso}T12:00:00`));
    return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
  };
  const longDate = (iso: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${iso}T12:00:00`));

  /* ---------- the kinds ---------- */
  const weekdayLong = (day: string) =>
    new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(new Date(2024, 0, 1 + ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].indexOf(day)));
  const listOf = (names: string[]) => {
    try {
      return new Intl.ListFormat(locale, { type: 'conjunction' }).format(names);
    } catch {
      return names.join(', ');
    }
  };
  const scheduleOf = (typeId: string) => {
    const rules = rulesOfType(document, typeId).map(({ rule }) => rule);
    if (!rules.length) return hasActiveCalendar(document) ? t('waste.edit.fromCalendar') : t('waste.edit.noDays');
    return rules
      .map((rule) => {
        const names = listOf(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].filter((day) => rule.weekdays.includes(day)).map(weekdayLong));
        const capitalized = names.charAt(0).toLocaleUpperCase(locale) + names.slice(1);
        const parts = [rule.intervalWeeks > 1 ? t('waste.edit.everyWeeks', { days: capitalized, count: rule.intervalWeeks }) : t('waste.edit.everyWeek', { days: capitalized })];
        if (rule.startDate && rule.endDate) parts.push(t('waste.edit.period', { from: shortDate(rule.startDate), to: shortDate(rule.endDate) }));
        else if (rule.startDate) parts.push(t('waste.edit.periodFrom', { from: shortDate(rule.startDate) }));
        else if (rule.endDate) parts.push(t('waste.edit.periodTo', { to: shortDate(rule.endDate) }));
        if (!rule.enabled) parts.push(t('waste.edit.paused'));
        return parts.join(' · ');
      })
      .join(' · ');
  };
  const openType = (typeId: string | null) => {
    if (!canManage) return;
    if (typeId === null) {
      const type = newType(document, '');
      setTypeDraft({ type, rules: [{ sourceId: '', rule: newRule(type.id) }], isNew: true });
      return;
    }
    const type = document.wasteTypes.find((item) => item.id === typeId);
    if (!type) return;
    const rules = rulesOfType(document, typeId);
    setTypeDraft({ type, rules: rules.length ? rules : [{ sourceId: '', rule: newRule(type.id) }], isNew: false });
  };

  /* ---------- the calendars ---------- */
  const calendars = calendarSources(document);
  const usedCalendars = new Set(calendars.flatMap((source) => source.entityIds));
  const freeCalendars = calendarEntities.filter((entityId) => !usedCalendars.has(entityId));

  /* ---------- the exceptions ---------- */
  const typeName = (typeId: string) => document.wasteTypes.find((item) => item.id === typeId)?.name ?? typeId;
  const openException = (exception: WasteException | null) => {
    if (!canManage || !document.wasteTypes.length) return;
    setExceptionDraft(
      exception
        ? { exception, isNew: false }
        : { exception: { id: createWasteId('exception'), date: localIso(new Date(now.getTime() + 86_400_000)), wasteTypeId: document.wasteTypes[0].id, action: 'skip' }, isNew: true },
    );
  };

  /* ---------- the reminder ---------- */
  const notifications = document.notifications;
  const legacy = notifications.mode === 'legacy';
  const reminderOn = notifications.enabled || waitingToStart;
  const count = notifications.recipients.length;
  const openPeople = () => {
    setSheet(legacy ? 'legacy' : 'people');
    setLegacyPeople([]);
    void people.load();
  };
  const setReminder = async (enabled: boolean) => {
    if (!enabled) {
      setWaitingToStart(false);
      if (notifications.enabled) await commit({ ...document, notifications: { ...notifications, enabled: false } });
      return;
    }
    if (reminderHasRecipients(document)) {
      await commit({ ...document, notifications: { ...notifications, enabled: true } });
      return;
    }
    // The Core accepts the reminder on only with a person: it waits on the screen and the people open.
    setWaitingToStart(true);
    openPeople();
  };
  const setRecipients = async (recipients: string[]) => {
    const enabled = recipients.length > 0 && (notifications.enabled || waitingToStart);
    if (!recipients.length && notifications.enabled) {
      // The Core refuses the reminder on without people: the last one stays, and the page says why.
      setFeedback('required');
      return;
    }
    if (await commit({ ...document, notifications: { ...notifications, recipients, enabled } })) {
      if (enabled) setWaitingToStart(false);
    }
  };
  const convert = async () => {
    if (!legacyPeople.length) return;
    if (await commit({ ...document, notifications: { ...notifications, mode: 'recipients', recipients: legacyPeople } })) setSheet(null);
  };
  const testResult = (result: WasteNotificationResult | null): Feedback => {
    if (!result) return 'testFailed';
    if (result.mode === 'legacy') return result.failed.length ? 'partial' : 'sent';
    return result.status === 'delivered' ? 'sent' : result.status === 'partial' ? 'partial' : result.status === 'skipped' ? 'nobody' : 'testFailed';
  };
  const test = async () => {
    setTesting(true);
    setFeedback(null);
    setFeedback(testResult(await waste.test()));
    setTesting(false);
  };

  const feedbackText =
    feedback === 'failed' ? t('waste.edit.saveError')
      : feedback === 'required' ? t('waste.recipients.required')
      : feedback === 'conflict' ? t('waste.edit.conflict')
        : feedback === 'sent' ? t('waste.notifications.testSent')
          : feedback === 'partial' ? t('waste.notifications.testPartial')
            : feedback === 'nobody' ? t('waste.notifications.testNobody')
              : feedback === 'testFailed' ? t('waste.notifications.testFailed')
                : null;

  return (
    <div className="waste-page" data-testid="waste-calendar">
      <GlassWeekStrip
        days={week}
        dotsByDay={new Map(week.map((day) => [day.iso, (days.get(day.iso) ?? []).map((item) => ({ key: item.key, color: wasteLook(document.wasteTypes, item.typeId).color }))]))}
        locale={locale}
        ariaLabel={t('waste.home.week')}
        dayDescription={(day) => `${dayName(day.date)}: ${(days.get(day.iso) ?? []).length ? listOf((days.get(day.iso) ?? []).map((item) => item.name)) : t('waste.home.dayNone')}`}
      />
      {preview?.warnings.length ? <p className="waste-note" role="status">{t('waste.edit.previewWarning')}</p> : null}
      {!canManage ? <p className="waste-note">{t('waste.edit.readOnly')}</p> : null}

      <GlassList caption={t('waste.edit.types')} ariaLabel={t('waste.edit.types')}>
        {document.wasteTypes.map((type) => {
          const Icon = resolveWasteTypeIcon(type.icon);
          return (
            <GlassListRow
              key={type.id}
              title={type.name}
              note={scheduleOf(type.id)}
              icon={<Icon size={17} strokeWidth={2.2} />}
              iconShape="square"
              iconColor={type.color}
              opens={canManage}
              onPress={canManage ? () => openType(type.id) : undefined}
            />
          );
        })}
        {canManage ? <GlassListRow command title={t('waste.edit.addType')} icon={<Plus size={17} strokeWidth={2.4} />} iconShape="square" disabled={busy} onPress={() => openType(null)} /> : null}
      </GlassList>

      <GlassList caption={t('waste.edit.calendars')} ariaLabel={t('waste.edit.calendars')} footer={t('waste.edit.calendarsNote')}>
        {calendars.map((source) => {
          const entityId = source.entityIds[0] ?? '';
          const name = friendlyName(entityId, haStates);
          return (
            <GlassListRow
              key={source.id}
              title={name}
              note={haStates[entityId] ? source.entityIds.join(', ') : t('waste.edit.calendarMissing')}
              icon={<CalendarDays size={17} strokeWidth={2.2} />}
              iconShape="square"
              tone="waste"
              trailing={<GlassSwitch checked={source.enabled} label={t('waste.edit.useCalendar', { name })} disabled={blocked} onChange={(enabled) => void commit(withSource(document, source.id, { enabled }))} />}
            />
          );
        })}
        {canManage && (calendars.length || freeCalendars.length) ? (
          <GlassListRow command title={calendars.length ? t('waste.edit.calendarChoose') : t('waste.edit.addCalendar')} icon={<Plus size={17} strokeWidth={2.4} />} iconShape="square" disabled={busy} onPress={() => setSheet('calendars')} />
        ) : null}
        {!calendars.length && !freeCalendars.length ? <GlassListRow title={t('waste.edit.noCalendars')} muted /> : null}
      </GlassList>

      <GlassList caption={t('waste.edit.exceptions')} ariaLabel={t('waste.edit.exceptions')} footer={t('waste.edit.exceptionsNote')}>
        {sortedExceptions(document).map((exception) => {
          const { color, Icon } = wasteLook(document.wasteTypes, exception.wasteTypeId);
          return (
            <GlassListRow
              key={exception.id}
              title={shortDate(exception.date)}
              note={t(exception.action === 'skip' ? 'waste.edit.exceptionSkip' : 'waste.edit.exceptionAdd', { type: typeName(exception.wasteTypeId) })}
              icon={<Icon size={17} strokeWidth={2.2} />}
              iconShape="square"
              iconColor={color}
              opens={canManage}
              onPress={canManage ? () => openException(exception) : undefined}
            />
          );
        })}
        {canManage && document.wasteTypes.length ? <GlassListRow command title={t('waste.edit.addException')} icon={<Plus size={17} strokeWidth={2.4} />} iconShape="square" disabled={busy} onPress={() => openException(null)} /> : null}
      </GlassList>

      <GlassList caption={t('waste.edit.reminders')} ariaLabel={t('waste.edit.reminders')} footer={feedbackText ? <span role="status">{feedbackText}</span> : waitingToStart && !reminderHasRecipients(document) ? t('waste.edit.needsPerson') : t('waste.edit.autosave')}>
        <GlassListRow
          title={t('waste.edit.reminderEve')}
          note={t('waste.edit.reminderEveNote')}
          icon={<BellRing size={17} strokeWidth={2.2} />}
          iconShape="square"
          tone="danger"
          trailing={<GlassSwitch checked={reminderOn} label={t('waste.edit.reminderEve')} pending={waste.saving} disabled={blocked} onChange={(enabled) => void setReminder(enabled)} />}
        />
        {reminderOn ? (
          <>
            <GlassListRow
              title={t('waste.edit.time')}
              icon={<Clock3 size={17} strokeWidth={2.2} />}
              iconShape="square"
              tone="casa"
              value={notifications.time}
              opens
              disabled={blocked}
              onPress={() => {
                setTime(notifications.time);
                setSheet('time');
              }}
            />
            <GlassListRow
              title={t('waste.edit.recipients')}
              icon={<Users size={17} strokeWidth={2.2} />}
              iconShape="square"
              tone="accent"
              value={legacy ? (notifications.legacyTargetCount === 1 ? t('waste.edit.legacyValueOne') : t('waste.edit.legacyValue', { count: notifications.legacyTargetCount })) : count === 0 ? t('waste.edit.recipientsNone') : count === 1 ? peopleCopy('summary.one') : peopleCopy('summary.many', { count })}
              opens
              disabled={blocked}
              onPress={openPeople}
            />
            <GlassListRow
              command
              title={t('waste.edit.test')}
              note={reminderHasRecipients(document) ? undefined : t('waste.edit.testNeedsPeople')}
              value={testing ? <GlassLoader size="sm" /> : undefined}
              disabled={blocked || !reminderHasRecipients(document) || !notifications.enabled}
              onPress={() => void test()}
            />
          </>
        ) : null}
      </GlassList>

      {canManage ? <FunctionResetSection fn="waste" callApi={callApi} onReset={() => { void waste.load(); onReset?.(); }} /> : null}

      <WasteTypeSheet
        draft={typeDraft}
        showAliases={calendars.length > 0}
        daysOptional={hasActiveCalendar(document)}
        busy={busy}
        onChange={setTypeDraft}
        onClose={() => setTypeDraft(null)}
        onSave={(draft) => {
          void commit(withType(document, draft.type, draft.rules, t('waste.sources.fixed'))).then((done) => done && setTypeDraft(null));
        }}
        onDelete={(draft) => {
          void commit(withoutType(document, draft.type.id)).then((done) => done && setTypeDraft(null));
        }}
      />

      <GlassSheet
        isOpen={exceptionDraft !== null}
        onClose={() => setExceptionDraft(null)}
        fn="waste"
        title={exceptionDraft?.isNew ? t('waste.edit.exceptionNew') : t('waste.edit.exceptionTitle')}
        detail={exceptionDraft ? longDate(exceptionDraft.exception.date) : undefined}
        action={
          exceptionDraft
            ? {
                label: exceptionDraft.isNew ? t('waste.type.add') : t('waste.edit.done'),
                disabled: busy,
                onPress: () => void commit(withException(document, exceptionDraft.exception)).then((done) => done && setExceptionDraft(null)),
              }
            : undefined
        }
      >
        {exceptionDraft ? (
          <div className="waste-editor" data-testid="waste-exception-sheet">
            <section className="waste-editor-section">
              <span className="waste-cap">{t('waste.edit.exceptionDay')}</span>
              <GlassDatePicker
                label={t('waste.edit.exceptionDay')}
                value={exceptionDraft.exception.date}
                today={localIso(now)}
                locale={locale}
                previousLabel={t('waste.edit.previousMonth')}
                nextLabel={t('waste.edit.nextMonth')}
                onChange={(date) => setExceptionDraft({ ...exceptionDraft, exception: { ...exceptionDraft.exception, date } })}
              />
            </section>
            <section className="waste-editor-section">
              <span className="waste-cap">{t('waste.edit.exceptionWhat')}</span>
              <GlassSegmented
                ariaLabel={t('waste.edit.exceptionWhat')}
                value={exceptionDraft.exception.action}
                onChange={(action) => setExceptionDraft({ ...exceptionDraft, exception: { ...exceptionDraft.exception, action } })}
                options={[
                  { value: 'skip', label: t('waste.exceptions.action.skip') },
                  { value: 'add', label: t('waste.exceptions.action.add') },
                ]}
              />
            </section>
            <section className="waste-editor-section">
              <span className="waste-cap">{t('waste.edit.exceptionType')}</span>
              <GlassChoiceRows
                ariaLabel={t('waste.edit.exceptionType')}
                value={exceptionDraft.exception.wasteTypeId}
                onChange={(wasteTypeId) => setExceptionDraft({ ...exceptionDraft, exception: { ...exceptionDraft.exception, wasteTypeId } })}
                options={document.wasteTypes.map((type) => {
                  const Icon = resolveWasteTypeIcon(type.icon);
                  return { value: type.id, label: type.name, icon: <Icon size={17} strokeWidth={2.2} /> };
                })}
              />
            </section>
            {!exceptionDraft.isNew ? (
              <GlassButton
                variant="text"
                className="waste-editor-delete"
                disabled={busy}
                onClick={() => void commit(withoutException(document, exceptionDraft.exception.id)).then((done) => done && setExceptionDraft(null))}
              >
                {t('waste.edit.exceptionDelete')}
              </GlassButton>
            ) : null}
          </div>
        ) : (
          <span />
        )}
      </GlassSheet>

      <GlassSheet isOpen={sheet === 'calendars'} onClose={() => setSheet(null)} fn="waste" title={t('waste.edit.calendars')}>
        <div className="waste-editor">
          {calendars.length ? (
            <GlassList ariaLabel={t('waste.edit.calendars')}>
              {calendars.map((source) => (
                <GlassListRow
                  key={source.id}
                  title={friendlyName(source.entityIds[0] ?? '', haStates)}
                  note={source.entityIds.join(', ')}
                  icon={<CalendarDays size={17} strokeWidth={2.2} />}
                  iconShape="square"
                  tone="waste"
                  action={{ label: t('waste.common.remove'), ariaLabel: t('waste.edit.calendarRemove'), onPress: () => void commit(withoutSource(document, source.id)) }}
                  disabled={busy}
                />
              ))}
            </GlassList>
          ) : null}
          {freeCalendars.length ? (
            <GlassList caption={t('waste.edit.addCalendar')} ariaLabel={t('waste.edit.addCalendar')}>
              {freeCalendars.map((entityId) => (
                <GlassListRow
                  key={entityId}
                  title={friendlyName(entityId, haStates)}
                  note={entityId}
                  icon={<Plus size={17} strokeWidth={2.4} />}
                  iconShape="square"
                  disabled={busy}
                  onPress={() => void commit(withCalendar(document, entityId, friendlyName(entityId, haStates)))}
                />
              ))}
            </GlassList>
          ) : null}
        </div>
      </GlassSheet>

      <GlassSheet
        isOpen={sheet === 'time'}
        onClose={() => setSheet(null)}
        fn="waste"
        title={t('waste.edit.time')}
        action={{ label: t('waste.edit.done'), disabled: busy, onPress: () => void commit({ ...document, notifications: { ...notifications, time } }).then((done) => done && setSheet(null)) }}
      >
        <GlassTimePicker
          label={t('waste.edit.time')}
          value={time}
          onChange={setTime}
          stepMinutes={5}
          hoursLabel={t('waste.edit.hours')}
          minutesLabel={t('waste.edit.minutes')}
          moreLabel={t('waste.edit.timeLater')}
          lessLabel={t('waste.edit.timeEarlier')}
        />
      </GlassSheet>

      <GlassSheet isOpen={sheet === 'people'} onClose={() => setSheet(null)} fn="waste" title={t('waste.edit.recipients')}>
        <div className="waste-editor">
          <p className="waste-note-small">{t('waste.edit.recipientsDetail')}</p>
          <React.Suspense fallback={<GlassSkeleton shape="rows" label={t('waste.edit.recipients')} />}>
            <PersonRecipientList
              value={notifications.recipients}
              onChange={(recipients) => void setRecipients(recipients)}
              states={haStates}
              recipients={people}
              online={connected}
              disabled={blocked}
              maxRecipients={MAX_RECIPIENTS}
            />
          </React.Suspense>
        </div>
      </GlassSheet>

      <GlassSheet
        isOpen={sheet === 'legacy'}
        onClose={() => setSheet(null)}
        fn="waste"
        title={t('waste.edit.recipients')}
        action={{ label: t('waste.edit.convert'), disabled: busy || legacyPeople.length === 0, onPress: () => void convert() }}
        note={legacyPeople.length ? undefined : t('waste.legacy.needsPerson')}
      >
        <div className="waste-editor" data-testid="waste-legacy">
          <p className="waste-note-small">{t('waste.legacy.description')}</p>
          <p className="waste-note-small">{t('waste.legacy.explanation')}</p>
          <React.Suspense fallback={<GlassSkeleton shape="rows" label={t('waste.edit.recipients')} />}>
            <PersonRecipientList value={legacyPeople} onChange={setLegacyPeople} states={haStates} recipients={people} online={connected} disabled={busy} maxRecipients={MAX_RECIPIENTS} />
          </React.Suspense>
        </div>
      </GlassSheet>
    </div>
  );
}

export default WasteCalendarPage;

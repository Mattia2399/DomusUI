import React from 'react';
import { GlassButton } from '../../../ui/GlassButton';
import { GlassChips } from '../../../ui/GlassChips';
import { GlassDayStrip, dayAfter } from '../../../ui/GlassDayStrip';
import { GlassDurationDial } from '../../../ui/GlassDurationDial';
import { GlassSegmented } from '../../../ui/GlassSegmented';
import { GlassSheet } from '../../../ui/GlassSheet';
import { GlassTimeWheels } from '../../../ui/GlassTimeWheels';
import { useI18n } from '../../../../i18n/I18nProvider';
import { useDevicesTranslations } from '../../../../i18n/devicesTranslations';
import { useTimerSheetTranslations } from '../../../../i18n/timerSheetTranslations';
import { clockTime, daysFrom, presetLabel, SHEET_TIMER_PRESETS, startDay, type DeviceTimer, type ScheduledDeviceTimer } from '../../model/deviceTimer';
import type { TimerSheetMode } from './TimerControls';
import './timerSheet.css';

export type TimerSheetProps = {
  open: boolean;
  onClose: () => void;
  /** How it opens: "Su misura…" from now, "Accendi più tardi…" later; "Modifica" as the timer is. */
  mode: TimerSheetMode;
  deviceName: string;
  /** "Per quanto resta accesa" of a light, "acceso" of the others. */
  feminine: boolean;
  /** The colour of the device, read where the panel paints it: the sheet is in a portal. */
  accent?: { color: string; ink: string };
  active: DeviceTimer | null;
  scheduled: ScheduledDeviceTimer | null;
  canSchedule: boolean;
  onSetTimer: (minutes: number) => void;
  onScheduleTimer?: (startsAt: number, minutes: number) => void;
};

const MAX_AHEAD_MS = 30 * 24 * 60 * 60_000;
const DAYS = 31;
const DEFAULT_MINUTES = 45;

/** The sheet opens as a column at the right where the screen is wide, as in timer.html. */
function useWide() {
  const query = '(min-width: 760px)';
  const [wide, setWide] = React.useState(() => typeof window !== 'undefined' && Boolean(window.matchMedia?.(query).matches));
  React.useEffect(() => {
    const list = window.matchMedia?.(query);
    if (!list) return undefined;
    const update = () => setWide(list.matches);
    list.addEventListener?.('change', update);
    return () => list.removeEventListener?.('change', update);
  }, []);
  return wide;
}

type Draft = { mode: TimerSheetMode; minutes: number; day: number; hour: number; minute: number };

/** What the sheet shows when it opens: the timer there is, or 45 minutes from now, or tomorrow at 07:00. */
function draftOf(mode: TimerSheetMode, active: DeviceTimer | null, scheduled: ScheduledDeviceTimer | null, now: number): Draft {
  const minutes = active?.minutes ?? scheduled?.minutes ?? DEFAULT_MINUTES;
  if (mode === 'later' && scheduled) {
    const start = new Date(scheduled.startsAt);
    return { mode, minutes, day: Math.max(0, daysFrom(now, scheduled.startsAt)), hour: start.getHours(), minute: Math.floor(start.getMinutes() / 5) * 5 };
  }
  return { mode, minutes, day: 1, hour: 7, minute: 0 };
}

/*
 * The sheet of the timer: from now or later, how long on the ring (one turn is one
 * hour), the quick choices, and for later the day and the hour. A sentence says
 * exactly what will happen. Loaded only when it opens. docs/design/pannelli/timer.html
 */
export function TimerSheet({ open, onClose, mode, deviceName, feminine, accent, active, scheduled, canSchedule, onSetTimer, onScheduleTimer }: TimerSheetProps) {
  const dt = useDevicesTranslations();
  const st = useTimerSheetTranslations();
  const { locale } = useI18n();
  const wide = useWide();
  const [clock, setClock] = React.useState(() => Date.now());
  const [draft, setDraft] = React.useState<Draft>(() => draftOf(canSchedule ? mode : 'now', active, scheduled, Date.now()));

  // Every time it opens it starts again from the timer there is.
  const wasOpen = React.useRef(false);
  React.useEffect(() => {
    if (open && !wasOpen.current) {
      const now = Date.now();
      setClock(now);
      setDraft(draftOf(canSchedule ? mode : 'now', active, scheduled, now));
    }
    wasOpen.current = open;
  }, [open, mode, active, scheduled, canSchedule]);

  React.useEffect(() => {
    if (!open) return undefined;
    const tick = window.setInterval(() => setClock(Date.now()), 30_000);
    return () => window.clearInterval(tick);
  }, [open]);

  const later = draft.mode === 'later';
  const startDate = dayAfter(clock, draft.day);
  startDate.setHours(draft.hour, draft.minute, 0, 0);
  const startsAt = startDate.getTime();
  const valid = !later || (startsAt > clock + 60_000 && startsAt - clock <= MAX_AHEAD_MS);
  const duration = presetLabel(draft.minutes, dt);

  let sentence: string;
  if (!later) sentence = dt('timerOffAtTime', { time: clockTime(clock + draft.minutes * 60_000, locale) });
  else if (!valid) sentence = st('timerPickMoment');
  else {
    const endsAt = startsAt + draft.minutes * 60_000;
    const words = { day: startDay(startsAt, clock, locale, dt), start: clockTime(startsAt, locale), end: clockTime(endsAt, locale) };
    sentence = daysFrom(startsAt, endsAt) > 0 ? st('timerWillStartNextDay', words) : st('timerWillStart', words);
  }

  const set = (change: Partial<Draft>) => setDraft((current) => ({ ...current, ...change }));
  const save = () => {
    if (!valid) return;
    if (later) onScheduleTimer?.(startsAt, draft.minutes);
    else onSetTimer(draft.minutes);
    onClose();
  };

  return (
    <GlassSheet
      isOpen={open}
      onClose={onClose}
      title={st('timerSheetTitle')}
      detail={deviceName}
      layout={wide ? 'column' : 'sheet'}
      zIndex={270}
      accent={accent}
      action={{ label: later ? st('timerScheduleFor', { duration }) : st('timerStartFor', { duration }), onPress: save, disabled: !valid }}
    >
      <div
        className="timer-sheet"
        style={accent ? ({ '--device-accent': accent.color, '--device-accent-ink': accent.ink } as React.CSSProperties) : undefined}
      >
        {canSchedule && onScheduleTimer ? (
          <GlassSegmented<TimerSheetMode>
            className="timer-sheet-when"
            ariaLabel={st('timerWhen')}
            options={[
              { value: 'now', label: st('timerFromNow') },
              { value: 'later', label: dt('timerLater') },
            ]}
            value={draft.mode}
            onChange={(next) => {
              // Later, from a moment that is no longer valid: tomorrow at 07:00.
              if (next === 'later' && !(startsAt > Date.now() + 60_000)) set({ mode: next, day: 1, hour: 7, minute: 0 });
              else set({ mode: next });
            }}
          />
        ) : null}

        <p className="timer-sheet-section">{feminine ? st('timerHowLongOn') : st('timerHowLongOnMasculine')}</p>
        <GlassDurationDial
          label={st('timerDialLabel')}
          value={draft.minutes}
          onChange={(minutes) => set({ minutes })}
          format={(minutes) => presetLabel(minutes, dt)}
          note={draft.minutes >= 60 ? st('timerDialTurn') : st('timerDialDrag')}
          lessLabel={st('timerFiveLess')}
          moreLabel={st('timerFiveMore')}
        />
        <GlassChips<number>
          size="dialog"
          className="timer-sheet-quick"
          ariaLabel={st('timerQuick')}
          options={SHEET_TIMER_PRESETS.map((minutes) => ({ value: minutes, label: presetLabel(minutes, dt) }))}
          value={SHEET_TIMER_PRESETS.includes(draft.minutes as (typeof SHEET_TIMER_PRESETS)[number]) ? draft.minutes : null}
          onChange={(minutes) => set({ minutes })}
        />

        {later ? (
          <>
            <p className="timer-sheet-section">{st('timerWhenOn')}</p>
            <GlassDayStrip
              from={clock}
              count={DAYS}
              value={draft.day}
              onChange={(day) => set({ day })}
              locale={locale}
              todayLabel={st('timerTodayTile')}
              tomorrowLabel={st('timerTomorrowTile')}
              label={st('timerDay')}
            />
            <GlassTimeWheels
              hour={draft.hour}
              minute={draft.minute}
              onChange={(hour, minute) => set({ hour, minute })}
              hourLabel={dt('timerHours')}
              minuteLabel={dt('timerMinutes')}
            />
          </>
        ) : null}

        <p className={valid ? 'timer-sheet-sentence' : 'timer-sheet-sentence is-invalid'} role="status">
          {sentence}
        </p>
        {active || scheduled ? (
          <GlassButton
            variant="text"
            className="timer-sheet-cancel"
            onClick={() => {
              onSetTimer(0);
              onClose();
            }}
          >
            {st('timerCancelTheTimer')}
          </GlassButton>
        ) : null}
      </div>
    </GlassSheet>
  );
}

export default TimerSheet;

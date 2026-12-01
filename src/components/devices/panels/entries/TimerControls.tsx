import React from 'react';
import clsx from 'clsx';
import { CalendarDays, Pencil } from 'lucide-react';
import { GlassButton } from '../../../ui/GlassButton';
import { GlassChips } from '../../../ui/GlassChips';
import { GlassMiniRing } from '../../../ui/GlassMiniRing';
import type { DevicesTranslator } from '../../../../i18n/devicesTranslations';
import {
  clockTime,
  formatTimerDuration,
  minutesLeft,
  PANEL_TIMER_PRESETS,
  presetLabel,
  startDay,
  type DeviceTimer,
  type ScheduledDeviceTimer,
} from '../../model/deviceTimer';
import './timerControls.css';

export type TimerSheetMode = 'now' | 'later';

export type TimerControlsProps = {
  /** `hero` in place of the slider, `group` in the column and in the dialog. */
  size: 'hero' | 'group';
  /** Running now; null when there is none or it has ended. */
  active: DeviceTimer | null;
  /** Still to start. */
  scheduled: ScheduledDeviceTimer | null;
  now: number;
  locale: string;
  dt: DevicesTranslator;
  canSchedule: boolean;
  onQuick: (minutes: number) => void;
  onCancel: () => void;
  /** "Su misura…", "Accendi più tardi…" and "Modifica": the sheet. */
  onOpen: (mode: TimerSheetMode) => void;
  /** Where the panel paints the colour of the device: read when the sheet opens. */
  rootRef?: React.Ref<HTMLDivElement>;
};

/** The time left inside the ring: "25′", "1 h", "1 h 20′". */
function ringValue(minutes: number) {
  if (minutes < 60) return `${minutes}′`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest}′` : `${hours} h`;
}

/*
 * The controls of the timer, in three states: none (quick choices up to two hours),
 * running (the time left on a ring) and still to start (a calendar). What is longer
 * or later is chosen in the sheet. docs/design/pannelli/timer.html, REGOLE-app.md §9
 */
export function TimerControls({ size, active, scheduled, now, locale, dt, canSchedule, onQuick, onCancel, onOpen, rootRef }: TimerControlsProps) {
  const pill = (label: React.ReactNode, onClick: () => void, icon?: React.ReactNode) => (
    <GlassButton variant="pill" size="compact" className="is-quiet panel-timer-pill" onClick={onClick}>
      {icon ? (
        <span aria-hidden="true" className="panel-timer-pill-icon">
          {icon}
        </span>
      ) : null}
      {label}
    </GlassButton>
  );

  if (!active && !scheduled) {
    return (
      <div ref={rootRef} className={clsx('panel-timer', `is-${size}`, 'is-none')}>
        <p className="panel-timer-head">
          {dt('timerOffIn')}
        </p>
        <GlassChips<number>
          size={size === 'group' ? 'dialog' : 'default'}
          className="panel-timer-quick"
          ariaLabel={dt('timerOffIn')}
          options={PANEL_TIMER_PRESETS.map((minutes) => ({ value: minutes, label: presetLabel(minutes, dt) }))}
          value={null}
          onChange={onQuick}
        />
        <div className={clsx('panel-timer-pills', !canSchedule && 'is-one')}>
          {pill(dt('timerCustom'), () => onOpen('now'))}
          {canSchedule ? pill(dt('timerLaterOpen'), () => onOpen('later'), <CalendarDays />) : null}
        </div>
      </div>
    );
  }

  const left = active ? minutesLeft(active, now) : 0;
  const line = active
    ? dt('timerOffAtTime', { time: clockTime(active.endsAt, locale) })
    : dt('timerStartsAt', { day: startDay(scheduled!.startsAt, now, locale, dt), time: clockTime(scheduled!.startsAt, locale) });
  const note = active ? dt('timerLeftIn', { left: formatTimerDuration(left, dt) }) : dt('timerThenOff', { duration: formatTimerDuration(scheduled!.minutes, dt) });

  return (
    <div ref={rootRef} className={clsx('panel-timer', `is-${size}`, active ? 'is-running' : 'is-scheduled')}>
      <div className="panel-timer-state">
        {active ? (
          // The words beside it already say it: the ring is only seen.
          <span aria-hidden="true" className="panel-timer-ring">
            <GlassMiniRing centered tone="device" percent={(left / active.minutes) * 100} label={note} value={ringValue(left)} />
          </span>
        ) : (
          <span className="panel-timer-calendar" aria-hidden="true">
            <CalendarDays />
          </span>
        )}
        <p className="panel-timer-text" aria-live="polite">
          <b>{line}</b>
          <span>{note}</span>
        </p>
      </div>
      <div className="panel-timer-pills">
        {pill(dt('timerEdit'), () => onOpen(active ? 'now' : 'later'), <Pencil />)}
        {pill(dt('timerCancel'), onCancel)}
      </div>
    </div>
  );
}

export default TimerControls;

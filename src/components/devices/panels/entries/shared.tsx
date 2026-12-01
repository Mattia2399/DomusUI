import React from 'react';
import { Timer } from 'lucide-react';
import { useI18n } from '../../../../i18n/I18nProvider';
import { useDevicesTranslations } from '../../../../i18n/devicesTranslations';
import TimerSheet from './TimerSheet';
import { clockTime, formatTimerDuration, minutesLeft, startDay, type DeviceTimer, type ScheduledDeviceTimer } from '../../model/deviceTimer';
import { TimerControls, type TimerControlsProps, type TimerSheetMode } from './TimerControls';
import { relativeLuminance, type Rgb } from '../../model/tileColor';
import type { PanelControl } from '../registry';
import type { PanelAccent } from '../shell/PanelShell';
import './shared.css';

/* What the entries of the registry have in common. */

export const ICON = { size: 20, strokeWidth: 2 } as const;

/** A colour as the panel wants it, with the ink that reads on it. */
export function accentOf(rgb: Rgb | string): PanelAccent {
  const channels = (typeof rgb === 'string' ? rgb.split(' ').map(Number) : rgb) as Rgb;
  return {
    color: `rgb(${channels.join(' ')})`,
    ink: relativeLuminance(channels) > 0.42 ? '#1a1206' : '#ffffff',
    rgb: channels.join(' '),
  };
}

type TimerDevice = { name: string; feminine: boolean };

type TimerPlaceProps = Omit<TimerControlsProps, 'dt' | 'locale' | 'onOpen' | 'onQuick' | 'onCancel' | 'canSchedule'> & {
  device: TimerDevice;
  onSetTimer: (minutes: number) => void;
  onScheduleTimer?: (startsAt: number, minutes: number) => void;
};

/** The controls of the timer, and the sheet they open over the panel. */
function TimerPlace({ size, active, scheduled, now, device, onSetTimer, onScheduleTimer }: TimerPlaceProps) {
  const dt = useDevicesTranslations();
  const { locale } = useI18n();
  const place = React.useRef<HTMLDivElement>(null);
  const [sheet, setSheet] = React.useState<{ open: boolean; mode: TimerSheetMode; accent?: { color: string; ink: string } } | null>(null);
  const open = (mode: TimerSheetMode) => {
    // The colour of the device, where the panel paints it: the sheet is in a portal.
    const style = place.current ? getComputedStyle(place.current) : null;
    const color = style?.getPropertyValue('--device-accent').trim();
    const ink = style?.getPropertyValue('--device-accent-ink').trim();
    setSheet({ open: true, mode, accent: color ? { color, ink: ink || 'currentColor' } : undefined });
  };
  return (
    <>
      <TimerControls
        rootRef={place}
        size={size}
        active={active}
        scheduled={scheduled}
        now={now}
        locale={locale}
        dt={dt}
        canSchedule={Boolean(onScheduleTimer)}
        onQuick={onSetTimer}
        onCancel={() => onSetTimer(0)}
        onOpen={open}
      />
      {sheet ? (
        <TimerSheet
          open={sheet.open}
          onClose={() => setSheet((current) => (current ? { ...current, open: false } : null))}
          mode={sheet.mode}
          deviceName={device.name}
          feminine={device.feminine}
          accent={sheet.accent}
          active={active}
          scheduled={scheduled}
          canSchedule={Boolean(onScheduleTimer)}
          onSetTimer={onSetTimer}
          onScheduleTimer={onScheduleTimer}
        />
      ) : null}
    </>
  );
}

/**
 * The switch-off timer of a device. Opened, its controls take the place of the slider,
 * as Colore does; in the column and the dialog they are its group. REGOLE-app.md §9
 */
export function useTimerControl(
  timer: DeviceTimer | null | undefined,
  scheduled: ScheduledDeviceTimer | null | undefined,
  now: number | undefined,
  onSetTimer: ((minutes: number) => void) | undefined,
  onScheduleTimer?: (startsAt: number, minutes: number) => void,
  device: TimerDevice = { name: '', feminine: true },
): PanelControl[] {
  const dt = useDevicesTranslations();
  const { locale } = useI18n();
  if (!onSetTimer) return [];
  const at = now ?? Date.now();
  const active = timer && timer.endsAt > at ? timer : null;
  const future = !active && scheduled && scheduled.startsAt > at ? scheduled : null;
  const value = active
    ? dt('timerEnds', { time: clockTime(active.endsAt, locale), left: formatTimerDuration(minutesLeft(active, at), dt) })
    : future
      ? dt('timerStartsAt', { day: startDay(future.startsAt, at, locale, dt), time: clockTime(future.startsAt, locale) })
      : dt('timerNone');
  const place = (size: 'hero' | 'group') => (
    <TimerPlace size={size} active={active} scheduled={future} now={at} device={device} onSetTimer={onSetTimer} onScheduleTimer={onScheduleTimer} />
  );
  return [
    {
      id: 'timer',
      icon: <Timer {...ICON} />,
      label: dt('timerShort'),
      title: dt('timerTitle'),
      value,
      lit: Boolean(active || future),
      looks: ['timer'],
      big: () => place('hero'),
      group: place('group'),
    },
  ];
}

/** Rows of a name and a value: what a device reports, and nothing it does not. */
export function PanelRows({ rows }: { rows: ReadonlyArray<readonly [string, string]> }) {
  return (
    <div className="panel-rows">
      {rows.map(([label, value], index) => (
        <div key={index} className="panel-row">
          <span>{label}</span>
          <b>{value}</b>
        </div>
      ))}
    </div>
  );
}

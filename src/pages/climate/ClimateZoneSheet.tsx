import { useEffect, useState } from 'react';
import { Clock, Droplets, Gauge, Minus, Plus, Power, Thermometer } from 'lucide-react';
import { GlassSheet } from '../../components/ui/GlassSheet';
import { GlassList } from '../../components/ui/GlassList';
import { GlassListRow } from '../../components/ui/GlassListRow';
import { GlassChips } from '../../components/ui/GlassChips';
import { GlassSwitch } from '../../components/ui/GlassSwitch';
import { GlassTimePicker } from '../../components/ui/GlassTimePicker';
import type { MockEntityStateMap } from '../../types/ha';
import type { ClimateHouseConfig } from './climateModel';
import { clearZoneOverride, setZoneIntent, setZoneOverride, type ClimateStateResponse } from '../../services/climateStateClient';
import type { ClimatePageCopy } from './climatePageCopy';
import { WEEKDAY_OF_DAY, clockIn, formatTarget, toneOf, zoneView } from './climatePageModel';
import type { ClimateRuntime } from './useClimateRuntime';

const MIN_TARGET = 5;
const MAX_TARGET = 40;
const STEP = 0.5;

type Duration = 'next' | '1h' | '2h' | 'until';

export type ClimateZoneSheetProps = {
  zoneId: string | null;
  config: ClimateHouseConfig;
  runtime: ClimateRuntime;
  states: MockEntityStateMap;
  canControl: boolean;
  c: ClimatePageCopy;
  locale: string;
  now: Date;
  onClose: () => void;
  onMessage: (text: string) => void;
};

/**
 * The sheet of a room (clima.html, zoneSheet): what it reads, the temperature wanted with − and +,
 * for how long in automatic, the room on or off and the device, with "Applica" when Domus may send.
 */
export function ClimateZoneSheet({ zoneId, config, runtime, states, canControl, c, locale, now, onClose, onMessage }: ClimateZoneSheetProps) {
  const response = runtime.state;
  const view = zoneId ? zoneView(config, response, zoneId, c, locale) : null;
  const preview = response?.preview ?? null;
  const zoneState = preview?.zones.find((item) => item.zoneId === zoneId) ?? null;
  const manual = preview?.house.controlMode === 'manual';
  const tone = toneOf(preview?.house.operatingMode);
  const baseline = view?.target ?? zoneState?.intent.targetTemperature ?? 20;

  const [draft, setDraft] = useState<number>(baseline);
  const [duration, setDuration] = useState<Duration>('next');
  const [until, setUntil] = useState<string>(clockIn(now, 120));
  const [error, setError] = useState('');

  // A new room, or a new target from Home Assistant: the draft starts from it again.
  useEffect(() => {
    setDraft(baseline);
    setError('');
  }, [zoneId, baseline]);
  useEffect(() => {
    if (zoneId) {
      setDuration('next');
      setUntil(clockIn(now, 120));
    }
    // Only when the sheet opens on a room.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoneId]);

  if (!zoneId || !view) {
    return (
      <GlassSheet isOpen={false} onClose={onClose} title="">
        {null}
      </GlassSheet>
    );
  }

  const live = !view.off;
  const editable = canControl && live && !runtime.busy;
  const next = preview?.autoResolution?.nextEvent ?? null;
  const nextProfile = next ? config.profiles.find((profile) => profile.id === next.profileId) : undefined;
  const nextTarget = nextProfile?.zoneTargets[zoneId];
  const tomorrow = next ? next.day !== WEEKDAY_OF_DAY[now.getDay()] : false;

  const fail = (conflictOrFailed: boolean) => setError(c(conflictOrFailed ? 'error.conflict' : 'error.failed'));

  const durationLabel = (value: Duration) => {
    if (value === 'next') return next ? c('sheet.untilNext', { time: next.time }) : c('sheet.untilChange');
    if (value === '1h') return c('sheet.oneHour');
    if (value === '2h') return c('sheet.twoHours');
    return c('sheet.untilPick');
  };

  const keepLabel = () => {
    const value = formatTarget(draft, locale);
    if (manual) return c('sheet.set', { value });
    if (duration === 'next') return next ? c('sheet.keepUntil', { value, time: next.time }) : c('sheet.keepUntilChange', { value });
    if (duration === '1h') return c('sheet.keepFor1', { value });
    if (duration === '2h') return c('sheet.keepFor2', { value });
    return c('sheet.keepUntil', { value, time: until });
  };

  const send = async () => {
    setError('');
    const ok = await runtime.write((revision) => {
      if (manual) return setZoneIntent(runtimeCall(runtime), zoneId, 'follow_house', draft, revision);
      if (duration === 'next') return setZoneOverride(runtimeCall(runtime), zoneId, draft, 'next_schedule_event', revision);
      if (duration === 'until') return setZoneOverride(runtimeCall(runtime), zoneId, draft, 'until_time', revision, { untilTime: until });
      return setZoneOverride(runtimeCall(runtime), zoneId, draft, 'duration', revision, { durationMinutes: duration === '1h' ? 60 : 120 });
    });
    if (!ok) fail(true);
  };

  const backToProgram = async () => {
    setError('');
    if (!(await runtime.write((revision) => clearZoneOverride(runtimeCall(runtime), zoneId, revision)))) fail(true);
  };

  const switchRoom = async (on: boolean) => {
    setError('');
    const target = zoneState?.intent.targetTemperature ?? null;
    if (!(await runtime.write((revision) => setZoneIntent(runtimeCall(runtime), zoneId, on ? 'follow_house' : 'off', target, revision)))) fail(true);
  };

  const apply = async () => {
    if (!view.apply) return;
    setError('');
    const result = await runtime.execute(view.apply);
    if (!result || result.result === 'blocked') fail(false);
    else onMessage(c('applied', { device: deviceName, value: formatTarget(view.apply.desired?.targetTemperature ?? view.target, locale) }));
  };

  const zone = config.zones.find((item) => item.id === zoneId);
  const endpoint = config.endpoints.find((item) => zone?.endpointIds.includes(item.id));
  const entityId = endpoint?.entity.primaryEntityId ?? null;
  const deviceName = String((entityId && states[entityId]?.rawAttributes?.friendly_name) || endpoint?.name || c('kind.other'));
  const terminal = zoneState?.derived.terminals.find((item) => item.id === endpoint?.id) ?? zoneState?.derived.terminals[0];
  const owned = endpoint?.executionOwnership === 'domus_supervised';
  const deviceNote = !terminal
    ? c(`kind.${endpoint?.kind ?? 'other'}` as Parameters<ClimatePageCopy>[0])
    : !terminal.available
      ? c('device.down')
      : `${terminal.observedTarget === null ? c('sheet.deviceUnknown') : c('sheet.deviceAt', { value: formatTarget(terminal.observedTarget, locale) })}${owned ? c('sheet.deviceOwned') : c('sheet.deviceWatch')}`;

  const changed = Math.abs(draft - baseline) >= 0.05;
  const showDurations = editable && !manual;

  return (
    <GlassSheet
      isOpen
      onClose={onClose}
      title={view.name}
      detail={
        <span className="climate-status" data-status={view.status}>
          {c(`status.${view.status}`)}
        </span>
      }
      action={editable && changed ? { label: keepLabel(), onPress: () => void send(), disabled: duration === 'until' && !until } : undefined}
    >
      <div className="climate-sheet" data-tone={tone} data-testid="climate-zone-sheet">
        <div className="climate-reads">
          <div className="climate-read page-glass">
            <span>
              <Thermometer size={13} strokeWidth={2.4} aria-hidden="true" />
              {c('sheet.now')}
            </span>
            <b>{view.temperature === '—' ? '—' : `${view.temperature}°`}</b>
          </div>
          <div className="climate-read page-glass">
            <span>
              <Droplets size={13} strokeWidth={2.4} aria-hidden="true" />
              {c('sheet.humidity')}
            </span>
            <b>{view.humidity ?? '—'}</b>
          </div>
        </div>

        {live ? (
          <div className="climate-target">
            {editable ? (
              <button type="button" className="climate-step" aria-label={c('sheet.less')} disabled={draft <= MIN_TARGET} onClick={() => setDraft((value) => Math.max(MIN_TARGET, value - STEP))}>
                <Minus size={26} strokeWidth={2.4} aria-hidden="true" />
              </button>
            ) : null}
            <div className="climate-target-value" aria-live="polite">
              {formatTarget(draft, locale)}
              <small>{c(manual ? 'sheet.manualWanted' : 'sheet.wanted')}</small>
            </div>
            {editable ? (
              <button type="button" className="climate-step" aria-label={c('sheet.more')} disabled={draft >= MAX_TARGET} onClick={() => setDraft((value) => Math.min(MAX_TARGET, value + STEP))}>
                <Plus size={26} strokeWidth={2.4} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        ) : (
          <p className="climate-note">{c(preview?.house.operatingMode === 'off' || !preview ? 'sheet.houseOff' : 'sheet.roomOff')}</p>
        )}

        {live && !manual && view.temporary && zoneState?.override ? (
          <div className="climate-temporary">
            <Clock size={18} strokeWidth={2.4} aria-hidden="true" />
            <div>
              <b>{c('sheet.temporary', { value: formatTarget(zoneState.override.targetTemperature, locale) })}</b>
              <span>{c('sheet.temporaryUntil', { time: zoneState.override.expiresAtLocalTime ?? '—' })}</span>
            </div>
            {canControl ? (
              <button type="button" className="climate-apply" disabled={runtime.busy} onClick={() => void backToProgram()}>
                {c('sheet.backToProgram')}
              </button>
            ) : null}
          </div>
        ) : null}

        {showDurations ? (
          <>
            <GlassChips<Duration>
              ariaLabel={c('sheet.howLong')}
              options={(['next', '1h', '2h', 'until'] as const).map((value) => ({ value, label: durationLabel(value) }))}
              value={duration}
              onChange={setDuration}
            />
            {duration === 'until' ? (
              <GlassTimePicker
                label={c('sheet.untilTime')}
                value={until}
                onChange={setUntil}
                hoursLabel={c('sheet.hours')}
                minutesLabel={c('sheet.minutes')}
                moreLabel={c('sheet.later')}
                lessLabel={c('sheet.earlier')}
              />
            ) : null}
            {duration === 'next' && next && nextProfile && nextTarget !== undefined ? (
              <p className="climate-note">
                {c(tomorrow ? 'sheet.afterTomorrow' : 'sheet.after', { profile: nextProfile.name, value: formatTarget(nextTarget, locale), time: next.time })}
              </p>
            ) : null}
          </>
        ) : null}

        {canControl ? (
          <>
            <p className="climate-sheet-label">{c('sheet.room')}</p>
            <GlassList ariaLabel={c('sheet.room')}>
              <GlassListRow
                title={c('sheet.roomOn')}
                note={c(zoneState?.intent.mode === 'off' ? 'sheet.roomOffNote' : 'sheet.roomOnNote')}
                icon={<Power size={17} strokeWidth={2.2} />}
                iconShape="square"
                iconColor="var(--climate-mode)"
                trailing={
                  <GlassSwitch
                    label={c('sheet.roomOn')}
                    checked={zoneState?.intent.mode !== 'off'}
                    disabled={runtime.busy || !zoneState}
                    onChange={(on) => void switchRoom(on)}
                  />
                }
              />
            </GlassList>
          </>
        ) : null}

        {endpoint ? (
          <>
          <p className="climate-sheet-label">{c('sheet.device')}</p>
          <GlassList ariaLabel={c('sheet.device')}>
            <GlassListRow
              title={deviceName}
              note={deviceNote}
              icon={<Gauge size={17} strokeWidth={2.2} />}
              iconShape="square"
              tone="tool"
              trailing={
                view.apply && canControl ? (
                  <button type="button" className="climate-apply" disabled={runtime.busy} onClick={() => void apply()}>
                    {c('sheet.apply', { value: formatTarget(view.apply.desired?.targetTemperature ?? view.target, locale) })}
                  </button>
                ) : undefined
              }
            />
          </GlassList>
          </>
        ) : null}

        {error ? (
          <p className="climate-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </GlassSheet>
  );
}

/** The websocket the runtime was given: every write goes through it. */
function runtimeCall(runtime: ClimateRuntime) {
  return runtime.callApi;
}

export default ClimateZoneSheet;

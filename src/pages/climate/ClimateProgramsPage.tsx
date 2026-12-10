import { useEffect, useState } from 'react';
import { Minus, Plus, Thermometer, X } from 'lucide-react';
import { SubPage } from '../../components/ui/SubPage';
import { GlassList } from '../../components/ui/GlassList';
import { GlassListRow } from '../../components/ui/GlassListRow';
import { GlassSheet } from '../../components/ui/GlassSheet';
import { GlassChips } from '../../components/ui/GlassChips';
import { GlassTimePicker } from '../../components/ui/GlassTimePicker';
import { GlassTextInput } from '../../components/ui/GlassTextInput';
import { GlassButton } from '../../components/ui/GlassButton';
import type { ClimateHouseConfig, ClimateWeekday } from './climateModel';
import {
  copyWeeklyDay,
  createProfile,
  deleteProfile,
  deleteWeeklyEvent,
  profileInUse,
  putWeeklyEvent,
  renameProfile,
  setProfileTarget,
} from './climateProgramsDraft';
import type { ClimatePageCopy } from './climatePageCopy';
import { WEEKDAY_OF_DAY, WEEK_ORDER, formatTarget, profileColourIndex, profileSummary } from './climatePageModel';
import { ClimateDayBar, ClimateLegend } from './ClimateDayBar';

const MIN_TARGET = 5;
const MAX_TARGET = 40;
const DEFAULT_TARGET = 20;

export type ClimateProgramsPageProps = {
  config: ClimateHouseConfig;
  canManage: boolean;
  busy: boolean;
  c: ClimatePageCopy;
  locale: string;
  now: Date;
  onSave: (next: ClimateHouseConfig) => Promise<boolean>;
  onClose: () => void;
};

/**
 * Programmi (clima.html, progSub): the week, a day per row with its bar, and the profiles. A day
 * opens the sheet of its changes, a profile the sheet of its temperatures. Each sheet saves on "Fatto".
 */
export function ClimateProgramsPage({ config, canManage, busy, c, locale, now, onSave, onClose }: ClimateProgramsPageProps) {
  const [day, setDay] = useState<number | null>(null);
  const [profile, setProfile] = useState<string | 'new' | null>(null);
  const today = now.getDay();

  return (
    <SubPage title={c('programs.title')} detail={c('programs.detail')} onClose={onClose} backLabel={c('back')}>
      <GlassList title={c('programs.week')} headingLevel={2}>
        {WEEK_ORDER.map((index) => (
          <GlassListRow
            key={index}
            title={
              <span className="climate-week-row">
                <span>{c(`day.${index}` as Parameters<ClimatePageCopy>[0])}</span>
                <ClimateDayBar config={config} day={index} now={index === today ? now : null} small label={c(`day.${index}` as Parameters<ClimatePageCopy>[0])} />
              </span>
            }
            opens={canManage}
            onPress={canManage ? () => setDay(index) : undefined}
          />
        ))}
      </GlassList>
      <ClimateLegend config={config} c={c} />

      <GlassList title={c('programs.profiles')} headingLevel={2} footer={canManage ? c('programs.note') : c('programs.readonly')}>
        {config.profiles.map((item) => (
          <GlassListRow
            key={item.id}
            title={item.name}
            note={profileSummary(config, item.id, locale) || c('profile.unset')}
            icon={<Thermometer size={17} strokeWidth={2.2} />}
            iconShape="square"
            iconColor={`var(--climate-profile-${profileColourIndex(config, item.id) || 1})`}
            opens={canManage}
            onPress={canManage ? () => setProfile(item.id) : undefined}
          />
        ))}
        {canManage ? (
          <GlassListRow title={c('programs.newProfile')} icon={<Plus size={17} strokeWidth={2.4} />} iconShape="square" tone="climate" onPress={() => setProfile('new')} />
        ) : null}
      </GlassList>

      <ClimateDaySheet day={day} config={config} busy={busy} c={c} onSave={onSave} onClose={() => setDay(null)} />
      <ClimateProfileSheet profileId={profile} config={config} busy={busy} c={c} locale={locale} onSave={onSave} onClose={() => setProfile(null)} />
    </SubPage>
  );
}

/* ------------------------------------------------------------------ */
/* A day: its changes                                                   */
/* ------------------------------------------------------------------ */

function ClimateDaySheet({ day, config, busy, c, onSave, onClose }: { day: number | null; config: ClimateHouseConfig; busy: boolean; c: ClimatePageCopy; onSave: (next: ClimateHouseConfig) => Promise<boolean>; onClose: () => void }) {
  const [draft, setDraft] = useState(config);
  const [editing, setEditing] = useState<number | null>(null);
  const [copying, setCopying] = useState(false);
  const [copyTo, setCopyTo] = useState<number[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (day === null) return;
    setDraft(config);
    setEditing(null);
    setCopying(false);
    setCopyTo([]);
    setError('');
    // A new draft only when a day opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day]);

  if (day === null) {
    return (
      <GlassSheet isOpen={false} onClose={onClose} title="">
        {null}
      </GlassSheet>
    );
  }

  const weekday: ClimateWeekday = WEEKDAY_OF_DAY[day];
  const events = draft.schedules.find((row) => row.day === weekday)?.events ?? [];
  const change = (update: () => ClimateHouseConfig) => {
    try {
      setDraft(update());
      setError('');
    } catch (reason) {
      setError(c(reason instanceof Error && reason.message === 'duplicate_schedule_time' ? 'day.duplicate' : 'save.failed'));
    }
  };
  const freeTime = () => {
    const taken = new Set(events.map((event) => event.time));
    const last = events[events.length - 1]?.time ?? '06:00';
    for (let step = 1; step < 48; step += 1) {
      const minutes = (Number(last.slice(0, 2)) * 60 + Number(last.slice(3)) + step * 60) % 1440;
      const time = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
      if (!taken.has(time)) return time;
    }
    return '12:00';
  };
  const add = () => {
    const profileId = draft.profiles[0]?.id;
    if (!profileId) return;
    change(() => putWeeklyEvent(draft, [weekday], null, { time: freeTime(), profileId }));
    setEditing(events.length);
  };
  const done = async () => {
    let next = draft;
    if (copying && copyTo.length) {
      try {
        next = copyWeeklyDay(draft, weekday, copyTo.map((index) => WEEKDAY_OF_DAY[index]));
      } catch {
        setError(c('save.failed'));
        return;
      }
    }
    if (next === config) return onClose();
    if (await onSave(next)) onClose();
    else setError(c('save.failed'));
  };

  return (
    <GlassSheet
      isOpen
      onClose={onClose}
      title={c(`day.${day}` as Parameters<ClimatePageCopy>[0])}
      detail={c('day.detail')}
      action={{ label: c('day.done'), onPress: () => void done(), disabled: busy }}
    >
      <div className="climate-sheet" data-testid="climate-day-sheet">
        <ClimateDayBar config={draft} day={day} now={null} label={c(`day.${day}` as Parameters<ClimatePageCopy>[0])} />
        {!draft.profiles.length ? <p className="climate-note">{c('day.needProfile')}</p> : null}
        <div className="glass-list page-glass">
          {events.length ? null : <p className="climate-note climate-event">{c('day.empty')}</p>}
          {events.map((event, index) => (
            <div className="climate-event" key={`${event.time}-${index}`}>
              <div className="climate-event-top">
                <button type="button" className="climate-event-time" aria-expanded={editing === index} aria-label={c('day.time')} onClick={() => setEditing(editing === index ? null : index)}>
                  {event.time}
                </button>
                <GlassChips<string>
                  size="dialog"
                  ariaLabel={c('profile.title')}
                  options={draft.profiles.map((item) => ({
                    value: item.id,
                    label: item.name,
                    icon: <i className="climate-profile-colour climate-chip-dot" data-profile={profileColourIndex(draft, item.id)} aria-hidden="true" />,
                  }))}
                  value={event.profileId}
                  onChange={(profileId) => change(() => putWeeklyEvent(draft, [weekday], event.time, { time: event.time, profileId }))}
                />
                <button type="button" className="climate-event-remove" aria-label={c('day.remove', { time: event.time })} onClick={() => change(() => deleteWeeklyEvent(draft, weekday, event.time))}>
                  <X size={13} strokeWidth={2.6} aria-hidden="true" />
                </button>
              </div>
              {editing === index ? (
                <GlassTimePicker
                  label={c('day.time')}
                  value={event.time}
                  onChange={(time) => change(() => putWeeklyEvent(draft, [weekday], event.time, { time, profileId: event.profileId }))}
                  hoursLabel={c('sheet.hours')}
                  minutesLabel={c('sheet.minutes')}
                  moreLabel={c('sheet.later')}
                  lessLabel={c('sheet.earlier')}
                />
              ) : null}
            </div>
          ))}
        </div>
        {draft.profiles.length ? (
          <GlassList ariaLabel={c('day.add')}>
            <GlassListRow title={c('day.add')} icon={<Plus size={17} strokeWidth={2.4} />} iconShape="square" tone="climate" onPress={add} />
            <GlassListRow title={c('day.copy')} opens onPress={() => setCopying((value) => !value)} selected={copying} />
          </GlassList>
        ) : null}
        {copying ? (
          <GlassChips<number>
            multiple
            ariaLabel={c('day.copyTo')}
            options={WEEK_ORDER.filter((index) => index !== day).map((index) => ({ value: index, label: c(`dayShort.${index}` as Parameters<ClimatePageCopy>[0]) }))}
            value={copyTo}
            onChange={setCopyTo}
          />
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

/* ------------------------------------------------------------------ */
/* A profile: its name and a temperature per room                       */
/* ------------------------------------------------------------------ */

function ClimateProfileSheet({
  profileId,
  config,
  busy,
  c,
  locale,
  onSave,
  onClose,
}: {
  profileId: string | 'new' | null;
  config: ClimateHouseConfig;
  busy: boolean;
  c: ClimatePageCopy;
  locale: string;
  onSave: (next: ClimateHouseConfig) => Promise<boolean>;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [targets, setTargets] = useState<Record<string, number>>({});
  const [error, setError] = useState('');
  const existing = profileId && profileId !== 'new' ? config.profiles.find((item) => item.id === profileId) : undefined;

  useEffect(() => {
    if (profileId === null) return;
    setName(existing?.name ?? '');
    setTargets({ ...(existing?.zoneTargets ?? {}) });
    setError('');
    // A new draft only when a profile opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId]);

  if (profileId === null) {
    return (
      <GlassSheet isOpen={false} onClose={onClose} title="">
        {null}
      </GlassSheet>
    );
  }

  const step = (zoneId: string, delta: number) =>
    setTargets((current) => {
      const value = current[zoneId];
      if (value === undefined) return { ...current, [zoneId]: DEFAULT_TARGET };
      const nextValue = value + delta;
      if (nextValue < MIN_TARGET) {
        const rest = { ...current };
        delete rest[zoneId];
        return rest;
      }
      return { ...current, [zoneId]: Math.min(MAX_TARGET, nextValue) };
    });

  const done = async () => {
    try {
      let next = config;
      let id = existing?.id ?? '';
      if (!existing) {
        next = createProfile(next, name);
        id = next.profiles[next.profiles.length - 1].id;
      } else if (name.trim() !== existing.name) next = renameProfile(next, id, name);
      for (const zone of config.zones) {
        const before = existing?.zoneTargets[zone.id];
        if (before !== targets[zone.id]) next = setProfileTarget(next, id, zone.id, targets[zone.id] ?? null);
      }
      if (next === config) return onClose();
      if (await onSave(next)) onClose();
      else setError(c('save.failed'));
    } catch {
      setError(c('profile.nameProblem'));
    }
  };

  const remove = async () => {
    if (!existing) return;
    if (profileInUse(config, existing.id)) {
      setError(c('profile.inUse'));
      return;
    }
    if (await onSave(deleteProfile(config, existing.id))) onClose();
    else setError(c('save.failed'));
  };

  return (
    <GlassSheet
      isOpen
      onClose={onClose}
      title={existing ? existing.name : c('programs.newProfile')}
      action={{ label: c(existing ? 'profile.done' : 'profile.add'), onPress: () => void done(), disabled: busy || !name.trim() }}
      note={c('profile.note')}
    >
      <div className="climate-sheet" data-testid="climate-profile-sheet">
        <GlassTextInput
          label={c('profile.name')}
          value={name}
          onCommit={setName}
          onInput={setName}
          placeholder={c('profile.namePlaceholder')}
          clearLabel={c('profile.clear')}
          describeProblem={() => c('profile.nameProblem')}
          minLength={1}
          maxLength={100}
        />
        <GlassList title={c('profile.targets')} headingLevel={3}>
          {config.zones.map((zone) => {
            const value = targets[zone.id];
            return (
              <GlassListRow
                key={zone.id}
                title={zone.name}
                note={value === undefined ? c('profile.none') : undefined}
                trailing={
                  <span className="climate-mini-step">
                    <button type="button" aria-label={`${c('sheet.less')} · ${zone.name}`} disabled={value === undefined} onClick={() => step(zone.id, -0.5)}>
                      <Minus size={16} strokeWidth={2.6} aria-hidden="true" />
                    </button>
                    <b>{value === undefined ? '—' : formatTarget(value, locale)}</b>
                    <button type="button" aria-label={`${c('sheet.more')} · ${zone.name}`} disabled={value !== undefined && value >= MAX_TARGET} onClick={() => step(zone.id, 0.5)}>
                      <Plus size={16} strokeWidth={2.6} aria-hidden="true" />
                    </button>
                  </span>
                }
              />
            );
          })}
        </GlassList>
        {existing ? (
          <GlassButton variant="text" className="climate-delete" disabled={busy} onClick={() => void remove()}>
            {c('profile.delete')}
          </GlassButton>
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

export default ClimateProgramsPage;

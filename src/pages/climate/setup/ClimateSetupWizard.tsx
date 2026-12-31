import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import {
  AirVent, BedDouble, Check, ChevronLeft, Clock, DoorOpen, Droplets, Eye, Fan, Flame, Hand, Heater, House, Info, Leaf, MousePointerClick,
  Plug, Plus, Snowflake, Sofa, Sparkles, Sun, Thermometer, UserRound, Wind, X,
} from 'lucide-react';
import { GlassButton } from '../../../components/ui/GlassButton';
import { GlassList } from '../../../components/ui/GlassList';
import { GlassChoiceRows, GlassListRow } from '../../../components/ui/GlassListRow';
import { GlassSearchField } from '../../../components/ui/GlassSearchField';
import { GlassSegmented } from '../../../components/ui/GlassSegmented';
import { GlassStepper } from '../../../components/ui/GlassStepper';
import { GlassSwitch } from '../../../components/ui/GlassSwitch';
import { useI18n } from '../../../i18n/I18nProvider';
import { resolveOverlayThemeClass } from '../../../components/ui/portalTheme';
import type { ClimateHouseConfig } from '../climateModel';
import { entityChoices, entityLabel, type EntityUse } from '../climateSettingsDraft';
import {
  PLANT_SOURCES, SETUP_PROFILES, SETUP_SOURCES, SETUP_STEPS, SETUP_WEEKS, TEMP_MAX, TEMP_MIN,
  buildClimateConfig, chosenRooms, readSetupDraft, regulable, stepBlocked, suggestAnswers, writeSetupDraft,
  type PlantSource, type SetupAnswers, type SetupHouse, type SetupProfile, type SetupSource, type SetupWeek,
} from './climateSetupModel';
import { useClimateSetupCopy, type ClimateSetupCopy } from './climateSetupCopy';
import './climateSetup.css';

const SOURCE_ICON: Record<SetupSource, React.ReactNode> = {
  boiler: <Flame size={20} strokeWidth={2.2} />,
  heat_pump: <Fan size={20} strokeWidth={2.2} />,
  stove: <Heater size={20} strokeWidth={2.2} />,
  ac: <AirVent size={20} strokeWidth={2.2} />,
  electric: <Plug size={20} strokeWidth={2.2} />,
};
const SOON_SOURCES = [
  ['split', <AirVent key="split" size={20} strokeWidth={2.2} />],
  ['dehum', <Droplets key="dehum" size={20} strokeWidth={2.2} />],
  ['vmc', <Wind key="vmc" size={20} strokeWidth={2.2} />],
] as const;
const PROFILE_ICON: Record<SetupProfile, React.ReactNode> = {
  comfort: <Sofa size={17} strokeWidth={2.2} />,
  eco: <Leaf size={17} strokeWidth={2.2} />,
  night: <BedDouble size={17} strokeWidth={2.2} />,
};
const PROFILE_COLOR: Record<SetupProfile, string> = { comfort: 'var(--fn-climate)', eco: 'var(--glass-ok)', night: 'var(--fn-casa)' };
const TOTAL = SETUP_STEPS.length;
const SQUARE = { iconShape: 'square' as const };

type Pick = { use: 'temperature' | 'device'; areaId: string } | { use: 'generator'; kind: PlantSource };

export type ClimateSetupWizardProps = {
  house: SetupHouse;
  busy: boolean;
  onSave: (config: ClimateHouseConfig) => Promise<boolean>;
  /** Closed: `started` when the Climate was saved. */
  onClose: (started: boolean) => void;
};

function formatTemp(value: number, locale: string) {
  return `${value.toLocaleString(locale, { maximumFractionDigits: 1 })}°`;
}

/** The day of a week as a bar of 24 hours, in the colours of the profiles. */
function WeekBar({ events }: { events: readonly [string, SetupProfile][] }) {
  const minutes = events.map(([time]) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3)));
  return (
    <div className="climate-setup-bar" aria-hidden="true">
      {events.map(([, profile], index) => (
        <i key={index} style={{ flex: (minutes[index + 1] ?? 1440) - minutes[index], background: PROFILE_COLOR[profile] }} />
      ))}
    </div>
  );
}

/**
 * Configura of the Climate (docs/design/sezioni/clima-configurazione.html, chosen 2026-12-10): the
 * whole screen on the phone, a window in the middle on the desktop with the steps at the left. One
 * question per step, the answer proposed from Home Assistant; what comes later is shown and disabled.
 */
export default function ClimateSetupWizard({ house, busy, onSave, onClose }: ClimateSetupWizardProps) {
  const s = useClimateSetupCopy();
  const { locale } = useI18n();
  const draft = useMemo(readSetupDraft, []);
  const [answers, setAnswers] = useState<SetupAnswers>(() => draft?.answers ?? suggestAnswers(house));
  const [step, setStep] = useState(() => Math.min(Math.max(draft?.step ?? 0, 0), TOTAL - 1));
  const [room, setRoom] = useState(() => draft?.room ?? 0);
  const [pick, setPick] = useState<Pick | null>(null);
  const [search, setSearch] = useState('');
  const [note, setNote] = useState('');
  const [failed, setFailed] = useState(false);
  const [themeClass] = useState(resolveOverlayThemeClass);
  const screenRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const id = SETUP_STEPS[step];
  const rooms = chosenRooms(answers);
  const roomIndex = Math.min(room, Math.max(rooms.length - 1, 0));
  const label = (entityId: string) => entityLabel(entityId, house.states, house.registry);
  const change = (edit: (next: SetupAnswers) => void) => {
    setAnswers((current) => {
      const next = structuredClone(current);
      edit(next);
      return next;
    });
    setFailed(false);
  };
  const soon = () => setNote(s('soonToast'));

  useEffect(() => {
    screenRef.current?.focus();
  }, []);
  useEffect(() => {
    bodyRef.current?.scrollTo?.({ top: 0 });
  }, [step, roomIndex, pick]);
  useEffect(() => {
    if (!note) return undefined;
    const timer = window.setTimeout(() => setNote(''), 2400);
    return () => window.clearTimeout(timer);
  }, [note]);

  const close = () => {
    writeSetupDraft({ step, room: roomIndex, answers });
    onClose(false);
  };
  const goTo = (next: number) => {
    setPick(null);
    setSearch('');
    setRoom(0);
    setStep(next);
  };
  const back = () => {
    if (pick) return setPick(null);
    if (id === 'room' && roomIndex > 0) return setRoom(roomIndex - 1);
    if (step > 0) goTo(step - 1);
  };
  const start = async () => {
    const names = { comfort: s('profile.comfort'), eco: s('profile.eco'), night: s('profile.night') };
    if (await onSave(buildClimateConfig(answers, house, names))) {
      writeSetupDraft(null);
      onClose(true);
    } else {
      setFailed(true);
    }
  };
  const next = () => {
    if (id === 'room' && roomIndex < rooms.length - 1) return setRoom(roomIndex + 1);
    if (id === 'summary') return void start();
    goTo(step + 1);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (pick) setPick(null);
        else close();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  let title = '';
  let text = '';
  let content: React.ReactNode = null;
  let goLabel = s('continue');

  if (pick) {
    const use: EntityUse = pick.use;
    const target = pick.use === 'generator' ? null : answers.rooms.find((item) => item.areaId === pick.areaId);
    const current = pick.use === 'generator' ? answers.plant[pick.kind] : pick.use === 'temperature' ? target?.sensor : target?.device;
    const { choices, more } = entityChoices(house.states, house.registry, use, search);
    const NONE = '__none__';
    const options = [
      ...(pick.use === 'temperature' ? [] : [{ value: NONE, label: s('pick.none') }]),
      ...choices.map((item) => ({ value: item.id, label: item.label, note: item.id })),
    ];
    title = pick.use === 'generator' ? s('pick.generator', { name: s(`src.${pick.kind}`) }) : s(pick.use === 'temperature' ? 'pick.temperature' : 'pick.device');
    content = (
      <div className="climate-setup-stack" data-testid="climate-setup-pick">
        <GlassSearchField value={search} onChange={setSearch} label={s('pick.search')} clearLabel={s('pick.clear')} />
        {options.length ? (
          <GlassChoiceRows
            ariaLabel={title}
            options={options}
            value={current ?? NONE}
            onChange={(value) => {
              const entityId = value === NONE ? null : value;
              change((draftAnswers) => {
                if (pick.use === 'generator') draftAnswers.plant[pick.kind] = entityId;
                const item = pick.use === 'generator' ? null : draftAnswers.rooms.find((row) => row.areaId === pick.areaId);
                if (item && pick.use === 'temperature') {
                  item.sensor = entityId;
                  item.on = Boolean(entityId);
                }
                if (item && pick.use === 'device') {
                  item.device = entityId;
                  item.regulate = Boolean(entityId && regulable(house.states, entityId));
                }
              });
              setPick(null);
              setSearch('');
            }}
          />
        ) : (
          <p className="climate-setup-note">{s('pick.empty')}</p>
        )}
        {more ? <p className="climate-setup-note">{s('pick.more')}</p> : null}
      </div>
    );
    goLabel = '';
  } else if (id === 'plant') {
    title = s('plant.title');
    text = s('plant.text');
    content = (
      <div className="climate-setup-tiles" role="group" aria-label={title}>
        {SETUP_SOURCES.map((source) => {
          const on = answers.sources.includes(source);
          return (
            <button
              key={source}
              type="button"
              className={clsx('climate-setup-tile', on && 'is-on')}
              aria-pressed={on}
              onClick={() => change((draftAnswers) => {
                draftAnswers.sources = on ? draftAnswers.sources.filter((item) => item !== source) : SETUP_SOURCES.filter((item) => item === source || draftAnswers.sources.includes(item));
              })}
            >
              <span className="climate-setup-tile-icon" aria-hidden="true">{SOURCE_ICON[source]}</span>
              <span className="climate-setup-tile-check" aria-hidden="true">{on ? <Check size={13} strokeWidth={3} /> : null}</span>
              <b>{s(`src.${source}`)}</b>
              <span>{s(`src.${source}Note`)}</span>
            </button>
          );
        })}
        {SOON_SOURCES.map(([key, icon]) => (
          <button key={key} type="button" className="climate-setup-tile is-soon" aria-disabled="true" onClick={soon}>
            <span className="climate-setup-tile-icon" aria-hidden="true">{icon}</span>
            <b>{s(`src.${key}`)}</b>
            <span className="climate-setup-tag">{s('soon')}</span>
          </button>
        ))}
      </div>
    );
  } else if (id === 'link') {
    const plant = PLANT_SOURCES.filter((kind) => answers.sources.includes(kind));
    title = s('link.title');
    text = s(plant.length ? 'link.text' : 'link.textNone');
    content = (
      <div className="climate-setup-stack">
        {plant.map((kind) => {
          const entityId = answers.plant[kind];
          return (
            <GlassList key={kind} caption={s(`src.${kind}`)}>
              <GlassListRow
                title={entityId ? label(entityId) : s('link.choose')}
                note={entityId ?? s('link.notFound')}
                icon={SOURCE_ICON[kind]}
                {...SQUARE}
                tone="climate"
                value={<span className={entityId ? 'climate-setup-found' : 'climate-setup-missing'}>{s(entityId ? 'link.found' : 'link.missing')}</span>}
                opens
                onPress={() => setPick({ use: 'generator', kind })}
              />
              {kind === 'boiler' ? (
                <GlassListRow
                  title={s('link.water')}
                  note={s('link.waterNote')}
                  icon={<Droplets size={17} strokeWidth={2.2} />}
                  {...SQUARE}
                  iconColor="var(--fn-water)"
                  trailing={<GlassSwitch label={s('link.water')} checked={answers.water} onChange={(on: boolean) => change((draftAnswers) => { draftAnswers.water = on; })} />}
                />
              ) : null}
              {kind === 'boiler' ? <SoonRow s={s} icon={<Thermometer size={17} strokeWidth={2.2} />} title={s('link.supply')} note={s('link.supplyNote')} onPress={soon} /> : null}
            </GlassList>
          );
        })}
        {answers.sources.includes('ac') ? (
          <p className="climate-setup-callout"><AirVent size={20} strokeWidth={2.2} aria-hidden="true" /><span>{s('link.acNote')}</span></p>
        ) : null}
      </div>
    );
  } else if (id === 'rooms') {
    title = s('rooms.title');
    text = s('rooms.text');
    content = answers.rooms.length ? (
      <GlassList ariaLabel={title} footer={s('rooms.count', { on: rooms.length, all: answers.rooms.length })}>
        {answers.rooms.map((item) => (
          <GlassListRow
            key={item.areaId}
            title={item.name}
            note={item.sensor ? (item.device ? s('rooms.sensorDevice', { device: label(item.device) }) : s('rooms.sensorOnly')) : <span className="climate-setup-missing">{s('rooms.noSensor')}</span>}
            icon={<House size={17} strokeWidth={2.2} />}
            {...SQUARE}
            tone="climate"
            trailing={
              <GlassSwitch
                label={item.name}
                checked={item.on && Boolean(item.sensor)}
                disabled={!item.sensor}
                onChange={(on: boolean) => change((draftAnswers) => {
                  const target = draftAnswers.rooms.find((row) => row.areaId === item.areaId);
                  if (target) target.on = on;
                })}
              />
            }
          />
        ))}
      </GlassList>
    ) : (
      <p className="climate-setup-callout"><House size={20} strokeWidth={2.2} aria-hidden="true" /><span>{s('rooms.none')}</span></p>
    );
  } else if (id === 'room') {
    const item = rooms[roomIndex];
    title = s('room.title');
    text = s('room.text');
    if (item) {
      const canRegulate = Boolean(item.device && regulable(house.states, item.device));
      const nextRoom = rooms[roomIndex + 1];
      if (nextRoom) goLabel = s('nextRoom', { name: nextRoom.name });
      content = (
        <div className="climate-setup-stack">
          <div className="climate-setup-room">
            <span className="climate-setup-room-icon" aria-hidden="true"><House size={26} strokeWidth={2} /></span>
            <div>
              <b>{item.name}</b>
              <span>{s('room.of', { n: roomIndex + 1, total: rooms.length })}</span>
            </div>
          </div>
          <GlassList ariaLabel={item.name}>
            <GlassListRow title={s('room.sensor')} note={item.sensor ? label(item.sensor) : undefined} icon={<Thermometer size={17} strokeWidth={2.2} />} {...SQUARE} iconColor="var(--fn-climate)" opens onPress={() => setPick({ use: 'temperature', areaId: item.areaId })} />
            <GlassListRow title={s('room.device')} note={item.device ? label(item.device) : s('room.deviceNone')} icon={item.device ? <AirVent size={17} strokeWidth={2.2} /> : <Plus size={17} strokeWidth={2.4} />} {...SQUARE} tone={item.device ? 'climate' : 'tool'} opens onPress={() => setPick({ use: 'device', areaId: item.areaId })} />
            {item.device ? (
              <GlassListRow
                title={s('room.regulate')}
                note={s(canRegulate ? 'room.regulateNote' : 'room.regulateNo')}
                icon={<MousePointerClick size={17} strokeWidth={2.2} />}
                {...SQUARE}
                iconColor="var(--glass-ok)"
                trailing={
                  <GlassSwitch
                    label={s('room.regulate')}
                    checked={item.regulate && canRegulate}
                    disabled={!canRegulate}
                    onChange={(on: boolean) => change((draftAnswers) => {
                      const target = draftAnswers.rooms.find((row) => row.areaId === item.areaId);
                      if (target) target.regulate = on;
                    })}
                  />
                }
              />
            ) : null}
            <SoonRow s={s} icon={<DoorOpen size={17} strokeWidth={2.2} />} title={s('room.windows')} note={s('room.windowsNote')} onPress={soon} />
          </GlassList>
          <div className="climate-setup-pager" role="group" aria-label={s('rail.room')}>
            {rooms.map((other, index) => (
              <button key={other.areaId} type="button" className={clsx(index === roomIndex && 'is-on', index < roomIndex && 'is-done')} aria-current={index === roomIndex ? 'step' : undefined} onClick={() => setRoom(index)}>
                {other.name}
              </button>
            ))}
          </div>
        </div>
      );
    }
  } else if (id === 'temps') {
    title = s('temps.title');
    text = s('temps.text');
    content = (
      <div className="climate-setup-stack">
        <GlassSegmented
          ariaLabel={title}
          value="winter"
          onChange={(value) => (value === 'summer' ? soon() : undefined)}
          options={[
            { value: 'winter', label: s('temps.winter'), icon: <Sun size={16} strokeWidth={2.2} /> },
            { value: 'summer', label: `${s('temps.summer')} · ${s('soon')}`, icon: <Snowflake size={16} strokeWidth={2.2} /> },
          ]}
        />
        <GlassList ariaLabel={title}>
          {SETUP_PROFILES.map((profile) => (
            <GlassListRow
              key={profile}
              title={s(`profile.${profile}`)}
              note={s(`profile.${profile}Note`)}
              icon={PROFILE_ICON[profile]}
              {...SQUARE}
              iconColor={PROFILE_COLOR[profile]}
              trailing={
                <GlassStepper
                  value={answers.temps[profile]}
                  min={TEMP_MIN}
                  max={TEMP_MAX}
                  step={0.5}
                  className="climate-setup-stepper"
                  label={s(`profile.${profile}`)}
                  decreaseLabel={s('less')}
                  increaseLabel={s('more')}
                  format={(value) => formatTemp(value, locale)}
                  onValueChange={(value) => change((draftAnswers) => { draftAnswers.temps[profile] = value; })}
                />
              }
            />
          ))}
          <SoonRow s={s} icon={<UserRound size={17} strokeWidth={2.2} />} title={s('temps.away')} note={s('temps.awayNote')} onPress={soon} />
        </GlassList>
      </div>
    );
  } else if (id === 'week') {
    const plan = SETUP_WEEKS[answers.week];
    title = s('week.title');
    text = s('week.text');
    content = (
      <div className="climate-setup-stack">
        <GlassChoiceRows<SetupWeek>
          ariaLabel={title}
          options={(['work', 'home', 'later'] as const).map((week) => ({ value: week, label: s(`week.${week}`), note: s(`week.${week}Note`) }))}
          value={answers.week}
          onChange={(week) => change((draftAnswers) => { draftAnswers.week = week; })}
        />
        {answers.week !== 'later' ? (
          <div className="climate-setup-week">
            {([['week.weekdays', plan.weekdays], ['week.weekend', plan.weekend]] as const).map(([key, events]) => (
              <div key={key} className="climate-setup-day">
                <span>{s(key)}</span>
                <WeekBar events={events} />
                <small>{events.slice(1).map(([time, profile]) => `${time} ${s(`profile.${profile}`)}`).join(' · ')}</small>
              </div>
            ))}
            <div className="climate-setup-legend">
              {SETUP_PROFILES.map((profile) => (
                <span key={profile}><i style={{ background: PROFILE_COLOR[profile] }} />{s(`profile.${profile}`)} {formatTemp(answers.temps[profile], locale)}</span>
              ))}
            </div>
          </div>
        ) : null}
        <GlassList ariaLabel={s('week.special')}>
          <SoonRow s={s} icon={<Sparkles size={17} strokeWidth={2.2} />} title={s('week.special')} note={s('week.specialNote')} onPress={soon} />
        </GlassList>
      </div>
    );
  } else if (id === 'command') {
    title = s('cmd.title');
    text = s('cmd.text');
    content = (
      <div className="climate-setup-stack">
        <p className="climate-setup-callout"><Info size={20} strokeWidth={2.2} aria-hidden="true" /><span>{s('cmd.beta')}</span></p>
        <GlassChoiceRows
          ariaLabel={title}
          options={(['watch', 'confirm'] as const).map((command) => ({ value: command, label: s(`cmd.${command}`), note: s(`cmd.${command}Note`), icon: command === 'watch' ? <Eye size={17} strokeWidth={2.2} /> : <MousePointerClick size={17} strokeWidth={2.2} /> }))}
          value={answers.command}
          onChange={(command) => change((draftAnswers) => { draftAnswers.command = command; })}
        />
        <GlassList ariaLabel={s('cmd.auto')}>
          <SoonRow s={s} icon={<Sparkles size={17} strokeWidth={2.2} />} title={s('cmd.auto')} note={s('cmd.autoNote')} onPress={soon} />
        </GlassList>
        <GlassList caption={s('cmd.when')}>
          <SoonRow s={s} icon={<DoorOpen size={17} strokeWidth={2.2} />} title={s('cmd.window')} note={s('cmd.windowNote')} onPress={soon} />
          <SoonRow s={s} icon={<UserRound size={17} strokeWidth={2.2} />} title={s('cmd.away')} note={s('cmd.awayNote')} onPress={soon} />
          <SoonRow s={s} icon={<Hand size={17} strokeWidth={2.2} />} title={s('cmd.hand')} note={s('cmd.handNote')} onPress={soon} />
        </GlassList>
      </div>
    );
  } else {
    const sources = SETUP_SOURCES.filter((source) => answers.sources.includes(source)).map((source) => s(`src.${source}`)).join(', ');
    const watchOnly = rooms.filter((item) => !item.device).map((item) => item.name);
    const rows: [string, React.ReactNode, string, string, number][] = [
      ['plant', <Flame key="p" size={17} strokeWidth={2.2} />, s('sum.plant'), sources, 0],
      ['rooms', <House key="r" size={17} strokeWidth={2.2} />, s('sum.rooms'), s('sum.roomsValue', { count: rooms.length, devices: rooms.length - watchOnly.length }), 2],
      ['temps', <Thermometer key="t" size={17} strokeWidth={2.2} />, s('sum.temps'), SETUP_PROFILES.map((profile) => `${s(`profile.${profile}`)} ${formatTemp(answers.temps[profile], locale)}`).join(' · '), 4],
      ['week', <Clock key="w" size={17} strokeWidth={2.2} />, s('sum.week'), s(`week.${answers.week}`), 5],
      ['command', <MousePointerClick key="c" size={17} strokeWidth={2.2} />, s('sum.command'), s(`cmd.${answers.command}`), 6],
    ];
    title = s('sum.title');
    text = s('sum.text');
    goLabel = busy ? s('saving') : s('start');
    content = (
      <div className="climate-setup-stack">
        <GlassList ariaLabel={title}>
          {rows.map(([key, icon, name, value, target]) => (
            <GlassListRow key={key} title={name} note={value} icon={icon} {...SQUARE} tone="climate" action={{ label: s('sum.edit'), ariaLabel: s('sum.editName', { name }), onPress: () => goTo(target) }} />
          ))}
        </GlassList>
        {watchOnly.length ? <p className="climate-setup-callout"><Eye size={20} strokeWidth={2.2} aria-hidden="true" /><span>{s('sum.watchOnly', { rooms: watchOnly.join(', ') })}</span></p> : null}
      </div>
    );
  }

  const blocked = stepBlocked(answers, id) || (id === 'room' && !rooms.length);
  const railStep = (name: (typeof SETUP_STEPS)[number]) => s(`rail.${name}`);

  return createPortal(
    <div className={clsx('climate-setup', themeClass)} data-fn="climate">
      <div
        ref={screenRef}
        className="climate-setup-window"
        role="dialog"
        aria-modal="true"
        aria-label={s('title')}
        tabIndex={-1}
        data-testid="climate-setup"
      >
        <nav className="climate-setup-rail" aria-label={s('title')}>
          <h2>{s('title')}</h2>
          {SETUP_STEPS.map((name, index) => (
            <button
              key={name}
              type="button"
              className={clsx(index === step && 'is-on', index < step && 'is-done')}
              aria-current={index === step ? 'step' : undefined}
              disabled={index > step}
              onClick={() => goTo(index)}
            >
              <span className="climate-setup-rail-n">{index < step ? <Check size={13} strokeWidth={3} /> : index + 1}</span>
              {railStep(name)}
            </button>
          ))}
        </nav>
        <div className="climate-setup-main">
          <header className="climate-setup-head">
            {step > 0 || pick || (id === 'room' && roomIndex > 0) ? (
              <button type="button" className="climate-setup-round" aria-label={s('back')} onClick={back}><ChevronLeft size={20} strokeWidth={2.4} /></button>
            ) : (
              <span className="climate-setup-round is-empty" aria-hidden="true" />
            )}
            <div className="climate-setup-progress">
              <small>{s('stepOf', { step: step + 1, total: TOTAL })}</small>
              <span className="climate-setup-dots" aria-hidden="true">
                {SETUP_STEPS.map((name, index) => <i key={name} className={clsx(index <= step && 'is-on')} />)}
              </span>
            </div>
            <button type="button" className="climate-setup-round" aria-label={s('close')} onClick={close}><X size={18} strokeWidth={2.4} /></button>
          </header>
          <div ref={bodyRef} className="climate-setup-body">
            <h3 className="climate-setup-title">{title}</h3>
            {text ? <p className="climate-setup-text">{text}</p> : null}
            {content}
          </div>
          {goLabel ? (
            <footer className="climate-setup-foot">
              {failed ? <p className="climate-setup-error" role="alert">{s('saveFailed')}</p> : null}
              <GlassButton variant="pill" className="climate-setup-go" disabled={blocked || busy} onClick={next} data-testid="climate-setup-next">
                {goLabel}
              </GlassButton>
            </footer>
          ) : null}
          {note ? <p className="climate-setup-toast" role="status">{note}</p> : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function SoonRow({ s, icon, title, note, onPress }: { s: ClimateSetupCopy; icon: React.ReactNode; title: string; note: string; onPress: () => void }) {
  return (
    <GlassListRow
      className="climate-setup-soon"
      title={title}
      note={note}
      icon={icon}
      iconShape="square"
      tone="tool"
      muted
      value={<span className="climate-setup-tag">{s('soon')}</span>}
      onPress={onPress}
      ariaLabel={`${title}: ${s('soonToast')}`}
    />
  );
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import {
  AlertTriangle, Bot, Check, ChevronLeft, CloudRain, CloudSunRain, Clock, Droplets, Flower2, Gauge, LeafyGreen, Play, Sprout, Sun, Trees, Waves, X,
} from 'lucide-react';
import { GlassButton } from '../../../ui/GlassButton';
import { GlassChips } from '../../../ui/GlassChips';
import { GlassList } from '../../../ui/GlassList';
import { GlassListRow } from '../../../ui/GlassListRow';
import { GlassStepper } from '../../../ui/GlassStepper';
import { GlassSwitch } from '../../../ui/GlassSwitch';
import { GlassTextInput } from '../../../ui/GlassTextInput';
import { GlassTimePicker } from '../../../ui/GlassTimePicker';
import { resolveOverlayThemeClass } from '../../../ui/portalTheme';
import type { IrrigationConfigurationModel } from '../irrigationConfigurationModel';
import {
  MINUTES_MIN, SETUP_DAYS, SETUP_STEPS, SETUP_TIMES, ZONE_KINDS,
  buildIrrigationConfig, chosenZones, firstRunDay, hasLegacyAutomations, readSetupDraft, stepBlocked, suggestAnswers, totalMinutes, valveLabel, writeSetupDraft,
  type SetupAnswers, type SetupDay, type SetupGarden, type ZoneKind,
} from './irrigationSetupModel';
import { useIrrigationSetupCopy, type IrrigationSetupCopy } from './irrigationSetupCopy';
import '../../../../pages/climate/setup/climateSetup.css';
import './irrigationSetup.css';

const KIND_ICON: Record<ZoneKind, (size: number) => React.ReactNode> = {
  lawn: (size) => <Sprout size={size} strokeWidth={2.2} />,
  veg: (size) => <LeafyGreen size={size} strokeWidth={2.2} />,
  beds: (size) => <Flower2 size={size} strokeWidth={2.2} />,
  hedge: (size) => <Trees size={size} strokeWidth={2.2} />,
};
const TOTAL = SETUP_STEPS.length;
const SQUARE = { iconShape: 'square' as const };
const OTHER = 'other';

export type IrrigationSetupWizardProps = {
  garden: SetupGarden;
  busy: boolean;
  /** Saves the configuration; `legacyOff` asks to switch off the old automations too. */
  onSave: (config: IrrigationConfigurationModel, legacyOff: boolean) => Promise<boolean>;
  /** Closed: `started` when the Irrigation was saved. */
  onClose: (started: boolean) => void;
};

/**
 * Configura of the Irrigation (docs/design/sezioni/irrigazione-configurazione.html, chosen 2026-12-10:
 * minutes in each zone, the first program by days and time). The frame of the Climate's guide (DESIGN.md
 * §5): the whole screen on the phone, a window in the middle on the desktop with the steps at the left,
 * one screen for each zone, what comes later shown and disabled.
 */
export default function IrrigationSetupWizard({ garden, busy, onSave, onClose }: IrrigationSetupWizardProps) {
  const s = useIrrigationSetupCopy();
  const draft = useMemo(readSetupDraft, []);
  const [answers, setAnswers] = useState<SetupAnswers>(() => draft?.answers ?? suggestAnswers(garden));
  const [step, setStep] = useState(() => Math.min(Math.max(draft?.step ?? 0, 0), TOTAL - 1));
  const [zone, setZone] = useState(() => draft?.zone ?? 0);
  const [otherTime, setOtherTime] = useState(() => !(SETUP_TIMES as readonly string[]).includes(draft?.answers.time ?? '06:00'));
  const [note, setNote] = useState('');
  const [failed, setFailed] = useState(false);
  const [now] = useState(() => new Date());
  const [themeClass] = useState(resolveOverlayThemeClass);
  const screenRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const id = SETUP_STEPS[step];
  const zones = chosenZones(answers);
  const zoneIndex = Math.min(zone, Math.max(zones.length - 1, 0));
  const legacyCount = garden.legacyAutomations.length;
  const legacy = hasLegacyAutomations(garden);
  const change = (edit: (next: SetupAnswers) => void) => {
    setAnswers((current) => {
      const next = structuredClone(current);
      edit(next);
      return next;
    });
    setFailed(false);
  };
  const soon = () => setNote(s('soonToast'));
  const dayList = (days: readonly SetupDay[]) =>
    days.length === 7 ? s('days.every') : SETUP_DAYS.filter((day) => days.includes(day)).map((day) => s(`day.${day}`)).join(', ');

  useEffect(() => {
    screenRef.current?.focus();
  }, []);
  useEffect(() => {
    bodyRef.current?.scrollTo?.({ top: 0 });
  }, [step, zoneIndex]);
  useEffect(() => {
    if (!note) return undefined;
    const timer = window.setTimeout(() => setNote(''), 2400);
    return () => window.clearTimeout(timer);
  }, [note]);

  const close = () => {
    writeSetupDraft({ step, zone: zoneIndex, answers });
    onClose(false);
  };
  const goTo = (next: number) => {
    setZone(0);
    setStep(next);
  };
  const back = () => {
    if (id === 'zone' && zoneIndex > 0) return setZone(zoneIndex - 1);
    if (step > 0) goTo(step - 1);
  };
  const start = async () => {
    if (await onSave(buildIrrigationConfig(answers, garden.document, s('programName')), answers.legacyOff && legacy)) {
      writeSetupDraft(null);
      onClose(true);
    } else {
      setFailed(true);
    }
  };
  const next = () => {
    if (id === 'zone' && zoneIndex < zones.length - 1) return setZone(zoneIndex + 1);
    if (id === 'summary') return void start();
    goTo(step + 1);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  let title = '';
  let text = '';
  let content: React.ReactNode = null;
  let goLabel = s('continue');

  if (id === 'valves') {
    title = s('valves.title');
    text = s('valves.text');
    const count = zones.length;
    if (count) goLabel = count === 1 ? s('continueValve') : s('continueValves', { count });
    content = (
      <div className="climate-setup-stack">
        {answers.valves.length ? (
          <GlassList ariaLabel={title} footer={s('valves.missing')}>
            {answers.valves.map((entityId) => {
              const on = answers.chosen.includes(entityId);
              const name = valveLabel(garden.states, entityId);
              return (
                <GlassListRow
                  key={entityId}
                  title={name}
                  note={entityId}
                  icon={<Waves size={17} strokeWidth={2.2} />}
                  {...SQUARE}
                  tone={on ? 'irrigation' : 'tool'}
                  trailing={
                    <GlassSwitch
                      label={name}
                      checked={on}
                      onChange={(checked: boolean) => change((draftAnswers) => {
                        draftAnswers.chosen = checked ? [...draftAnswers.chosen, entityId] : draftAnswers.chosen.filter((item) => item !== entityId);
                      })}
                    />
                  }
                />
              );
            })}
          </GlassList>
        ) : (
          <p className="climate-setup-callout"><Waves size={20} strokeWidth={2.2} aria-hidden="true" /><span>{s('valves.none')}</span></p>
        )}
        <GlassList ariaLabel={s('valves.pump')}>
          <SoonRow s={s} icon={<Droplets size={17} strokeWidth={2.2} />} title={s('valves.pump')} note={s('valves.pumpNote')} onPress={soon} />
        </GlassList>
      </div>
    );
  } else if (id === 'zone') {
    const item = zones[zoneIndex];
    title = s('zone.title');
    text = s('zone.text');
    if (item) {
      const nextZone = zones[zoneIndex + 1];
      if (nextZone) goLabel = s('nextZone', { name: nextZone.name || '…' });
      const edit = (apply: (target: SetupAnswers['zones'][string]) => void) =>
        change((draftAnswers) => {
          const target = draftAnswers.zones[item.entityId];
          if (target) apply(target);
        });
      const maximum = Math.max(MINUTES_MIN, Number(garden.document.settings.maximumManualDurationMin) || 60);
      content = (
        <div className="climate-setup-stack">
          <div className="climate-setup-room">
            <span className="climate-setup-room-icon" aria-hidden="true">{KIND_ICON[item.kind](26)}</span>
            <div>
              <b>{item.name || '…'}</b>
              <span>{s('zone.of', { n: zoneIndex + 1, total: zones.length, valve: valveLabel(garden.states, item.entityId) })}</span>
            </div>
          </div>
          <p className="irrigation-setup-label" aria-hidden="true">{s('zone.name')}</p>
          <GlassTextInput
            key={item.entityId}
            label={s('zone.name')}
            value={item.name}
            onInput={(value) => edit((target) => void (target.name = value))}
            onCommit={(value) => edit((target) => void (target.name = value.trim()))}
            clearLabel={s('clear')}
            describeProblem={() => s('problem.name')}
            minLength={1}
            maxLength={80}
          />
          <p className="irrigation-setup-label">{s('zone.kind')}</p>
          <div className="climate-setup-tiles irrigation-setup-kinds" role="radiogroup" aria-label={s('zone.kind')}>
            {ZONE_KINDS.map((kind) => {
              const on = item.kind === kind;
              return (
                <button
                  key={kind}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className={clsx('climate-setup-tile', on && 'is-on')}
                  onClick={() => edit((target) => {
                    target.kind = kind;
                  })}
                >
                  <span className="climate-setup-tile-icon" aria-hidden="true">{KIND_ICON[kind](20)}</span>
                  <b>{s(`kind.${kind}`)}</b>
                </button>
              );
            })}
          </div>
          <GlassList ariaLabel={s('zone.minutes')}>
            <GlassListRow
              title={s('zone.minutes')}
              note={s(`kind.${item.kind}Note`)}
              icon={<Clock size={17} strokeWidth={2.2} />}
              {...SQUARE}
              tone="irrigation"
              trailing={
                <GlassStepper
                  value={item.minutes}
                  min={MINUTES_MIN}
                  max={maximum}
                  step={1}
                  className="climate-setup-stepper"
                  label={s('zone.minutes')}
                  decreaseLabel={s('less')}
                  increaseLabel={s('more')}
                  format={(value) => s('zone.minutesValue', { n: value })}
                  onValueChange={(value) => edit((target) => void (target.minutes = value))}
                />
              }
            />
          </GlassList>
          <GlassList ariaLabel={s('zone.test')}>
            <SoonRow s={s} icon={<Play size={17} strokeWidth={2.2} />} title={s('zone.test')} note={s('zone.testNote')} onPress={soon} />
            <SoonRow s={s} icon={<Gauge size={17} strokeWidth={2.2} />} title={s('zone.flow')} note={s('zone.flowNote')} onPress={soon} />
            <SoonRow s={s} icon={<Droplets size={17} strokeWidth={2.2} />} title={s('zone.soil')} note={s('zone.soilNote')} onPress={soon} />
          </GlassList>
          <div className="climate-setup-pager" role="group" aria-label={s('rail.zone')}>
            {zones.map((other, index) => (
              <button key={other.entityId} type="button" className={clsx(index === zoneIndex && 'is-on', index < zoneIndex && 'is-done')} aria-current={index === zoneIndex ? 'step' : undefined} onClick={() => setZone(index)}>
                {other.name || '…'}
              </button>
            ))}
          </div>
        </div>
      );
    }
  } else if (id === 'program') {
    title = s('program.title');
    text = s('program.text', { n: totalMinutes(answers) });
    const timeChoice = otherTime ? OTHER : answers.time;
    content = (
      <div className="climate-setup-stack">
        <p className="irrigation-setup-label">{s('program.days')}</p>
        <div className="irrigation-setup-days" role="group" aria-label={s('program.days')}>
          {SETUP_DAYS.map((day) => {
            const on = answers.days.includes(day);
            return (
              <button
                key={day}
                type="button"
                aria-pressed={on}
                aria-label={s(`day.${day}`)}
                onClick={() => change((draftAnswers) => {
                  draftAnswers.days = on ? draftAnswers.days.filter((item) => item !== day) : SETUP_DAYS.filter((item) => item === day || draftAnswers.days.includes(item));
                })}
              >
                {s(`dayShort.${day}`)}
              </button>
            );
          })}
        </div>
        <p className="irrigation-setup-label">{s('program.time')}</p>
        <GlassChips<string>
          ariaLabel={s('program.time')}
          options={[...SETUP_TIMES.map((time) => ({ value: time, label: time })), { value: OTHER, label: otherTime ? answers.time : s('program.otherTime') }]}
          value={timeChoice}
          onChange={(value) => {
            if (value === OTHER) {
              setOtherTime(true);
              return;
            }
            setOtherTime(false);
            change((draftAnswers) => void (draftAnswers.time = value));
          }}
        />
        {otherTime ? (
          <GlassTimePicker
            label={s('program.time')}
            value={answers.time}
            onChange={(value) => change((draftAnswers) => void (draftAnswers.time = value))}
            hoursLabel={s('program.hours')}
            minutesLabel={s('program.minutes')}
            moreLabel={s('more')}
            lessLabel={s('less')}
          />
        ) : null}
        <p className="climate-setup-note">{s('program.timeNote')}</p>
        <GlassList ariaLabel={s('program.season')}>
          <SoonRow s={s} icon={<Sun size={17} strokeWidth={2.2} />} title={s('program.season')} note={s('program.seasonNote')} onPress={soon} />
        </GlassList>
      </div>
    );
  } else if (id === 'rain') {
    title = s('rain.title');
    text = s('rain.text');
    const sensor = answers.rainSensor;
    content = (
      <div className="climate-setup-stack">
        <GlassList ariaLabel={s('rain.stop')}>
          <GlassListRow
            title={s('rain.stop')}
            note={sensor ? s('rain.found', { name: valveLabel(garden.states, sensor) }) : <span className="climate-setup-missing">{s('rain.none')}</span>}
            icon={<CloudRain size={17} strokeWidth={2.2} />}
            {...SQUARE}
            iconColor="var(--fn-rain)"
            trailing={<GlassSwitch label={s('rain.stop')} checked={answers.rain && Boolean(sensor)} disabled={!sensor} onChange={(on: boolean) => change((draftAnswers) => void (draftAnswers.rain = on))} />}
          />
        </GlassList>
        {legacy ? (
          <GlassList ariaLabel={s('rain.legacy')} footer={s('rain.legacyCaption')}>
            <GlassListRow
              title={legacyCount === 1 ? s('rain.legacyOne') : legacyCount > 1 ? s('rain.legacyCount', { count: legacyCount }) : s('rain.legacy')}
              note={s('rain.legacyNote')}
              icon={<AlertTriangle size={17} strokeWidth={2.2} />}
              {...SQUARE}
              tone="warning"
              trailing={<GlassSwitch label={s('rain.legacy')} checked={answers.legacyOff} onChange={(on: boolean) => change((draftAnswers) => void (draftAnswers.legacyOff = on))} />}
            />
          </GlassList>
        ) : null}
        <GlassList caption={s('rain.later')}>
          <SoonRow s={s} icon={<CloudSunRain size={17} strokeWidth={2.2} />} title={s('rain.forecast')} note={s('rain.forecastNote')} onPress={soon} />
          <SoonRow s={s} icon={<Bot size={17} strokeWidth={2.2} />} title={s('rain.mower')} note={s('rain.mowerNote')} onPress={soon} />
        </GlassList>
      </div>
    );
  } else {
    const names = zones.map((item) => item.name).join(', ');
    const first = firstRunDay(answers.days, answers.time, now);
    const rows: [string, React.ReactNode, string, string, number][] = [
      ['zones', <Sprout key="z" size={17} strokeWidth={2.2} />, s('sum.zones'), `${zones.length} · ${names}`, 1],
      ['program', <Clock key="p" size={17} strokeWidth={2.2} />, s('sum.program'), s('sum.programValue', { days: dayList(answers.days), time: answers.time, n: totalMinutes(answers) }), 2],
      ['rain', <CloudRain key="r" size={17} strokeWidth={2.2} />, s('sum.rain'), s(answers.rain && answers.rainSensor ? 'sum.rainOn' : 'sum.rainOff'), 3],
    ];
    title = s('sum.title');
    text = s('sum.text');
    goLabel = busy ? s('saving') : s('start');
    content = (
      <div className="climate-setup-stack">
        <GlassList ariaLabel={title}>
          {rows.map(([key, icon, name, value, target]) => (
            <GlassListRow key={key} title={name} note={value} icon={icon} {...SQUARE} tone="irrigation" action={{ label: s('sum.edit'), ariaLabel: s('sum.editName', { name }), onPress: () => goTo(target) }} />
          ))}
        </GlassList>
        {first ? <p className="climate-setup-callout"><Droplets size={20} strokeWidth={2.2} aria-hidden="true" /><span>{s('sum.first', { day: s(`day.${first}`).toLowerCase(), time: answers.time })}</span></p> : null}
        {legacy ? <p className="climate-setup-note">{s(answers.legacyOff ? 'sum.legacy' : 'sum.legacyKept')}</p> : null}
      </div>
    );
  }

  const blocked = stepBlocked(answers, id) || (id === 'zone' && !zones.length);

  return createPortal(
    <div className={clsx('climate-setup', themeClass)} data-fn="irrigation">
      <div
        ref={screenRef}
        className="climate-setup-window"
        role="dialog"
        aria-modal="true"
        aria-label={s('title')}
        tabIndex={-1}
        data-testid="irrigation-setup"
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
              {s(`rail.${name}`)}
            </button>
          ))}
        </nav>
        <div className="climate-setup-main">
          <header className="climate-setup-head">
            {step > 0 || (id === 'zone' && zoneIndex > 0) ? (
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
          <footer className="climate-setup-foot">
            {failed ? <p className="climate-setup-error" role="alert">{s('saveFailed')}</p> : null}
            <GlassButton variant="pill" className="climate-setup-go" disabled={blocked || busy} onClick={next} data-testid="irrigation-setup-next">
              {goLabel}
            </GlassButton>
          </footer>
          {note ? <p className="climate-setup-toast" role="status">{note}</p> : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function SoonRow({ s, icon, title, note, onPress }: { s: IrrigationSetupCopy; icon: React.ReactNode; title: string; note: string; onPress: () => void }) {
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

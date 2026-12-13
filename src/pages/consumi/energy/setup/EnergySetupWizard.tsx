import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import {
  ArrowDown, ArrowUp, BatteryMedium, Bell, Car, Check, ChevronLeft, Clock, Euro, Gauge, House, Moon, Plug, Sun, Thermometer, UtilityPole, X, Zap,
} from 'lucide-react';
import { GlassButton } from '../../../../components/ui/GlassButton';
import { GlassChoiceRows, GlassListRow } from '../../../../components/ui/GlassListRow';
import { GlassList } from '../../../../components/ui/GlassList';
import { GlassSegmented } from '../../../../components/ui/GlassSegmented';
import { GlassStepper } from '../../../../components/ui/GlassStepper';
import { GlassSwitch } from '../../../../components/ui/GlassSwitch';
import { resolveOverlayThemeClass } from '../../../../components/ui/portalTheme';
import { useI18n } from '../../../../i18n/I18nProvider';
import type { EnergyContract, EnergyPlant, EnergyTariff, EnergyTariffScheme } from '../../../../services/energyCoreClient';
import {
  CONTRACT_CHOICES, PLANT_PARTS, PRICE_KEYS,
  buildEnergyProfile, readEnergySetupDraft, sensorChoices, sensorName, slotsOf, stepBlocked, stepsOf, suggestAnswers, writeEnergySetupDraft,
  type EnergySetupAnswers, type EnergySetupHome, type EnergySetupStep, type PlantPart, type SensorSlot,
} from './energySetupModel';
import { useEnergySetupCopy, type EnergySetupCopy, type EnergySetupCopyKey } from './energySetupCopy';
import '../../../climate/setup/climateSetup.css';
import '../energyPage.css';

const SQUARE = { iconShape: 'square' as const };
const PART_ICON: Record<PlantPart, React.ReactNode> = {
  solar: <Sun size={20} strokeWidth={2.2} />,
  battery: <BatteryMedium size={20} strokeWidth={2.2} />,
  wallbox: <Car size={20} strokeWidth={2.2} />,
};
const GROUP_COLOR: Record<string, string> = {
  grid: 'var(--energy-grid)',
  solar: 'var(--energy-sun)',
  battery: 'var(--energy-battery)',
  wallbox: 'var(--energy-car)',
};

export type EnergySetupWizardProps = {
  home: EnergySetupHome;
  busy: boolean;
  onSave: (profile: { plant: EnergyPlant; tariff: EnergyTariff; contract: EnergyContract }) => Promise<boolean>;
  /** Closed: `started` when Energia was saved. */
  onClose: (started: boolean) => void;
};

/**
 * Configura of Energia (docs/design/sezioni/energia.html, «Configurazione»): the frame of the Climate's guide
 * (DESIGN.md §5): the whole screen on the phone, a window in the middle on the desktop with the steps at the
 * left, what comes later shown and disabled, saved only on «Avvia l'Energia».
 */
export default function EnergySetupWizard({ home, busy, onSave, onClose }: EnergySetupWizardProps) {
  const s = useEnergySetupCopy();
  const { locale } = useI18n();
  const draft = useMemo(readEnergySetupDraft, []);
  const [answers, setAnswers] = useState<EnergySetupAnswers>(() => draft?.answers ?? suggestAnswers(home));
  const steps = stepsOf(answers);
  const [stepId, setStepId] = useState<EnergySetupStep>(() => (draft && stepsOf(draft.answers).includes(draft.step) ? draft.step : 'plant'));
  const [picking, setPicking] = useState<SensorSlot | null>(null);
  const [note, setNote] = useState('');
  const [failed, setFailed] = useState(false);
  const [themeClass] = useState(resolveOverlayThemeClass);
  const screenRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const step = Math.max(0, steps.indexOf(stepId));
  const total = steps.length;
  const fmt = useMemo(() => {
    const one = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const two = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return { one: (value: number) => one.format(value), two: (value: number) => two.format(value) };
  }, [locale]);

  const change = (edit: (next: EnergySetupAnswers) => void) => {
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
  }, [stepId, picking]);
  useEffect(() => {
    if (!note) return undefined;
    const timer = window.setTimeout(() => setNote(''), 2400);
    return () => window.clearTimeout(timer);
  }, [note]);

  const close = () => {
    writeEnergySetupDraft({ step: stepId, answers });
    onClose(false);
  };
  const goTo = (next: EnergySetupStep) => {
    setPicking(null);
    setStepId(next);
  };
  const back = () => {
    if (picking) return setPicking(null);
    if (step > 0) goTo(steps[step - 1]);
  };
  const start = async () => {
    if (await onSave(buildEnergyProfile(answers, home))) {
      writeEnergySetupDraft(null);
      onClose(true);
    } else {
      setFailed(true);
    }
  };
  const next = () => {
    if (stepId === 'summary') return void start();
    goTo(steps[step + 1]);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (picking) setPicking(null);
        else close();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const slots = slotsOf(answers, home.suggestion);
  let title = '';
  let text = '';
  let content: React.ReactNode = null;
  let goLabel = s('continue');

  if (picking) {
    const choices = sensorChoices(home.states, picking.kind);
    const current = answers.sensors[picking.key] ?? '';
    title = s(`role.${picking.key}` as EnergySetupCopyKey);
    text = s(`group.${picking.module}` as EnergySetupCopyKey);
    content = choices.length || !picking.required ? (
      <GlassChoiceRows<string>
        ariaLabel={s('sensors.pick')}
        value={current}
        onChange={(value) => {
          change((target) => void (target.sensors[picking.key] = value || null));
          setPicking(null);
        }}
        options={[
          ...(picking.required ? [] : [{ value: '', label: s('sensors.clear') }]),
          ...choices.map((choice) => ({ value: choice.id, label: choice.name, note: choice.unit ? `${choice.id} · ${choice.unit}` : choice.id })),
        ]}
      />
    ) : (
      <p className="climate-setup-note">{s('sensors.none')}</p>
    );
  } else if (stepId === 'plant') {
    title = s('plant.title');
    text = s('plant.text');
    content = (
      <div className="climate-setup-tiles" role="group" aria-label={title}>
        <div className="climate-setup-tile is-on is-fixed">
          <span className="climate-setup-tile-icon" aria-hidden="true"><UtilityPole size={20} strokeWidth={2.2} /></span>
          <span className="climate-setup-tile-check" aria-hidden="true"><Check size={13} strokeWidth={3} /></span>
          <b>{s('plant.grid')}</b>
          <span>{s('plant.gridNote')}</span>
        </div>
        {PLANT_PARTS.map((part) => {
          const on = answers.has[part];
          return (
            <button
              key={part}
              type="button"
              className={clsx('climate-setup-tile', on && 'is-on')}
              aria-pressed={on}
              onClick={() => change((target) => void (target.has[part] = !on))}
            >
              <span className="climate-setup-tile-icon" aria-hidden="true">{PART_ICON[part]}</span>
              <span className="climate-setup-tile-check" aria-hidden="true">{on ? <Check size={13} strokeWidth={3} /> : null}</span>
              <b>{s(`plant.${part}` as EnergySetupCopyKey)}</b>
              <span>{s(`plant.${part}Note` as EnergySetupCopyKey)}</span>
            </button>
          );
        })}
        {([['pump', <Thermometer key="t" size={20} strokeWidth={2.2} />], ['meters', <Gauge key="g" size={20} strokeWidth={2.2} />]] as const).map(([key, icon]) => (
          <button key={key} type="button" className="climate-setup-tile is-soon" aria-disabled="true" onClick={soon}>
            <span className="climate-setup-tile-icon" aria-hidden="true">{icon}</span>
            <b>{s(`plant.${key}` as EnergySetupCopyKey)}</b>
            <span className="climate-setup-tag">{s('soon')}</span>
          </button>
        ))}
      </div>
    );
  } else if (stepId === 'sensors') {
    title = s('sensors.title');
    text = s('sensors.text');
    const live = slots.filter((slot) => !slot.meter);
    const meters = slots.filter((slot) => slot.meter);
    const groups = [...new Set(live.map((slot) => slot.module))];
    const row = (slot: SensorSlot) => {
      const id = answers.sensors[slot.key];
      const name = sensorName(home.states, id ?? null);
      return (
        <GlassListRow
          key={slot.key}
          title={s(`role.${slot.key}` as EnergySetupCopyKey)}
          note={id ? name : <span className={slot.required ? 'climate-setup-missing' : undefined}>{slot.required ? s('sensors.chooseNote') : s('sensors.optional')}</span>}
          icon={slot.meter ? (slot.role === 'export_energy' ? <ArrowUp size={17} strokeWidth={2.2} /> : <ArrowDown size={17} strokeWidth={2.2} />) : <Zap size={17} strokeWidth={2.2} />}
          {...SQUARE}
          iconColor={GROUP_COLOR[slot.module]}
          value={id ? <span className="climate-setup-found">{s('sensors.found')}</span> : slot.required ? <span className="climate-setup-missing">{s('sensors.choose')}</span> : undefined}
          opens
          onPress={() => setPicking(slot)}
          ariaLabel={`${s(`group.${slot.module}` as EnergySetupCopyKey)}, ${s(`role.${slot.key}` as EnergySetupCopyKey)}: ${name ?? s('sensors.choose')}`}
        />
      );
    };
    content = (
      <div className="climate-setup-stack">
        {groups.map((module) => (
          <GlassList key={module} caption={s(`group.${module}` as EnergySetupCopyKey)}>
            {live.filter((slot) => slot.module === module).map(row)}
          </GlassList>
        ))}
        <GlassList caption={s('sensors.history')} footer={s('sensors.historyNote')}>
          {meters.map(row)}
        </GlassList>
      </div>
    );
  } else if (stepId === 'battery') {
    title = s('battery.title');
    text = s('battery.text');
    content = (
      <div className="climate-setup-stack">
        <GlassList ariaLabel={title}>
          <GlassListRow
            title={s('battery.capacity')}
            note={s('battery.capacityNote')}
            icon={<BatteryMedium size={17} strokeWidth={2.2} />}
            {...SQUARE}
            iconColor="var(--energy-battery)"
            trailing={<GlassStepper value={answers.usableKwh} min={0.5} max={200} step={0.5} className="climate-setup-stepper" label={s('battery.capacity')} decreaseLabel={s('minus')} increaseLabel={s('plus')} format={(value) => `${fmt.one(value)} kWh`} onValueChange={(value) => change((target) => void (target.usableKwh = value))} />}
          />
          <GlassListRow
            title={s('battery.reserve')}
            note={s('battery.reserveNote')}
            icon={<Plug size={17} strokeWidth={2.2} />}
            {...SQUARE}
            iconColor="var(--energy-battery)"
            trailing={<GlassStepper value={answers.reservePercent} min={0} max={90} step={5} className="climate-setup-stepper" label={s('battery.reserve')} decreaseLabel={s('minus')} increaseLabel={s('plus')} format={(value) => `${value}%`} onValueChange={(value) => change((target) => void (target.reservePercent = value))} />}
          />
          <SoonRow s={s} icon={<Moon size={17} strokeWidth={2.2} />} title={s('battery.night')} note={s('battery.nightNote')} onPress={soon} />
        </GlassList>
      </div>
    );
  } else if (stepId === 'tariff') {
    title = s('tariff.title');
    text = s('tariff.text');
    const price = (key: (typeof PRICE_KEYS)[EnergyTariffScheme][number]) => (
      <GlassListRow
        key={key}
        title={s(`price.${key}` as EnergySetupCopyKey)}
        note={s(`price.${key}Note` as EnergySetupCopyKey)}
        icon={<Euro size={17} strokeWidth={2.2} />}
        {...SQUARE}
        tone="energy"
        trailing={<GlassStepper value={answers.prices[key]} min={0.01} max={2} step={0.01} className="climate-setup-stepper" label={s(`price.${key}` as EnergySetupCopyKey)} decreaseLabel={s('minus')} increaseLabel={s('plus')} format={(value) => `${fmt.two(value)} €`} onValueChange={(value) => change((target) => void (target.prices[key] = Math.round(value * 100) / 100))} />}
      />
    );
    content = (
      <div className="climate-setup-stack">
        <GlassChoiceRows<EnergyTariffScheme>
          ariaLabel={title}
          value={answers.scheme}
          onChange={(value) => change((target) => void (target.scheme = value))}
          options={(['single', 'two_band', 'three_band'] as const).map((scheme) => ({ value: scheme, label: s(`tariff.${scheme}` as EnergySetupCopyKey), note: s(`tariff.${scheme}Note` as EnergySetupCopyKey) }))}
        />
        <GlassList caption={s('tariff.prices')}>
          {PRICE_KEYS[answers.scheme].map(price)}
          {answers.has.solar ? (
            <GlassListRow
              title={s('price.export')}
              note={s('price.exportNote')}
              icon={<ArrowUp size={17} strokeWidth={2.2} />}
              {...SQUARE}
              iconColor="var(--energy-sun)"
              trailing={<GlassStepper value={answers.exportPrice} min={0} max={1} step={0.01} className="climate-setup-stepper" label={s('price.export')} decreaseLabel={s('minus')} increaseLabel={s('plus')} format={(value) => `${fmt.two(value)} €`} onValueChange={(value) => change((target) => void (target.exportPrice = Math.round(value * 100) / 100))} />}
            />
          ) : null}
          <SoonRow s={s} icon={<Clock size={17} strokeWidth={2.2} />} title={s('price.hourly')} note={s('price.hourlyNote')} onPress={soon} />
        </GlassList>
        {answers.scheme !== 'single' ? <BandStrip scheme={answers.scheme} s={s} /> : null}
      </div>
    );
  } else if (stepId === 'meter') {
    title = s('meter.title');
    text = s('meter.text');
    const choice = answers.contractOther ? 'other' : String(answers.contractKw);
    const near = Math.round(answers.contractKw * 0.8 * 10) / 10;
    content = (
      <div className="climate-setup-stack">
        <GlassSegmented<string>
          ariaLabel={title}
          value={choice}
          onChange={(value) => change((target) => {
            if (value === 'other') {
              target.contractOther = true;
            } else {
              target.contractOther = false;
              target.contractKw = Number(value);
            }
          })}
          options={[...CONTRACT_CHOICES.map((kw) => ({ value: String(kw), label: `${fmt.one(kw).replace(/[,.]0$/, '')} kW` })), { value: 'other', label: s('meter.other') }]}
        />
        {answers.contractOther ? (
          <GlassList ariaLabel={s('meter.power')}>
            <GlassListRow
              title={s('meter.power')}
              note={s('meter.powerNote')}
              icon={<Gauge size={17} strokeWidth={2.2} />}
              {...SQUARE}
              tone="energy"
              trailing={<GlassStepper value={answers.contractKw} min={0.5} max={100} step={0.5} className="climate-setup-stepper" label={s('meter.power')} decreaseLabel={s('minus')} increaseLabel={s('plus')} format={(value) => `${fmt.one(value)} kW`} onValueChange={(value) => change((target) => void (target.contractKw = value))} />}
            />
          </GlassList>
        ) : null}
        <GlassList ariaLabel={s('meter.warn')}>
          <GlassListRow
            title={s('meter.warn')}
            note={s('meter.warnNote')}
            icon={<Bell size={17} strokeWidth={2.2} />}
            {...SQUARE}
            tone="warning"
            trailing={<GlassSwitch label={s('meter.warn')} checked={answers.warn} onChange={(on: boolean) => change((target) => void (target.warn = on))} />}
          />
          <SoonRow s={s} icon={<Plug size={17} strokeWidth={2.2} />} title={s('meter.auto')} note={s('meter.autoNote')} onPress={soon} />
        </GlassList>
        <p className="climate-setup-callout">
          <Gauge size={20} strokeWidth={2.2} aria-hidden="true" />
          <span>{s(answers.contractKw <= 3 ? 'meter.hintLow' : 'meter.hint', { kw: fmt.one(answers.contractKw), near: fmt.one(near) })}</span>
        </p>
      </div>
    );
  } else {
    title = s('sum.title');
    text = s('sum.text');
    goLabel = busy ? s('saving') : s('start');
    const parts = [s('plant.grid'), ...PLANT_PARTS.filter((part) => answers.has[part]).map((part) => s(`plant.${part}` as EnergySetupCopyKey))].join(', ');
    const linked = slots.filter((slot) => answers.sensors[slot.key]).length;
    const missingMeters = slots.filter((slot) => slot.meter && !answers.sensors[slot.key]).length;
    const firstBand = PRICE_KEYS[answers.scheme][0];
    const rows: [string, React.ReactNode, string, string, EnergySetupStep][] = [
      ['plant', <House key="h" size={17} strokeWidth={2.2} />, s('sum.plant'), parts, 'plant'],
      ['sensors', <Zap key="z" size={17} strokeWidth={2.2} />, s('sum.sensors'), missingMeters ? s('sum.sensorsMissing', { count: linked, missing: missingMeters }) : s('sum.sensorsValue', { count: linked }), 'sensors'],
      ...(answers.has.battery ? [['battery', <BatteryMedium key="b" size={17} strokeWidth={2.2} />, s('sum.battery'), s('sum.batteryValue', { kwh: fmt.one(answers.usableKwh), reserve: answers.reservePercent }), 'battery'] as [string, React.ReactNode, string, string, EnergySetupStep]] : []),
      ['tariff', <Euro key="e" size={17} strokeWidth={2.2} />, s('sum.tariff'), s('sum.tariffValue', { scheme: s(`tariff.${answers.scheme}` as EnergySetupCopyKey), band: s(`price.${firstBand}` as EnergySetupCopyKey), price: fmt.two(answers.prices[firstBand]) }), 'tariff'],
      ['meter', <Gauge key="g" size={17} strokeWidth={2.2} />, s('sum.meter'), s(answers.warn ? 'sum.meterWarn' : 'sum.meterQuiet', { kw: fmt.one(answers.contractKw) }), 'meter'],
    ];
    content = (
      <div className="climate-setup-stack">
        <GlassList ariaLabel={title}>
          {rows.map(([key, icon, name, value, target]) => (
            <GlassListRow key={key} title={name} note={value} icon={icon} {...SQUARE} tone="energy" action={{ label: s('sum.edit'), ariaLabel: s('sum.editName', { name }), onPress: () => goTo(target) }} />
          ))}
        </GlassList>
      </div>
    );
  }

  const blocked = !picking && stepBlocked(answers, stepId, home);

  return createPortal(
    <div className={clsx('climate-setup', themeClass)} data-fn="energy">
      <div ref={screenRef} className="climate-setup-window" role="dialog" aria-modal="true" aria-label={s('title')} tabIndex={-1} data-testid="energy-setup">
        <nav className="climate-setup-rail" aria-label={s('title')}>
          <h2>{s('title')}</h2>
          {steps.map((name, index) => (
            <button
              key={name}
              type="button"
              className={clsx(index === step && 'is-on', index < step && 'is-done')}
              aria-current={index === step ? 'step' : undefined}
              disabled={index > step}
              onClick={() => goTo(name)}
            >
              <span className="climate-setup-rail-n">{index < step ? <Check size={13} strokeWidth={3} /> : index + 1}</span>
              {s(`rail.${name}` as EnergySetupCopyKey)}
            </button>
          ))}
        </nav>
        <div className="climate-setup-main">
          <header className="climate-setup-head">
            {step > 0 || picking ? (
              <button type="button" className="climate-setup-round" aria-label={s('back')} onClick={back}><ChevronLeft size={20} strokeWidth={2.4} /></button>
            ) : (
              <span className="climate-setup-round is-empty" aria-hidden="true" />
            )}
            <div className="climate-setup-progress">
              <small>{s('stepOf', { step: step + 1, total })}</small>
              <span className="climate-setup-dots" aria-hidden="true">
                {steps.map((name, index) => <i key={name} className={clsx(index <= step && 'is-on')} />)}
              </span>
            </div>
            <button type="button" className="climate-setup-round" aria-label={s('close')} onClick={close}><X size={18} strokeWidth={2.4} /></button>
          </header>
          <div ref={bodyRef} className="climate-setup-body">
            <h3 className="climate-setup-title">{title}</h3>
            {text ? <p className="climate-setup-text">{text}</p> : null}
            {content}
          </div>
          {picking ? null : (
            <footer className="climate-setup-foot">
              {failed ? <p className="climate-setup-error" role="alert">{s('saveFailed')}</p> : null}
              <GlassButton variant="pill" className="climate-setup-go" disabled={blocked || busy} onClick={next} data-testid="energy-setup-next">
                {goLabel}
              </GlassButton>
            </footer>
          )}
          {note ? <p className="climate-setup-toast" role="status">{note}</p> : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** When each band applies on weekdays, hour by hour (ARERA: F1 8–19, F2 7–8 and 19–23, F3 the rest). */
function BandStrip({ scheme, s }: { scheme: EnergyTariffScheme; s: EnergySetupCopy }) {
  const band = (hour: number) => (hour >= 8 && hour < 19 ? 'f1' : hour === 7 || (hour >= 19 && hour < 23) ? 'f2' : 'f3');
  return (
    <div className="energy-bands-box">
      <p className="climate-setup-note">{s('tariff.weekdays')}</p>
      <div className="energy-bands" aria-hidden="true">
        {Array.from({ length: 24 }, (_, hour) => {
          const own = band(hour);
          const shown = scheme === 'two_band' && own !== 'f1' ? 'f23' : own;
          return <i key={hour} data-band={shown} />;
        })}
      </div>
      <div className="energy-axis" aria-hidden="true"><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></div>
      <p className="climate-setup-note">{s(scheme === 'two_band' ? 'tariff.weekend2' : 'tariff.weekend3')}</p>
    </div>
  );
}

function SoonRow({ s, icon, title, note, onPress }: { s: EnergySetupCopy; icon: React.ReactNode; title: string; note: string; onPress: () => void }) {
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

import React, { useMemo } from 'react';
import { ArrowUp, BatteryMedium, Bell, Clock, Euro, Gauge, Moon, Plug } from 'lucide-react';
import { GlassChoiceRows, GlassListRow } from '../../../../components/ui/GlassListRow';
import { GlassList } from '../../../../components/ui/GlassList';
import { GlassSegmented } from '../../../../components/ui/GlassSegmented';
import { GlassStepper } from '../../../../components/ui/GlassStepper';
import { GlassSwitch } from '../../../../components/ui/GlassSwitch';
import { useI18n } from '../../../../i18n/I18nProvider';
import type { EnergyTariffScheme } from '../../../../services/energyCoreClient';
import { CONTRACT_CHOICES, PRICE_KEYS, type EnergySetupAnswers } from './energySetupModel';
import { useEnergySetupCopy, type EnergySetupCopy, type EnergySetupCopyKey } from './energySetupCopy';
import '../../../climate/setup/climateSetup.css';
import '../energyPage.css';

/*
 * The steps Batteria, Tariffa and Contatore of the guided setup (docs/design/sezioni/energia.html), shared with the
 * sheets of the settings: «gli stessi passi della guida» (docs/design/sezioni/consumi-resto.html, «Impostazioni»).
 */

const SQUARE = { iconShape: 'square' as const };

type Change<K extends keyof EnergySetupAnswers> = (edit: (next: Pick<EnergySetupAnswers, K>) => void) => void;
type FieldsProps<K extends keyof EnergySetupAnswers> = {
  value: Pick<EnergySetupAnswers, K>;
  change: Change<K>;
  /** A row «In arrivo» was touched: say when it comes. */
  onSoon: () => void;
};

function useFormat() {
  const { locale } = useI18n();
  return useMemo(() => {
    const one = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const two = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return { one: (value: number) => one.format(value), two: (value: number) => two.format(value) };
  }, [locale]);
}

/** Usable capacity and reserve, with the night charge «In arrivo». */
export function BatteryFields({ value, change, onSoon, label }: FieldsProps<'usableKwh' | 'reservePercent'> & { label: string }) {
  const s = useEnergySetupCopy();
  const fmt = useFormat();
  return (
    <GlassList ariaLabel={label}>
      <GlassListRow
        title={s('battery.capacity')}
        note={s('battery.capacityNote')}
        icon={<BatteryMedium size={17} strokeWidth={2.2} />}
        {...SQUARE}
        iconColor="var(--energy-battery)"
        trailing={<GlassStepper value={value.usableKwh} min={0.5} max={200} step={0.5} className="climate-setup-stepper" label={s('battery.capacity')} decreaseLabel={s('minus')} increaseLabel={s('plus')} format={(kwh) => `${fmt.one(kwh)} kWh`} onValueChange={(kwh) => change((target) => void (target.usableKwh = kwh))} />}
      />
      <GlassListRow
        title={s('battery.reserve')}
        note={s('battery.reserveNote')}
        icon={<Plug size={17} strokeWidth={2.2} />}
        {...SQUARE}
        iconColor="var(--energy-battery)"
        trailing={<GlassStepper value={value.reservePercent} min={0} max={90} step={5} className="climate-setup-stepper" label={s('battery.reserve')} decreaseLabel={s('minus')} increaseLabel={s('plus')} format={(percent) => `${percent}%`} onValueChange={(percent) => change((target) => void (target.reservePercent = percent))} />}
      />
      <SetupSoonRow icon={<Moon size={17} strokeWidth={2.2} />} title={s('battery.night')} note={s('battery.nightNote')} onPress={onSoon} />
    </GlassList>
  );
}

/** The scheme, its prices per kWh, the price of the energy given to the grid (with panels) and the hourly price «In arrivo». */
export function TariffFields({ value, change, onSoon, label, withExport }: FieldsProps<'scheme' | 'prices' | 'exportPrice'> & { label: string; withExport: boolean }) {
  const s = useEnergySetupCopy();
  const fmt = useFormat();
  const price = (key: (typeof PRICE_KEYS)[EnergyTariffScheme][number]) => (
    <GlassListRow
      key={key}
      title={s(`price.${key}` as EnergySetupCopyKey)}
      note={s(`price.${key}Note` as EnergySetupCopyKey)}
      icon={<Euro size={17} strokeWidth={2.2} />}
      {...SQUARE}
      tone="energy"
      trailing={<GlassStepper value={value.prices[key]} min={0.01} max={2} step={0.01} className="climate-setup-stepper" label={s(`price.${key}` as EnergySetupCopyKey)} decreaseLabel={s('minus')} increaseLabel={s('plus')} format={(euro) => `${fmt.two(euro)} €`} onValueChange={(euro) => change((target) => void (target.prices[key] = Math.round(euro * 100) / 100))} />}
    />
  );
  return (
    <div className="climate-setup-stack">
      <GlassChoiceRows<EnergyTariffScheme>
        ariaLabel={label}
        value={value.scheme}
        onChange={(scheme) => change((target) => void (target.scheme = scheme))}
        options={(['single', 'two_band', 'three_band'] as const).map((scheme) => ({ value: scheme, label: s(`tariff.${scheme}` as EnergySetupCopyKey), note: s(`tariff.${scheme}Note` as EnergySetupCopyKey) }))}
      />
      <GlassList caption={s('tariff.prices')}>
        {PRICE_KEYS[value.scheme].map(price)}
        {withExport ? (
          <GlassListRow
            title={s('price.export')}
            note={s('price.exportNote')}
            icon={<ArrowUp size={17} strokeWidth={2.2} />}
            {...SQUARE}
            iconColor="var(--energy-sun)"
            trailing={<GlassStepper value={value.exportPrice} min={0} max={1} step={0.01} className="climate-setup-stepper" label={s('price.export')} decreaseLabel={s('minus')} increaseLabel={s('plus')} format={(euro) => `${fmt.two(euro)} €`} onValueChange={(euro) => change((target) => void (target.exportPrice = Math.round(euro * 100) / 100))} />}
          />
        ) : null}
        <SetupSoonRow icon={<Clock size={17} strokeWidth={2.2} />} title={s('price.hourly')} note={s('price.hourlyNote')} onPress={onSoon} />
      </GlassList>
      {value.scheme !== 'single' ? <BandStrip scheme={value.scheme} s={s} /> : null}
    </div>
  );
}

/** The power of the meter (3, 4,5, 6 kW or another), the warning before it trips and «Spegni da sola qualcosa» «In arrivo». */
export function MeterFields({ value, change, onSoon, label }: FieldsProps<'contractKw' | 'contractOther' | 'warn'> & { label: string }) {
  const s = useEnergySetupCopy();
  const fmt = useFormat();
  const choice = value.contractOther ? 'other' : String(value.contractKw);
  const near = Math.round(value.contractKw * 0.8 * 10) / 10;
  return (
    <div className="climate-setup-stack">
      <GlassSegmented<string>
        ariaLabel={label}
        value={choice}
        onChange={(next) => change((target) => {
          if (next === 'other') {
            target.contractOther = true;
          } else {
            target.contractOther = false;
            target.contractKw = Number(next);
          }
        })}
        options={[...CONTRACT_CHOICES.map((kw) => ({ value: String(kw), label: `${fmt.one(kw).replace(/[,.]0$/, '')} kW` })), { value: 'other', label: s('meter.other') }]}
      />
      {value.contractOther ? (
        <GlassList ariaLabel={s('meter.power')}>
          <GlassListRow
            title={s('meter.power')}
            note={s('meter.powerNote')}
            icon={<Gauge size={17} strokeWidth={2.2} />}
            {...SQUARE}
            tone="energy"
            trailing={<GlassStepper value={value.contractKw} min={0.5} max={100} step={0.5} className="climate-setup-stepper" label={s('meter.power')} decreaseLabel={s('minus')} increaseLabel={s('plus')} format={(kw) => `${fmt.one(kw)} kW`} onValueChange={(kw) => change((target) => void (target.contractKw = kw))} />}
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
          trailing={<GlassSwitch label={s('meter.warn')} checked={value.warn} onChange={(on: boolean) => change((target) => void (target.warn = on))} />}
        />
        <SetupSoonRow icon={<Plug size={17} strokeWidth={2.2} />} title={s('meter.auto')} note={s('meter.autoNote')} onPress={onSoon} />
      </GlassList>
      <p className="climate-setup-callout">
        <Gauge size={20} strokeWidth={2.2} aria-hidden="true" />
        <span>{s(value.contractKw <= 3 ? 'meter.hintLow' : 'meter.hint', { kw: fmt.one(value.contractKw), near: fmt.one(near) })}</span>
      </p>
    </div>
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

/** A row of something that comes later: muted, «In arrivo», and a tap says when. */
export function SetupSoonRow({ icon, title, note, onPress }: { icon: React.ReactNode; title: string; note: string; onPress: () => void }) {
  const s = useEnergySetupCopy();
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

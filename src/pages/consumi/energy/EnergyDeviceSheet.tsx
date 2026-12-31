import React from 'react';
import { ArrowDown, ArrowUp, BatteryMedium, Plug, Trash2, Zap } from 'lucide-react';
import { GlassChoiceRows, GlassListRow } from '../../../components/ui/GlassListRow';
import { GlassList } from '../../../components/ui/GlassList';
import { GlassStepper } from '../../../components/ui/GlassStepper';
import { GlassTextInput } from '../../../components/ui/GlassTextInput';
import { useI18n } from '../../../i18n/I18nProvider';
import { useConsumptionCopy } from '../../../i18n/consumptionCopy';
import type { EnergyMeterInfo, EnergyMeterRole, EnergyModuleId } from '../../../services/energyCoreClient';
import type { MockEntityStateMap } from '../../../types/ha';
import { activeRoles } from './energyDraft';
import { meterState } from './energyGuide';
import { MODULE_META } from './energyModel';
import { METER_ROLES, meterLines, type PlantDraftDevice, type PlantIssue } from './energyPlantDraft';
import { sensorChoices, sensorName } from './setup/energySetupModel';
import type { SensorKind } from './energySensorCatalog';
import { useEnergySettingsCopy } from './energySettingsCopy';

/*
 * One device of the plant in the settings (docs/design/sezioni/consumi-resto.html, «Impostazioni», sheet of a
 * device): its name, its sensors as rows that open the list of Home Assistant, the capacity of a battery, and
 * «Togli dall'impianto». The sign of a sensor with sign is chosen in its list.
 */

const COLOR: Record<EnergyModuleId, string> = {
  grid: 'var(--energy-grid)',
  solar: 'var(--energy-sun)',
  home: 'var(--energy-sun)',
  battery: 'var(--energy-battery)',
  wallbox: 'var(--energy-car)',
};

/** The sensor being chosen: a power sensor (or the charge) or a meter in kWh. */
export type DeviceSensorTarget = { role: string; meter: boolean };

const kindOf = (target: DeviceSensorTarget): SensorKind => (target.meter ? 'energy' : target.role === 'state_of_charge' ? 'soc' : 'power');

function setPower(device: PlantDraftDevice, module: EnergyModuleId, role: string, id: string): PlantDraftDevice {
  const sensors = { ...device.power.sensors };
  if (id) sensors[role] = id;
  else delete sensors[role];
  const conventions = MODULE_META[module].conventions ?? [];
  const signConvention = role === 'net_power' && id && !device.power.signConvention && conventions.length ? conventions[0][0] : device.power.signConvention;
  return { ...device, power: { ...device.power, present: Object.keys(sensors).length > 0, sensors, signConvention } };
}

export function EnergyDeviceSheet({
  module,
  device,
  states,
  meters,
  issues,
  picking,
  busy,
  onPick,
  onChange,
  onRemove,
}: {
  module: EnergyModuleId;
  device: PlantDraftDevice;
  states: MockEntityStateMap;
  /** What Home Assistant said of each meter: a meter not ready says why in its row. */
  meters: Record<string, EnergyMeterInfo>;
  issues: PlantIssue[];
  /** The sensor whose list is open: the sheet shows the list instead of the device. */
  picking: DeviceSensorTarget | null;
  busy: boolean;
  onPick: (target: DeviceSensorTarget | null) => void;
  onChange: (next: PlantDraftDevice) => void;
  onRemove: () => void;
}) {
  const s = useEnergySettingsCopy();
  const { c, cl } = useConsumptionCopy();
  const { locale } = useI18n();
  const one = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const color = COLOR[module];
  const meta = MODULE_META[module];
  const roleLabel = (role: string) => {
    const spec = meta.roles.find((item) => item.role === role);
    return spec ? c(spec.label) : role;
  };

  if (picking) {
    const current = picking.meter ? meterLines(device.meters[picking.role as EnergyMeterRole])[0] ?? '' : device.power.sensors[picking.role] ?? '';
    const choices = sensorChoices(states, kindOf(picking));
    // A sensor chosen before and no longer suitable still shows, so it can be replaced.
    const listed = current && !choices.some((choice) => choice.id === current) ? [{ id: current, name: sensorName(states, current) ?? current, unit: null }, ...choices] : choices;
    const conventions = picking.role === 'net_power' ? meta.conventions ?? [] : [];
    return (
      <div className="energy-settings-sheet">
        {listed.length ? (
          <GlassChoiceRows<string>
            ariaLabel={s('pick')}
            value={current}
            onChange={(id) => {
              onChange(picking.meter ? { ...device, meters: { ...device.meters, [picking.role]: id } } : setPower(device, module, picking.role, id));
              onPick(null);
            }}
            options={[{ value: '', label: s('noSensor') }, ...listed.map((choice) => ({ value: choice.id, label: choice.name, note: choice.unit ? `${choice.id} · ${choice.unit}` : choice.id }))]}
          />
        ) : (
          <p className="energy-settings-lead">{s('pickNone')}</p>
        )}
        {conventions.length && current ? (
          <GlassList caption={s('positive')}>
            <GlassChoiceRows<string>
              ariaLabel={s('positive')}
              value={device.power.signConvention}
              onChange={(signConvention) => onChange({ ...device, power: { ...device.power, signConvention } })}
              options={conventions.map(([value, label]) => ({ value, label: c(label) }))}
            />
          </GlassList>
        ) : null}
      </div>
    );
  }

  const powerRows = activeRoles(module, device.power.mode).map((role) => {
    const id = device.power.sensors[role];
    const convention = role === 'net_power' && id ? meta.conventions?.find(([value]) => value === device.power.signConvention)?.[1] : undefined;
    return (
      <GlassListRow
        key={role}
        title={roleLabel(role)}
        note={id ? (convention ? `${id} · ${c(convention)}` : id) : undefined}
        icon={role === 'state_of_charge' ? <BatteryMedium size={17} strokeWidth={2.2} /> : <Zap size={17} strokeWidth={2.2} />}
        iconShape="square"
        iconColor={color}
        value={id ? undefined : <span className="energy-settings-warn">{s('toChoose')}</span>}
        opens
        disabled={busy}
        onPress={() => onPick({ role, meter: false })}
      />
    );
  });
  const meterRows = METER_ROLES[module].map(({ role, label }) => {
    const parts = meterLines(device.meters[role]);
    const state = parts.length === 1 ? meterState(meters[parts[0]], Boolean(states[parts[0]]), locale) : null;
    return (
      <GlassListRow
        key={role}
        title={cl(label)}
        note={parts.length > 1 ? s('summed', { n: parts.length }) : parts[0] ?? s('optional')}
        icon={role === 'export_energy' ? <ArrowUp size={17} strokeWidth={2.2} /> : <ArrowDown size={17} strokeWidth={2.2} />}
        iconShape="square"
        iconColor={color}
        value={state && state.status !== 'ready' ? <span className="energy-settings-warn">{state.text}</span> : undefined}
        opens={parts.length <= 1}
        // Meters added together are kept as they are: one choice would drop the others.
        onPress={parts.length <= 1 && !busy ? () => onPick({ role, meter: true }) : undefined}
      />
    );
  });
  const usable = Number(device.capacity.usable.replace(',', '.')) || Number(device.capacity.nominal.replace(',', '.')) || 10;
  const reserve = Number(device.capacity.reserve) || 0;
  const messages = [...new Set(issues.map((issue) => issue.message))];

  return (
    <div className="energy-settings-sheet">
      <GlassTextInput
        label={s('name')}
        value={device.name}
        placeholder={c(meta.label)}
        maxLength={64}
        clearLabel={s('clear')}
        describeProblem={() => s('nameProblem')}
        onInput={(name) => onChange({ ...device, name })}
        onCommit={(name) => onChange({ ...device, name: name.trim() })}
      />
      <GlassList caption={s('sensors')} ariaLabel={s('sensors')} footer={messages.length ? <span className="energy-settings-error">{messages.map((message) => cl(message)).join(' ')}</span> : undefined}>
        {powerRows}
        {meterRows}
      </GlassList>
      {module === 'battery' ? (
        <GlassList caption={s('capacity')} ariaLabel={s('capacity')}>
          <GlassListRow
            title={s('usable')}
            note={s('usableNote')}
            icon={<BatteryMedium size={17} strokeWidth={2.2} />}
            iconShape="square"
            iconColor={color}
            trailing={<GlassStepper value={usable} min={0.5} max={200} step={0.5} className="climate-setup-stepper" label={s('usable')} decreaseLabel={s('minus')} increaseLabel={s('plus')} format={(kwh) => `${one.format(kwh)} kWh`} onValueChange={(kwh) => onChange({ ...device, capacity: { ...device.capacity, usable: String(kwh), nominal: Number(device.capacity.nominal) && Number(device.capacity.nominal) < kwh ? String(kwh) : device.capacity.nominal } })} />}
          />
          <GlassListRow
            title={s('reserve')}
            note={s('reserveNote')}
            icon={<Plug size={17} strokeWidth={2.2} />}
            iconShape="square"
            iconColor={color}
            trailing={<GlassStepper value={reserve} min={0} max={90} step={5} className="climate-setup-stepper" label={s('reserve')} decreaseLabel={s('minus')} increaseLabel={s('plus')} format={(percent) => `${percent}%`} onValueChange={(percent) => onChange({ ...device, capacity: { ...device.capacity, reserve: String(percent) } })} />}
          />
        </GlassList>
      ) : null}
      <GlassList ariaLabel={s('remove')}>
        <GlassListRow title={s('remove')} tone="danger" icon={<Trash2 size={17} strokeWidth={2.2} />} iconShape="square" disabled={busy} onPress={onRemove} />
      </GlassList>
    </div>
  );
}

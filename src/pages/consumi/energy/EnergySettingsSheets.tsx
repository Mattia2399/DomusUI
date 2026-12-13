import React from 'react';
import { Battery, CarFront, Gauge, Home, Plug, Plus, Sigma, SunMedium, TowerControl, Trash2, Euro, type LucideIcon } from 'lucide-react';
import { GlassList } from '../../../components/ui/GlassList';
import { GlassListRow } from '../../../components/ui/GlassListRow';
import { GlassSheet, type GlassSheetAction } from '../../../components/ui/GlassSheet';
import { GlassSwitch } from '../../../components/ui/GlassSwitch';
import { GlassTextInput } from '../../../components/ui/GlassTextInput';
import { GlassSearchField } from '../../../components/ui/GlassSearchField';
import { GlassConfirmDialog } from '../../../components/ui/GlassConfirmDialog';
import { FunctionResetSection } from '../../../components/functionReset/FunctionResetSection';
import type { MockEntityStateMap } from '../../../types/ha';
import {
  ENERGY_MODULES,
  profileRevision,
  saveEnergyPlant,
  toEnergyCoreError,
  type EnergyCallApi,
  type EnergyContract,
  type EnergyDiscovery,
  type EnergyModuleId,
  type EnergyProfileResult,
  type EnergyTariff,
} from '../../../services/energyCoreClient';
import { DeviceDetail } from './EnergyGuidedDevice';
import { TotalEditor } from './EnergyDeviceEditor';
import { TARIFF_HINT, TariffFields, tariffForm, tariffFromForm, tariffSummary, type TariffForm } from './EnergyTariffFields';
import { MODULE_META } from './energyModel';
import {
  deviceLabel,
  plantDraftFromProfile,
  plantFromDraft,
  plantReferences,
  removeDevice,
  setTotal,
  takenSensors,
  updateDevice,
  validatePlantDraft,
  type PlantDraft,
} from './energyPlantDraft';
import { deviceReading, recommendedSensor, sensorName } from './energyGuide';
import { referenceCheck } from './energySensorCatalog';
import { useConsumptionCopy } from '../../../i18n/consumptionCopy';
import { useEnergySettingsCopy } from './energySettingsCopy';
import './energySettings.css';

/*
 * The settings of an Energy Profile v2 plant, in sheets like those of Clima
 * (docs/design/sezioni/consumi-resto.html, «Impostazioni»): the plant, the
 * costs, the appliances to count and «Ricomincia da zero». Each sheet edits a
 * copy and saves it on «Fatto»; the X leaves everything as it was.
 */

const ICON: Record<EnergyModuleId, LucideIcon> = { grid: TowerControl, solar: SunMedium, home: Home, battery: Battery, wallbox: CarFront };
const COLOR: Record<EnergyModuleId, string> = {
  grid: 'var(--ui-accent)',
  solar: 'var(--fn-energy)',
  home: 'var(--fn-energy)',
  battery: 'var(--glass-ok)',
  wallbox: 'var(--fn-casa)',
};

type Sheet =
  | { k: 'device'; module: EnergyModuleId; id: string }
  | { k: 'total'; module: EnergyModuleId }
  | { k: 'tariff' }
  | { k: 'contract' }
  | { k: 'appliances' };

const ENERGY_UNITS = new Set(['kWh', 'Wh', 'MWh']);
const MAX_APPLIANCES = 30;

/** Energy meters of Home Assistant that are not part of the plant: the plugs and appliances one can count. */
export function applianceCandidates(states: MockEntityStateMap, plant: ReadonlySet<string>): string[] {
  return Object.entries(states)
    .filter(([id, state]) => {
      if (!id.startsWith('sensor.') || plant.has(id)) return false;
      const attributes = state.rawAttributes ?? {};
      const unit = typeof attributes.unit_of_measurement === 'string' ? attributes.unit_of_measurement : state.unit;
      return attributes.device_class === 'energy' || (unit !== undefined && ENERGY_UNITS.has(unit));
    })
    .map(([id]) => id)
    .sort();
}

export function EnergySettingsSheets({
  result,
  callApi,
  haStates,
  discovery,
  initialModule = null,
  onSaved,
  onRediscover,
  onReset,
  onRestored,
}: {
  result: EnergyProfileResult & { profile_v2: NonNullable<EnergyProfileResult['profile_v2']> };
  callApi: EnergyCallApi;
  haStates: MockEntityStateMap;
  discovery: EnergyDiscovery | null;
  initialModule?: EnergyModuleId | null;
  onSaved: (result: EnergyProfileResult) => void;
  /** The guided setup on this plant: new inverters, batteries, wallboxes and meters. */
  onRediscover?: () => void;
  /** After «Ricomincia da zero»: Domus goes back to Casa. */
  onReset?: () => void;
  /** After «Ripristina»: the settings read the profile again. */
  onRestored?: () => void;
}) {
  const s = useEnergySettingsCopy();
  const { c, cl, locale } = useConsumptionCopy();
  const v2 = result.profile_v2;
  const stored = v2.plant;
  const storedDraft = React.useMemo(() => plantDraftFromProfile(stored), [stored]);
  const meters = result.energy_meters?.meters ?? {};
  const known = React.useMemo(() => plantReferences(stored), [stored]);
  const check = referenceCheck(haStates, meters, known);
  const storedIssues = validatePlantDraft(storedDraft, check, locale);

  const [sheet, setSheet] = React.useState<Sheet | null>(() => {
    const devices = initialModule ? stored[initialModule]?.devices ?? [] : [];
    return initialModule && devices.length === 1 ? { k: 'device', module: initialModule, id: devices[0].id } : null;
  });
  const [draft, setDraft] = React.useState<PlantDraft>(storedDraft);
  const [form, setForm] = React.useState<TariffForm>(() => tariffForm(v2.tariff ?? null, locale));
  const [contract, setContract] = React.useState({ power: '', warn: true });
  const [chosen, setChosen] = React.useState<string[]>([]);
  const [search, setSearch] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [failure, setFailure] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState<string | null>(null);
  const [removal, setRemoval] = React.useState<{ module: EnergyModuleId; id: string; name: string } | null>(null);

  const formatKw = (kw: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 2, useGrouping: false }).format(kw);
  const open = (next: Sheet) => {
    setDraft(plantDraftFromProfile(stored));
    setForm(tariffForm(v2.tariff ?? null, locale));
    setContract({ power: v2.contract ? formatKw(v2.contract.power_kw) : '', warn: v2.contract?.warn ?? true });
    setChosen([...(v2.appliances ?? [])]);
    setSearch('');
    setFailure(null);
    setMessage(null);
    setSheet(next);
  };
  const close = () => {
    setSheet(null);
    setFailure(null);
  };

  const save = async (change: { plant?: PlantDraft; tariff?: EnergyTariff | null; contract?: EnergyContract | null; appliances?: string[] }) => {
    setBusy(true);
    setFailure(null);
    try {
      const next = await saveEnergyPlant(
        callApi,
        change.plant ? plantFromDraft(change.plant) : stored,
        profileRevision(result),
        change.tariff,
        change.contract,
        change.appliances,
      );
      setSheet(null);
      setMessage(s('saved'));
      onSaved(next);
    } catch (error) {
      setFailure(s('saveFailed', { message: cl(toEnergyCoreError(error).message) }));
    } finally {
      setBusy(false);
    }
  };

  /* ---------- the rows ---------- */

  const taken = takenSensors(draft, locale);
  const takenBy = (holder: string) => Object.fromEntries(Object.entries(taken).filter(([, by]) => by !== holder));
  const withGrid = Boolean(stored.grid);
  const rows: React.ReactNode[] = [];
  for (const module of ENERGY_MODULES) {
    const plan = storedDraft[module];
    if (!plan) continue;
    const Icon = ICON[module];
    if (plan.total) {
      const incomplete = storedIssues.some((issue) => issue.module === module && issue.field === 'total');
      rows.push(
        <GlassListRow
          key={`${module}:total`}
          title={s('total', { name: c(MODULE_META[module].label) })}
          note={s('totalNote')}
          icon={<Sigma size={17} strokeWidth={2.2} />}
          iconShape="square"
          iconColor={COLOR[module]}
          value={incomplete ? <span className="energy-settings-warn">{s('toComplete')}</span> : undefined}
          opens
          onPress={() => open({ k: 'total', module })}
        />,
      );
    }
    plan.devices.forEach((device, index) => {
      const incomplete = storedIssues.some((issue) => issue.module === module && issue.deviceId === device.id);
      const reading = deviceReading(module, device, haStates, locale);
      const offline = result.module_status[module] === 'offline';
      rows.push(
        <GlassListRow
          key={device.id}
          title={deviceLabel(module, device, index, locale)}
          note={reading ?? (device.power.present ? s('noReading') : s('historyOnly'))}
          icon={<Icon size={17} strokeWidth={2.2} />}
          iconShape="square"
          iconColor={COLOR[module]}
          value={incomplete ? <span className="energy-settings-warn">{s('toComplete')}</span> : offline ? <span className="energy-settings-warn">{s('offline')}</span> : undefined}
          opens
          onPress={() => open({ k: 'device', module, id: device.id })}
        />,
      );
    });
  }

  const tariffNote = v2.tariff ? tariffSummary(v2.tariff, locale) : s('tariffNone');
  const contractNote = v2.contract
    ? s(v2.contract.warn ? 'contractRow' : 'contractRowOff', { kw: formatKw(v2.contract.power_kw) })
    : s('contractNone');
  const appliancesCount = v2.appliances?.length ?? 0;
  const appliancesNote = appliancesCount === 0 ? s('appliancesNone') : appliancesCount === 1 ? s('appliancesOne') : s('appliancesMany', { n: appliancesCount });

  /* ---------- the sheets ---------- */

  const doneAction = (onPress: () => void, disabled = false): GlassSheetAction => ({ label: s('done'), onPress, disabled: busy || disabled });
  const note = failure ? <span className="energy-settings-error" role="alert">{failure}</span> : undefined;
  let content: { title: React.ReactNode; detail?: React.ReactNode; action?: GlassSheetAction; body: React.ReactNode } | null = null;

  if (sheet?.k === 'device') {
    const plan = draft[sheet.module];
    const index = plan?.devices.findIndex((item) => item.id === sheet.id) ?? -1;
    const device = index >= 0 ? plan!.devices[index] : null;
    if (device) {
      const label = deviceLabel(sheet.module, device, index, locale);
      const issues = validatePlantDraft(draft, check, locale).filter((issue) => issue.module === sheet.module && issue.deviceId === device.id);
      content = {
        title: label,
        detail: c(MODULE_META[sheet.module].label),
        action: doneAction(() => void save({ plant: draft }), issues.length > 0),
        body: (
          <div className="energy-settings-sheet">
            <div className="energy-settings-card">
              <DeviceDetail
                module={sheet.module}
                device={device}
                index={index}
                states={haStates}
                discovery={discovery}
                meters={meters}
                taken={takenBy(label)}
                issues={issues}
                recommend={(role) => recommendedSensor(sheet.module, role, discovery, null, haStates, taken)}
                withHistory
                onChange={(next) => setDraft((current) => updateDevice(current, sheet.module, next))}
              />
            </div>
            <GlassList ariaLabel={s('remove')}>
              <GlassListRow title={s('remove')} tone="danger" icon={<Trash2 size={17} strokeWidth={2.2} />} iconShape="square" onPress={() => setRemoval({ module: sheet.module, id: device.id, name: label })} />
            </GlassList>
          </div>
        ),
      };
    }
  } else if (sheet?.k === 'total') {
    const total = draft[sheet.module]?.total;
    if (total) {
      const issues = validatePlantDraft(draft, check, locale).filter((issue) => issue.module === sheet.module && issue.field === 'total');
      content = {
        title: s('total', { name: c(MODULE_META[sheet.module].label) }),
        action: doneAction(() => void save({ plant: draft }), issues.length > 0),
        body: (
          <div className="energy-settings-sheet">
            <p className="energy-settings-lead">{c('Misura tutti i dispositivi insieme: Domus usa questo valore e non lo somma ai singoli dispositivi.')}</p>
            <div className="energy-settings-card">
              <TotalEditor
                module={sheet.module}
                total={total}
                haStates={haStates}
                discovery={discovery}
                meters={meters}
                taken={takenBy(`${c(MODULE_META[sheet.module].label)} · ${c('Sensore totale').toLocaleLowerCase(locale)}`)}
                issues={issues}
                onChange={(next) => (next === null ? void save({ plant: setTotal(draft, sheet.module, null) }) : setDraft((current) => setTotal(current, sheet.module, next)))}
              />
            </div>
          </div>
        ),
      };
    }
  } else if (sheet?.k === 'tariff') {
    const { tariff } = tariffFromForm(form, withGrid, locale);
    content = {
      title: s('tariff'),
      action: doneAction(() => void save({ tariff }), !tariff),
      body: (
        <div className="energy-settings-sheet">
          <p className="energy-settings-lead">{c(TARIFF_HINT)}</p>
          <div className="energy-settings-card energy-settings-tariff">
            <TariffFields form={form} onChange={setForm} withExport={withGrid} />
          </div>
          {v2.tariff ? (
            <GlassList ariaLabel={s('tariffRemove')}>
              <GlassListRow title={s('tariffRemove')} tone="danger" icon={<Trash2 size={17} strokeWidth={2.2} />} iconShape="square" disabled={busy} onPress={() => void save({ tariff: null })} />
            </GlassList>
          ) : null}
        </div>
      ),
    };
  } else if (sheet?.k === 'contract') {
    const text = contract.power.trim();
    const power = text ? Number(text.replace(',', '.')) : null;
    const valid = power !== null && Number.isFinite(power) && power >= 0.5 && power <= 100;
    content = {
      title: s('contract'),
      action: doneAction(() => void save({ contract: { power_kw: power as number, warn: contract.warn } }), !valid),
      body: (
        <div className="energy-settings-sheet">
          <p className="energy-settings-lead">{s('contractDetail')}</p>
          <GlassTextInput
            label={s('contractPower')}
            value={contract.power}
            placeholder="4,5"
            onInput={(value) => setContract((current) => ({ ...current, power: value }))}
            onCommit={(value) => setContract((current) => ({ ...current, power: value.trim() }))}
            clearLabel={s('clear')}
            describeProblem={() => s('contractProblem')}
            pattern="[0-9]+([.,][0-9]+)?"
            maxLength={6}
            error={Boolean(text) && !valid}
          />
          {text && !valid ? <p className="energy-settings-error">{s('contractProblem')}</p> : null}
          <GlassList ariaLabel={s('contractWarn')}>
            <GlassListRow
              title={s('contractWarn')}
              note={s('contractWarnNote')}
              icon={<Gauge size={17} strokeWidth={2.2} />}
              iconShape="square"
              iconColor="var(--glass-warn)"
              trailing={<GlassSwitch label={s('contractWarn')} checked={contract.warn} onChange={(warn: boolean) => setContract((current) => ({ ...current, warn }))} />}
            />
          </GlassList>
          {v2.contract ? (
            <GlassList ariaLabel={s('contractRemove')}>
              <GlassListRow title={s('contractRemove')} tone="danger" icon={<Trash2 size={17} strokeWidth={2.2} />} iconShape="square" disabled={busy} onPress={() => void save({ contract: null })} />
            </GlassList>
          ) : null}
        </div>
      ),
    };
  } else if (sheet?.k === 'appliances') {
    const candidates = applianceCandidates(haStates, known);
    // A chosen meter that Home Assistant no longer lists still shows, so it can be taken away.
    const listed = [...chosen.filter((id) => !candidates.includes(id)), ...candidates];
    const query = search.trim().toLocaleLowerCase(locale);
    const shown = query ? listed.filter((id) => `${sensorName(haStates, discovery, id)} ${id}`.toLocaleLowerCase(locale).includes(query)) : listed;
    const same = [...chosen].sort().join('|') === [...(v2.appliances ?? [])].sort().join('|');
    content = {
      title: s('appliancesRow'),
      action: doneAction(() => (same ? close() : void save({ appliances: chosen }))),
      body: (
        <div className="energy-settings-sheet">
          <p className="energy-settings-lead">{s('appliancesDetail')}</p>
          {listed.length > 6 ? <GlassSearchField value={search} onChange={setSearch} label={s('search')} placeholder={s('search')} clearLabel={s('clear')} /> : null}
          <GlassList ariaLabel={s('appliancesRow')} footer={listed.length === 0 ? s('appliancesEmpty') : shown.length === 0 ? s('appliancesNothing') : undefined}>
            {shown.map((id) => {
              const on = chosen.includes(id);
              const name = sensorName(haStates, discovery, id);
              return (
                <GlassListRow
                  key={id}
                  title={name}
                  note={id}
                  icon={<Plug size={17} strokeWidth={2.2} />}
                  iconShape="square"
                  iconColor="var(--fn-energy)"
                  trailing={
                    <GlassSwitch
                      label={name}
                      checked={on}
                      disabled={!on && chosen.length >= MAX_APPLIANCES}
                      onChange={(next: boolean) => setChosen((current) => (next ? [...current, id] : current.filter((item) => item !== id)))}
                    />
                  }
                />
              );
            })}
          </GlassList>
        </div>
      ),
    };
  }

  const confirmRemoval = () => {
    if (!removal) return;
    const next = removeDevice(draft, removal.module, removal.id);
    setRemoval(null);
    // A removal the integration would refuse (a total left with one device) is explained, never sent.
    const blocking = validatePlantDraft(next, check, locale).filter((issue) => issue.module === removal.module && !issue.deviceId);
    if (blocking.length > 0) {
      setFailure(cl(blocking[0].message));
      return;
    }
    void save({ plant: next });
  };
  const meterCheck = result.energy_meters;
  const verifying = meterCheck && (meterCheck.recorder === 'unavailable' || meterCheck.verification === 'incomplete')
    ? c(meterCheck.recorder === 'unavailable'
      ? 'Verifica dei contatori incompleta: il Recorder di Home Assistant non è attivo. I contatori restano configurati; riapri le impostazioni più tardi per verificarli.'
      : 'Verifica dei contatori incompleta: Home Assistant si sta ancora avviando. I contatori restano configurati; riapri le impostazioni più tardi per verificarli.')
    : null;

  return (
    <div className="energy-settings">
      {verifying ? <p className="energy-settings-note" role="status">{verifying}</p> : null}
      <GlassList title={s('plant')} headingLevel={2} footer={s('plantNote')}>
        {rows}
        {onRediscover ? <GlassListRow title={s('add')} icon={<Plus size={17} strokeWidth={2.4} />} iconShape="square" tone="energy" onPress={onRediscover} /> : null}
      </GlassList>

      <GlassList title={s('costs')} headingLevel={2}>
        <GlassListRow title={s('tariff')} note={tariffNote} icon={<Euro size={17} strokeWidth={2.2} />} iconShape="square" iconColor="var(--fn-energy)" opens onPress={() => open({ k: 'tariff' })} />
        {withGrid ? (
          <GlassListRow title={s('contract')} note={contractNote} icon={<Gauge size={17} strokeWidth={2.2} />} iconShape="square" iconColor="var(--glass-warn)" opens onPress={() => open({ k: 'contract' })} />
        ) : null}
      </GlassList>

      <GlassList title={s('appliances')} headingLevel={2} footer={s('appliancesNote')}>
        <GlassListRow title={s('appliancesRow')} note={appliancesNote} icon={<Plug size={17} strokeWidth={2.2} />} iconShape="square" iconColor="var(--ui-text-secondary)" opens onPress={() => open({ k: 'appliances' })} />
      </GlassList>

      {message ? <p className="energy-settings-note" role="status">{message}</p> : null}

      {onReset ? <FunctionResetSection fn="energy" callApi={callApi} onReset={onReset} onRestored={onRestored} /> : null}

      <GlassSheet
        isOpen={Boolean(content)}
        onClose={close}
        title={content?.title ?? ''}
        detail={content?.detail}
        action={content?.action}
        note={note}
        fn="energy"
      >
        {content?.body ?? null}
      </GlassSheet>

      <GlassConfirmDialog
        isOpen={Boolean(removal)}
        onClose={() => setRemoval(null)}
        onConfirm={confirmRemoval}
        title={removal ? s('removeTitle', { name: removal.name }) : ''}
        description={s('removeText')}
        confirmLabel={s('removeConfirm')}
        cancelLabel={c('Annulla')}
        icon={<Trash2 size={22} strokeWidth={2.2} />}
        iconTone="danger"
        confirmTone="danger"
        busy={busy}
      />
    </div>
  );
}

export default EnergySettingsSheets;

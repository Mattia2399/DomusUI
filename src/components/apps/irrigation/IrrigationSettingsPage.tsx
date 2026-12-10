import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import { CloudRain, CloudSunRain, Droplet, Droplets, Gauge, Layers, Lock, Plus, ShieldCheck, Sprout, Thermometer, TriangleAlert } from 'lucide-react';
import { GlassButton } from '../../ui/GlassButton';
import { GlassChips } from '../../ui/GlassChips';
import { GlassList } from '../../ui/GlassList';
import { GlassListRow } from '../../ui/GlassListRow';
import { GlassSearchField } from '../../ui/GlassSearchField';
import { GlassSegmented } from '../../ui/GlassSegmented';
import { GlassSheet } from '../../ui/GlassSheet';
import { GlassStepper } from '../../ui/GlassStepper';
import { GlassTextInput } from '../../ui/GlassTextInput';
import { GlassNotice } from '../../ui/GlassNotice';
import { GlassSwitch } from '../../ui/GlassSwitch';
import { useI18n } from '../../../i18n/I18nProvider';
import type { TranslationKey } from '../../../i18n/translations';
import {
  applyIrrigationEntitySuggestions,
  getIrrigationEntityMetadata,
  irrigationEntityChoices,
  IRRIGATION_ABSOLUTE_MAX_DURATION_MIN,
  IRRIGATION_MINIMUM_MAX_DURATION_MIN,
  type IrrigationConfigurationModel,
  type IrrigationConfigurationZone,
  type IrrigationEntityState,
} from './irrigationConfigurationModel';
import './irrigationPrograms.css';
import './irrigationSettings.css';

/*
 * Impostazioni of Irrigazione: docs/design/irrigazione/irrigazione-prototipo.html (pSet; pZones, sheetZEdit,
 * pSensors, pSafety). The page is the level 2; Zone e valvole, Sensori and Sicurezza open in one sheet
 * (level 3), as the pages of the prototype over the settings. Every choice is saved at once to the Core,
 * as the switches of the prototype: no draft and no "Salva", except for a zone, which is a small form.
 * Not here: "Salta se pioverà" and the robot, which the Core does not have yet (approved-design.md).
 */

/**
 * The seasons of the prototype and the percent the Core applies to every duration, in order. "Normale"
 * (100%, the value the Core starts from) is not in the prototype: added on 22/11/2026.
 */
export const IRRIGATION_SEASONS = [['winter', 50], ['spring', 80], ['normal', 100], ['summer', 120]] as const;
const NAME_MAX = 40;

type GlobalField = 'rainSensorEntityId' | 'weatherEntityId' | 'humidityEntityId' | 'outdoorTempEntityId' | 'soilMoistureEntityId' | 'waterUsageEntityId' | 'waterAverageEntityId';
type Source = 'binary' | 'weather' | 'sensor';
type Icon = ComponentType<{ size?: number; strokeWidth?: number; 'aria-hidden'?: boolean }>;

const SENSOR_GROUPS: readonly { key: 'weather' | 'water' | 'soil'; foot?: TranslationKey; fields: readonly { field: GlobalField; labelKey: TranslationKey; icon: Icon; source: Source }[] }[] = [
  { key: 'weather', foot: 'irrigation.settings.rainFoot', fields: [
    { field: 'rainSensorEntityId', labelKey: 'irrigation.config.field.rain', icon: CloudRain, source: 'binary' },
    { field: 'weatherEntityId', labelKey: 'irrigation.config.field.weather', icon: CloudRain, source: 'weather' },
    { field: 'humidityEntityId', labelKey: 'irrigation.config.field.humidity', icon: Droplets, source: 'sensor' },
    { field: 'outdoorTempEntityId', labelKey: 'irrigation.config.field.temperature', icon: Thermometer, source: 'sensor' },
  ] },
  { key: 'water', foot: 'irrigation.settings.waterFoot', fields: [
    { field: 'waterUsageEntityId', labelKey: 'irrigation.config.field.usage', icon: Gauge, source: 'sensor' },
    { field: 'waterAverageEntityId', labelKey: 'irrigation.config.field.average', icon: Gauge, source: 'sensor' },
  ] },
  { key: 'soil', fields: [
    { field: 'soilMoistureEntityId', labelKey: 'irrigation.config.field.soil', icon: Sprout, source: 'sensor' },
  ] },
];
const ALL_FIELDS = SENSOR_GROUPS.flatMap((group) => group.fields);

type View = null | { kind: 'zones' } | { kind: 'zone'; id: string | 'new'; fromList: boolean } | { kind: 'sensors' } | { kind: 'pick'; field: GlobalField } | { kind: 'safety' };

type Props = {
  config: IrrigationConfigurationModel;
  canConfigure: boolean;
  /** Home Assistant and the Core answer: the choices can be saved. */
  available: boolean;
  binarySensorOptions: string[];
  weatherOptions: string[];
  sensorOptions: string[];
  zoneEntityOptions: string[];
  entityStates: Record<string, IrrigationEntityState>;
  iconOptions: readonly { key: string; icon: Icon }[];
  /** A new zone with the defaults of the page, not yet saved. */
  createZone: (zones: IrrigationConfigurationZone[]) => IrrigationConfigurationZone;
  /** Saves the whole configuration to the Core; false when it did not go. */
  onSave: (config: IrrigationConfigurationModel) => Promise<boolean>;
  /**
   * Opens a sheet as the page appears: Zone e valvole (the old "Gestisci zone", its link in Consumi) or the
   * editor of a zone ("Modifica la zona" of the panel of a zone).
   */
  openRequest?: { kind: 'zones' } | { kind: 'zone'; id: string } | null;
  onRequestHandled?: () => void;
  /** «Ricomincia da zero» and «Ripristina», at the bottom (FunctionResetSection). */
  resetSection?: ReactNode;
};

export function IrrigationSettingsPage({
  config, canConfigure, available, binarySensorOptions, weatherOptions, sensorOptions, zoneEntityOptions, entityStates,
  iconOptions, createZone, onSave, openRequest = null, onRequestHandled, resetSection,
}: Props) {
  const { t } = useI18n();
  const [view, setView] = useState<View>(null);
  const [busy, setBusy] = useState(false);
  const editable = canConfigure && available && !busy;
  const save = async (patch: Partial<IrrigationConfigurationModel>) => {
    setBusy(true);
    const done = await onSave({ ...config, ...patch });
    setBusy(false);
    return done;
  };

  useEffect(() => {
    if (!openRequest) return;
    if (openRequest.kind === 'zones') setView({ kind: 'zones' });
    else if (config.zones.some((zone) => zone.id === openRequest.id)) setView({ kind: 'zone', id: openRequest.id, fromList: false });
    onRequestHandled?.();
  }, [openRequest, config.zones, onRequestHandled]);

  const percent = config.seasonalPercent ?? 100;
  const season = IRRIGATION_SEASONS.find(([, value]) => value === percent)?.[0];
  const missingSensors = ALL_FIELDS.filter(({ field }) => !config[field]?.trim()).length;
  const zones = config.zones;
  const iconOf = (zone: IrrigationConfigurationZone) => iconOptions.find((option) => option.key === zone.iconKey)?.icon ?? Droplets;
  const optionsBySource: Record<Source, string[]> = { binary: binarySensorOptions, weather: weatherOptions, sensor: sensorOptions };

  return (
    <div className="irr-settings">
      {!available ? <GlassNotice placement="inline" tone="warning" icon={<TriangleAlert />} title={t('irrigation.settings.unavailable')} /> : null}
      {available && !canConfigure ? <GlassNotice placement="inline" tone="tool" icon={<Lock />} title={t('irrigation.settings.readOnly')} /> : null}

      <section className="irr-editor-section">
        <span className="glass-list-caption" id="irr-season">{t('irrigation.settings.season')}</span>
        <div className="irr-settings-panel page-glass">
          <GlassSegmented
            ariaLabel={t('irrigation.settings.season')}
            value={season}
            onChange={(value) => { const next = IRRIGATION_SEASONS.find(([key]) => key === value); if (next) void save({ seasonalPercent: next[1] }); }}
            options={IRRIGATION_SEASONS.map(([key]) => ({ value: key, label: t(`irrigation.settings.season.${key}`), disabled: !editable }))}
          />
          <span className="irr-settings-panel-note">{t('irrigation.settings.seasonNote', { percent })}</span>
        </div>
      </section>

      <GlassList caption={t('irrigation.settings.weather')}>
        <GlassListRow
          title={t('irrigation.settings.rainStop')}
          note={config.rainSensorEntityId ? t('irrigation.settings.rainStopNote') : t('irrigation.settings.rainStopMissing')}
          icon={<CloudRain size={17} />} iconShape="square" tone="irrigation"
          trailing={<GlassSwitch label={t('irrigation.settings.rainStop')} checked={config.rainSensorEnabled} busy={busy}
            disabled={!editable || !config.rainSensorEntityId} onChange={(rainSensorEnabled) => void save({ rainSensorEnabled })} />}
        />
        {/* In the prototype (pSet); the Core does not read the forecast yet. */}
        <GlassListRow title={t('irrigation.settings.forecast')} note={t('irrigation.settings.forecastNote')} muted
          icon={<CloudSunRain size={17} />} iconShape="square" tone="tool"
          value={<span className="irr-soon">{t('irrigation.settings.soon')}</span>} />
      </GlassList>

      <GlassList caption={t('irrigation.settings.other')}>
        <GlassListRow title={t('irrigation.settings.zones')} value={zones.length === 1 ? t('irrigation.settings.zonesOne') : t('irrigation.settings.zonesCount', { count: zones.length })} icon={<Sprout size={17} />} iconShape="square" opens onPress={() => setView({ kind: 'zones' })} />
        <GlassListRow title={t('irrigation.settings.sensors')} value={missingSensors ? t('irrigation.settings.sensorsMissing', { count: missingSensors }) : t('irrigation.settings.sensorsAll')} icon={<Layers size={17} />} iconShape="square" opens onPress={() => setView({ kind: 'sensors' })} />
        <GlassListRow title={t('irrigation.settings.safety')} value={t('irrigation.settings.safetyMax', { minutes: config.maximumManualDurationMin })} icon={<ShieldCheck size={17} />} iconShape="square" opens onPress={() => setView({ kind: 'safety' })} />
      </GlassList>

      {resetSection}

      <GlassSheet
        isOpen={view?.kind === 'zones' || view?.kind === 'sensors' || view?.kind === 'safety' || view?.kind === 'pick'}
        onClose={() => setView(view?.kind === 'pick' ? { kind: 'sensors' } : null)}
        title={view?.kind === 'zones' ? t('irrigation.settings.zones') : view?.kind === 'safety' ? t('irrigation.settings.safety') : view?.kind === 'pick' ? t(ALL_FIELDS.find(({ field }) => field === view.field)?.labelKey ?? 'irrigation.settings.sensors') : t('irrigation.settings.sensors')}
        detail={view?.kind === 'zones' ? t('irrigation.settings.zonesDetail') : view?.kind === 'safety' ? t('irrigation.settings.safetyDetail') : view?.kind === 'sensors' ? t('irrigation.settings.sensorsDetail') : undefined}
      >
        {view?.kind === 'zones' ? (
          <GlassList footer={t('irrigation.settings.zonesFoot')}>
            {zones.map((zone) => {
              const ZoneIcon = iconOf(zone);
              const valve = zone.entityId ? getIrrigationEntityMetadata(zone.entityId, entityStates).friendlyName : t('irrigation.settings.noValve');
              return (
                <GlassListRow key={zone.id} title={zone.name} note={zone.soilMoistureEntityId ? `${valve} · ${t('irrigation.settings.withSoil')}` : valve}
                  icon={<ZoneIcon size={17} />} iconShape="square" tone="irrigation" opens onPress={() => setView({ kind: 'zone', id: zone.id, fromList: true })} />
              );
            })}
            {canConfigure ? <GlassListRow title={<span className="irr-add">{t('irrigation.settings.addZone')}</span>} icon={<Plus size={17} strokeWidth={2.4} />} iconShape="square" disabled={!editable} onPress={() => setView({ kind: 'zone', id: 'new', fromList: true })} /> : null}
          </GlassList>
        ) : view?.kind === 'sensors' ? (
          <IrrigationSensors config={config} entityStates={entityStates} editable={editable}
            canSuggest={editable && missingSensors > 0}
            onPick={(field) => setView({ kind: 'pick', field })}
            onUseFound={() => {
              const found = applyIrrigationEntitySuggestions(config, { binarySensorOptions, weatherOptions, sensorOptions, zoneEntityOptions }, entityStates);
              void save({ ...Object.fromEntries(ALL_FIELDS.map(({ field }) => [field, config[field]?.trim() ? config[field] : found[field]])) });
            }} />
        ) : view?.kind === 'pick' ? (
          <IrrigationEntityPick
            field={view.field}
            value={config[view.field] ?? ''}
            options={optionsBySource[ALL_FIELDS.find(({ field }) => field === view.field)!.source]}
            entityStates={entityStates}
            disabled={!editable}
            label={t(ALL_FIELDS.find(({ field }) => field === view.field)!.labelKey)}
            noneLabel={t('irrigation.settings.none')}
            onChange={(entityId) => {
              const field = view.field;
              // Without a rain sensor, "Ferma quando piove" cannot stay on.
              const patch: Partial<IrrigationConfigurationModel> = field === 'rainSensorEntityId' && !entityId ? { rainSensorEntityId: '', rainSensorEnabled: false } : { [field]: entityId };
              void save(patch).then((done) => { if (done) setView({ kind: 'sensors' }); });
            }}
          />
        ) : view?.kind === 'safety' ? (
          <IrrigationSafety config={config} editable={editable} onSave={save} zoneCount={zones.filter((zone) => zone.entityId).length} />
        ) : <span />}
      </GlassSheet>

      <IrrigationZoneEditor
        zone={view?.kind === 'zone' ? (view.id === 'new' ? null : zones.find((zone) => zone.id === view.id) ?? null) : null}
        isOpen={view?.kind === 'zone'}
        zones={zones}
        iconOptions={iconOptions}
        valveOptions={zoneEntityOptions}
        soilOptions={sensorOptions}
        entityStates={entityStates}
        editable={editable}
        canDelete={zones.length > 1}
        createZone={() => createZone(zones)}
        onClose={() => setView(view?.kind === 'zone' && view.fromList ? { kind: 'zones' } : null)}
        onSave={async (zone, remove) => {
          const next = remove ? zones.filter((item) => item.id !== zone.id)
            : zones.some((item) => item.id === zone.id) ? zones.map((item) => (item.id === zone.id ? zone : item)) : [...zones, zone];
          const done = await save({ zones: next });
          if (done) setView(view?.kind === 'zone' && view.fromList ? { kind: 'zones' } : null);
        }}
      />
    </div>
  );
}

function IrrigationSensors({ config, entityStates, editable, canSuggest, onPick, onUseFound }: {
  config: IrrigationConfigurationModel;
  entityStates: Record<string, IrrigationEntityState>;
  editable: boolean;
  canSuggest: boolean;
  onPick: (field: GlobalField) => void;
  onUseFound: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="irr-editor">
      {SENSOR_GROUPS.map((group) => (
        <GlassList key={group.key} caption={t(`irrigation.settings.group.${group.key}`)} footer={group.foot ? t(group.foot) : undefined}>
          {group.fields.map(({ field, labelKey, icon: FieldIcon }) => {
            const entityId = config[field]?.trim();
            const metadata = entityId ? getIrrigationEntityMetadata(entityId, entityStates) : null;
            return (
              <GlassListRow key={field} title={t(labelKey)} note={metadata ? metadata.friendlyName : t('irrigation.settings.none')}
                value={metadata ? (metadata.available ? `${metadata.stateLabel}${metadata.unit ? ` ${metadata.unit}` : ''}` : t('irrigation.config.unavailable')) : undefined}
                icon={<FieldIcon size={17} />} iconShape="square" opens disabled={!editable} onPress={() => onPick(field)} />
            );
          })}
        </GlassList>
      ))}
      {canSuggest ? <GlassButton variant="pill" className="page-sheet-action is-quiet" onClick={onUseFound}>{t('irrigation.settings.useFound')}</GlassButton> : null}
    </div>
  );
}

/**
 * The choice of an entity for a role (prototype sheetPick): a search by name, then only the entities of the
 * right kind, the one found by itself marked "Trovato da solo". A house may have hundreds of sensors: the
 * others come with the search, a few at a time (irrigationEntityChoices).
 */
function IrrigationEntityPick({ field, value, options, entityStates, disabled, label, caption, noneLabel, used, icon, onChange }: {
  field: GlobalField | 'zoneEntityId';
  value: string;
  options: readonly string[];
  entityStates: Record<string, IrrigationEntityState>;
  disabled: boolean;
  /** Spoken name of the list and of the search. */
  label: string;
  /** The small capital caption over it, inside a form. */
  caption?: string;
  /** The row to choose none, for what is optional. */
  noneLabel?: string;
  /** Taken by another zone: shown, not to be chosen. */
  used?: ReadonlySet<string>;
  icon?: ReactNode;
  onChange: (entityId: string) => void;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const choices = useMemo(
    () => irrigationEntityChoices(field, options, entityStates, { query, current: value, taken: used }),
    [field, options, entityStates, query, value, used],
  );
  // The state in words, as the prototype ("Asciutto"), for the few kinds this choice shows.
  const reading = (entityId: string, metadata: ReturnType<typeof getIrrigationEntityMetadata>) => {
    if (!metadata.available) return t('irrigation.config.unavailable');
    const state = metadata.state.toLowerCase();
    const domain = entityId.split('.')[0];
    if (domain === 'binary_sensor' && (state === 'on' || state === 'off')) {
      return metadata.deviceClass === 'moisture' ? t(state === 'on' ? 'irrigation.settings.state.wet' : 'irrigation.settings.state.dry') : t(state === 'on' ? 'irrigation.settings.state.on' : 'irrigation.settings.state.off');
    }
    if ((domain === 'switch' || domain === 'input_boolean') && (state === 'on' || state === 'off')) return t(state === 'on' ? 'irrigation.settings.state.on' : 'irrigation.settings.state.off');
    if (domain === 'valve' && (state === 'open' || state === 'closed')) return t(state === 'open' ? 'irrigation.settings.state.open' : 'irrigation.settings.state.closed');
    return `${metadata.stateLabel}${metadata.unit ? ` ${metadata.unit}` : ''}`;
  };
  const searching = query.trim().length > 0;
  const foot = searching && !choices.shown.length
    ? t('irrigation.settings.pick.nothing')
    : choices.hidden
      ? t('irrigation.settings.pick.more', { count: choices.hidden })
      : !searching && choices.onlyFitting
        ? t('irrigation.settings.pick.onlyFitting')
        : undefined;
  return (
    <section className="irr-editor-section">
      {caption ? <span className="glass-list-caption">{caption}</span> : null}
      <GlassSearchField value={query} onChange={setQuery} label={`${label}: ${t('irrigation.settings.pick.search')}`}
        placeholder={t('irrigation.settings.pick.search')} clearLabel={t('irrigation.settings.pick.clear')} />
      <GlassList ariaLabel={label} footer={foot}>
        {noneLabel && !searching ? (
          <GlassListRow role="radio" selected={!value} disabled={disabled} title={noneLabel} onPress={() => onChange('')} />
        ) : null}
        {choices.shown.map((entityId) => {
          const metadata = getIrrigationEntityMetadata(entityId, entityStates);
          const taken = Boolean(used?.has(entityId));
          const on = value === entityId;
          return (
            <GlassListRow key={entityId} role="radio" selected={on} disabled={disabled || taken}
              icon={icon} iconShape={icon ? 'square' : undefined} tone={icon && on ? 'irrigation' : undefined}
              title={metadata.friendlyName}
              note={taken ? t('irrigation.settings.valveUsed') : `${entityId} · ${reading(entityId, metadata)}`}
              value={entityId === choices.suggested ? <span className="irr-found">{t('irrigation.settings.pick.found')}</span> : undefined}
              onPress={() => onChange(entityId)} />
          );
        })}
      </GlassList>
    </section>
  );
}

function IrrigationSafety({ config, editable, zoneCount, onSave }: {
  config: IrrigationConfigurationModel;
  editable: boolean;
  zoneCount: number;
  onSave: (patch: Partial<IrrigationConfigurationModel>) => Promise<boolean>;
}) {
  const { t } = useI18n();
  const maximumTogether = Math.max(1, Math.min(4, zoneCount));
  const stepper = (value: number, min: number, max: number, step: number, label: string, unit: string, onValueChange: (value: number) => void) => (
    <span className="irr-editor-step">
      <GlassStepper value={value} min={min} max={max} step={step} size="compact" label={label} disabled={!editable}
        decreaseLabel={t('irrigation.settings.less')} increaseLabel={t('irrigation.settings.more')} format={(next) => `${next}${unit}`} onValueChange={onValueChange} />
    </span>
  );
  return (
    <div className="irr-editor">
      <GlassList caption={t('irrigation.settings.manual')}>
        <GlassListRow title={t('irrigation.settings.maxTitle')} note={t('irrigation.settings.maxNote')}
          value={stepper(config.maximumManualDurationMin, IRRIGATION_MINIMUM_MAX_DURATION_MIN, IRRIGATION_ABSOLUTE_MAX_DURATION_MIN, 5, t('irrigation.settings.maxTitle'), ' min',
            (maximumManualDurationMin) => void onSave({ maximumManualDurationMin }))} />
      </GlassList>
      <GlassList caption={t('irrigation.settings.together')}>
        <GlassListRow title={t('irrigation.settings.togetherTitle')} note={t('irrigation.settings.togetherNote')}
          value={stepper(Math.min(config.maxConcurrentZones, maximumTogether), 1, maximumTogether, 1, t('irrigation.settings.togetherTitle'), '',
            (maxConcurrentZones) => void onSave({ maxConcurrentZones, ...(maxConcurrentZones === 1 ? { parallelSafetyAcknowledged: false } : {}) }))} />
      </GlassList>
      {config.maxConcurrentZones > 1 ? (
        <GlassList ariaLabel={t('irrigation.settings.ack')}>
          <GlassListRow title={t('irrigation.settings.ack')} note={t('irrigation.settings.ackNote')}
            trailing={<GlassSwitch label={t('irrigation.settings.ack')} checked={config.parallelSafetyAcknowledged}
              disabled={!editable} onChange={(parallelSafetyAcknowledged) => void onSave({ parallelSafetyAcknowledged })} />} />
        </GlassList>
      ) : null}
      <section className="irr-editor-section">
        <span className="glass-list-caption">{t('irrigation.settings.unav')}</span>
        <div className="irr-settings-panel page-glass">
          <GlassSegmented ariaLabel={t('irrigation.settings.unav')} value={config.blockOnRainSensorUnavailable ? 'stop' : 'go'}
            onChange={(value) => void onSave({ blockOnRainSensorUnavailable: value === 'stop' })}
            options={[{ value: 'stop', label: t('irrigation.settings.unavStop'), disabled: !editable }, { value: 'go', label: t('irrigation.settings.unavGo'), disabled: !editable }]} />
        </div>
      </section>
      <section className="irr-editor-section">
        <span className="glass-list-caption">{t('irrigation.settings.during')}</span>
        <div className="irr-settings-panel page-glass">
          <GlassSegmented ariaLabel={t('irrigation.settings.during')} value={config.rainDuringCycle}
            onChange={(rainDuringCycle) => void onSave({ rainDuringCycle })}
            options={[{ value: 'stop_immediately' as const, label: t('irrigation.settings.duringStop'), disabled: !editable }, { value: 'finish_active' as const, label: t('irrigation.settings.duringFinish'), disabled: !editable }]} />
        </div>
      </section>
    </div>
  );
}

function IrrigationZoneEditor({ zone, isOpen, zones, iconOptions, valveOptions, soilOptions, entityStates, editable, canDelete, createZone, onClose, onSave }: {
  zone: IrrigationConfigurationZone | null;
  isOpen: boolean;
  zones: IrrigationConfigurationZone[];
  iconOptions: readonly { key: string; icon: Icon }[];
  valveOptions: string[];
  soilOptions: string[];
  entityStates: Record<string, IrrigationEntityState>;
  editable: boolean;
  canDelete: boolean;
  createZone: () => IrrigationConfigurationZone;
  onClose: () => void;
  onSave: (zone: IrrigationConfigurationZone, remove: boolean) => Promise<void>;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState<IrrigationConfigurationZone | null>(null);
  const [invalid, setInvalid] = useState(false);
  // Each opening starts its fields again: a sheet reopened during its closing animation keeps its
  // content mounted, and a name typed but not saved must not come back.
  const [opening, setOpening] = useState(0);
  useEffect(() => {
    if (!isOpen) { setDraft(null); return; }
    setDraft(zone ? { ...zone } : createZone());
    setOpening((count) => count + 1);
    setInvalid(false);
    // A new opening starts from the zone as saved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, zone?.id]);
  const isNew = !zone;
  const used = new Set(zones.filter((item) => item.id !== draft?.id).map((item) => item.entityId).filter(Boolean));
  const DraftIcon = iconOptions.find((option) => option.key === draft?.iconKey)?.icon ?? Droplets;
  const change = (patch: Partial<IrrigationConfigurationZone>) => setDraft((current) => (current ? { ...current, ...patch } : current));
  const submit = () => {
    if (!draft) return;
    const name = draft.name.trim();
    if (!name || !draft.entityId) { setInvalid(true); return; }
    void onSave({ ...draft, name }, false);
  };
  return (
    <GlassSheet
      isOpen={isOpen && Boolean(draft)}
      onClose={onClose}
      title={isNew ? t('irrigation.settings.zoneNew') : t('irrigation.settings.zoneEdit')}
      action={editable ? { label: t('irrigation.settings.save'), onPress: submit } : undefined}
      note={invalid ? <span role="alert">{t('irrigation.settings.zoneInvalid')}</span> : undefined}
    >
      {draft ? (
        <div className="irr-editor" key={opening}>
          <div className="irr-zone-name">
            <span className="irr-zone-icon" aria-hidden="true"><DraftIcon size={22} /></span>
            <GlassTextInput label={t('irrigation.settings.zoneName')} value={draft.name} placeholder={t('irrigation.settings.zoneName')} maxLength={NAME_MAX}
              clearLabel={t('irrigation.settings.clearName')} describeProblem={() => t('irrigation.settings.nameTooLong', { count: NAME_MAX })}
              onCommit={(name) => change({ name })} />
          </div>
          <GlassChips
            ariaLabel={t('irrigation.settings.zoneIcon')}
            value={typeof draft.iconKey === 'string' ? draft.iconKey : null}
            onChange={(iconKey) => change({ iconKey })}
            disabled={!editable}
            className="irr-zone-icons"
            options={iconOptions.map(({ key, icon: OptionIcon }) => ({ value: key, label: <OptionIcon size={18} aria-hidden /> }))}
          />
          {/* Only the valves and the switches named for watering; the others with a search. */}
          <IrrigationEntityPick field="zoneEntityId" value={draft.entityId} options={valveOptions} entityStates={entityStates}
            disabled={!editable} label={t('irrigation.settings.valve')} caption={t('irrigation.settings.valve')} used={used}
            icon={<Droplet size={16} />} onChange={(entityId) => change({ entityId })} />
          <IrrigationEntityPick field="soilMoistureEntityId" value={draft.soilMoistureEntityId ?? ''} options={soilOptions} entityStates={entityStates}
            disabled={!editable} label={t('irrigation.settings.soil')} caption={t('irrigation.settings.soil')} noneLabel={t('irrigation.settings.noSoil')}
            onChange={(soilMoistureEntityId) => change({ soilMoistureEntityId })} />
          {!isNew && canDelete && editable ? (
            <GlassButton variant="pill" className="page-sheet-action is-quiet irr-editor-delete" onClick={() => void onSave(draft, true)}>
              {t('irrigation.settings.deleteZone')}
            </GlassButton>
          ) : null}
        </div>
      ) : <span />}
    </GlassSheet>
  );
}

export default IrrigationSettingsPage;

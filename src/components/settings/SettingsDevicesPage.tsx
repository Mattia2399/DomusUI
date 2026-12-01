import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { BatteryMedium, CircleAlert, Clock, Clock3, Copy, DownloadCloud, ExternalLink, Home, Puzzle, Router, Signal, Tag, Wifi, WifiOff, Box } from 'lucide-react';
import type { HaArea } from '../../hooks/useHaLiveConnection';
import { useI18n } from '../../i18n/I18nProvider';
import type { HaDeviceRegistryEntry, HaEntityRegistryEntry } from '../../services/haRegistryPresentation';
import type { HaStateTranslations } from '../../services/haStateTranslations';
import { projectSettingsDeviceRooms, type SettingsHouseContext } from '../../services/settingsHouseContext';
import type { Widget } from '../../types/dashboardModels';
import type { MockEntityStateMap } from '../../types/ha';
import { GlassList } from '../ui/GlassList';
import { GlassListRow } from '../ui/GlassListRow';
import { GlassSearchField } from '../ui/GlassSearchField';
import { GlassSegmented } from '../ui/GlassSegmented';
import { GlassSheet } from '../ui/GlassSheet';
import { buildDeviceHealthSnapshots, type DeviceHealthSnapshot } from './deviceHealthModel';
import { formatRelativeTime } from './entityStateFormat';
import { deviceIcon, deviceRowValue, deviceSubtitle, translatedIssue, translatedStatusLabel } from './settingsDeviceRows';
import { buildEntityEntries, entityIcon, formatAttribute, humanize, useHaStateTranslations, type EntityListEntry } from './settingsEntityRows';

/*
 * Impostazioni › Dispositivi ed entità (impostazioni.html, "devices"): one page with the two lists, a
 * search and, for the devices, those that need a look first. A device opens a sheet with its state,
 * room and entities; an entity is a step of that same sheet. The lists are long in a real home: they
 * show a page at a time, "Mostra altri" for the next one.
 */

const DEVICE_PAGE = 60;
const ENTITY_PAGE = 80;

type View = 'devices' | 'entities';
type Sheet = { kind: 'device'; id: string; entityId: string | null } | { kind: 'entity'; id: string };

export type SettingsDevicesPageProps = {
  view: View;
  /** The device opened by its old address (/settings/devices/:id), if any. */
  deviceId?: string | null;
  onNavigate: (path: string) => void;
  connected: boolean;
  haStates: MockEntityStateMap;
  entityRegistry?: HaEntityRegistryEntry[];
  deviceRegistry?: HaDeviceRegistryEntry[];
  areas?: HaArea[];
  houseContext?: SettingsHouseContext | null;
  widgets?: Widget[];
  /** The threshold of the Avvisi (homeAttentionPreferences): the same battery "low" everywhere. */
  batteryWarningThreshold?: number;
  loadStateTranslations?: (language: string) => Promise<HaStateTranslations>;
  developerMode?: boolean;
};

const needsLook = (device: DeviceHealthSnapshot) =>
  device.status === 'offline' || device.issues.some((issue) => issue.code === 'battery_low');

export function SettingsDevicesPage({
  view,
  deviceId = null,
  onNavigate,
  connected,
  haStates,
  entityRegistry = [],
  deviceRegistry = [],
  areas = [],
  houseContext,
  widgets = [],
  batteryWarningThreshold = 20,
  loadStateTranslations,
  developerMode = false,
}: SettingsDevicesPageProps) {
  const { locale, t } = useI18n();
  const translations = useHaStateTranslations(loadStateTranslations, locale);
  const [query, setQuery] = useState('');
  const [deviceCount, setDeviceCount] = useState(DEVICE_PAGE);
  const [entityCount, setEntityCount] = useState(ENTITY_PAGE);
  const [sheet, setSheet] = useState<Sheet | null>(deviceId ? { kind: 'device', id: deviceId, entityId: null } : null);
  const [showDiagnostic, setShowDiagnostic] = useState(false);
  const [copied, setCopied] = useState(false);
  const search = useDeferredValue(query.trim().toLocaleLowerCase(locale));

  useEffect(() => {
    if (deviceId) setSheet({ kind: 'device', id: deviceId, entityId: null });
  }, [deviceId]);
  useEffect(() => {
    setDeviceCount(DEVICE_PAGE);
    setEntityCount(ENTITY_PAGE);
  }, [search, view]);

  const devices = useMemo(
    () => projectSettingsDeviceRooms(buildDeviceHealthSnapshots({
      locale, connected, states: haStates, entityRegistry, deviceRegistry, areas, widgets, batteryWarningThreshold,
    }), houseContext ?? null),
    [areas, batteryWarningThreshold, connected, deviceRegistry, entityRegistry, haStates, houseContext, locale, widgets],
  );
  const entities = useMemo<EntityListEntry[]>(
    () => buildEntityEntries({ haStates, entityRegistry, deviceRegistry, areas, houseContext, translations, locale, t }),
    [areas, deviceRegistry, entityRegistry, haStates, houseContext, locale, t, translations],
  );

  // One search for both: name, room, maker and model, entity ids; "light." finds the lights.
  const matchingDevices = useMemo(() => (search
    ? devices.filter((device) => [device.name, device.areaName, device.manufacturer, device.model, ...device.entities.map((entity) => `${entity.name} ${entity.id}`)]
      .filter(Boolean).join(' ').toLocaleLowerCase(locale).includes(search))
    : devices), [devices, locale, search]);
  const matchingEntities = useMemo(() => (search
    ? entities.filter((entry) => [entry.name, entry.id, entry.areaLabel, entry.domainLabel, entry.deviceName]
      .filter(Boolean).join(' ').toLocaleLowerCase(locale).includes(search))
    : entities), [entities, locale, search]);
  // The entity id under the name only where two entities have the same name.
  const repeatedNames = useMemo(() => {
    const seen = new Map<string, number>();
    entities.forEach((entry) => seen.set(entry.name, (seen.get(entry.name) ?? 0) + 1));
    return new Set([...seen].filter(([, count]) => count > 1).map(([name]) => name));
  }, [entities]);

  const toCheck = matchingDevices.filter(needsLook);
  const activeEntities = matchingEntities.filter((entry) => !entry.disabled);
  const disabledEntities = matchingEntities.filter((entry) => entry.disabled);

  const closeSheet = () => {
    setSheet(null);
    setShowDiagnostic(false);
    setCopied(false);
    if (deviceId) onNavigate('/settings/devices');
  };

  const deviceRow = (device: DeviceHealthSnapshot, withIssue = false) => {
    const Icon = deviceIcon(device);
    const issue = withIssue ? device.issues.find((entry) => entry.code !== 'update_available') : undefined;
    return (
      <GlassListRow
        key={device.id}
        title={device.name}
        note={issue ? translatedIssue(issue, device, t).label : deviceSubtitle(device)}
        icon={<Icon size={17} />}
        iconShape="square"
        tone={device.status === 'offline' ? 'danger' : device.status === 'warning' ? 'warning' : undefined}
        value={withIssue ? undefined : deviceRowValue(device, t) ?? translatedStatusLabel(device.status, t)}
        opens
        onPress={() => setSheet({ kind: 'device', id: device.id, entityId: null })}
      />
    );
  };
  const entityRow = (entry: EntityListEntry, onPress: () => void) => {
    const Icon = entityIcon(entry.domain);
    return (
      <GlassListRow
        key={entry.id}
        title={entry.name}
        note={repeatedNames.has(entry.name) ? entry.id : undefined}
        icon={<Icon size={17} />}
        iconShape="square"
        tone={entry.unavailable ? 'danger' : undefined}
        value={entry.value}
        opens
        onPress={onPress}
      />
    );
  };
  const more = (shown: number, total: number, onMore: () => void) => (total > shown
    ? <GlassListRow command title={t('settings.ha.dev.more', { count: total - shown })} onPress={onMore} />
    : null);

  // ---- the sheet: a device, an entity of it, or an entity of the list -------------------------------------
  const sheetDevice = sheet?.kind === 'device' ? devices.find((device) => device.id === sheet.id) ?? null : null;
  const sheetEntityId = sheet?.kind === 'device' ? sheet.entityId : sheet?.kind === 'entity' ? sheet.id : null;
  const sheetEntity = sheetEntityId ? entities.find((entry) => entry.id === sheetEntityId) ?? null : null;

  const entityBody = (entry: EntityListEntry, fromDevice: boolean) => {
    const Icon = entityIcon(entry.domain);
    const lastChanged = Date.parse(String(entry.entity?.rawAttributes?.__last_changed ?? ''));
    const attributes = Object.entries(entry.entity?.rawAttributes ?? {}).filter(([key]) => !key.startsWith('__'));
    return (
      <>
        <GlassList caption={t('settings.entities.detail.info')} ariaLabel={t('settings.entities.detail.info')}>
          <GlassListRow title={t('settings.entities.detail.state')} icon={<Icon size={17} />} iconShape="square" value={entry.value} />
          {Number.isFinite(lastChanged) ? (
            <GlassListRow title={t('settings.entities.detail.lastChanged')} icon={<Clock size={17} />} iconShape="square" value={formatRelativeTime(lastChanged, locale)} />
          ) : null}
          <GlassListRow
            title={t('settings.entities.detail.room')}
            icon={<Home size={17} />}
            iconShape="square"
            value={entry.roomContextUnavailable ? t('settings.common.unavailable') : entry.areaLabel || t('settings.filters.noRoom')}
          />
          {entry.deviceId && !fromDevice ? (
            <GlassListRow
              title={t('settings.entities.detail.device')}
              icon={<Router size={17} />}
              iconShape="square"
              value={entry.deviceName || entry.deviceId}
              opens
              onPress={() => setSheet({ kind: 'device', id: entry.deviceId, entityId: null })}
            />
          ) : null}
          {entry.platform ? <GlassListRow title={t('settings.entities.detail.integration')} icon={<Puzzle size={17} />} iconShape="square" value={humanize(entry.platform)} /> : null}
          <GlassListRow title={t('settings.entities.detail.type')} icon={<Tag size={17} />} iconShape="square" value={entry.domainLabel} />
          <GlassListRow
            title={t('settings.entities.detail.entityId')}
            note={entry.id}
            icon={<Copy size={16} />}
            iconShape="square"
            action={{
              label: copied ? t('settings.entities.detail.copied') : t('settings.entities.detail.copy'),
              onPress: () => void navigator.clipboard?.writeText(entry.id).then(() => setCopied(true), () => setCopied(false)),
            }}
          />
        </GlassList>
        {developerMode ? (
          <GlassList caption={t('settings.entities.detail.attributes')} ariaLabel={t('settings.entities.detail.attributes')}>
            {attributes.length ? attributes.map(([key, value]) => (
              <GlassListRow key={key} title={key} note={formatAttribute(value)} />
            )) : <GlassListRow title={t('settings.entities.detail.noAttributes')} muted />}
          </GlassList>
        ) : null}
      </>
    );
  };

  const deviceBody = (device: DeviceHealthSnapshot) => {
    const diagnosticIds = new Set(device.entities.filter((entity) => entity.diagnostic || entity.domain === 'update').map((entity) => entity.id));
    const own = entities.filter((entry) => device.entities.some((entity) => entity.id === entry.id));
    const primary = own.filter((entry) => !diagnosticIds.has(entry.id));
    const diagnostic = own.filter((entry) => diagnosticIds.has(entry.id));
    const issues = device.issues.filter((issue) => issue.code !== 'update_available');
    const configurationUrl = device.configurationUrl && /^https?:\/\//i.test(device.configurationUrl) ? device.configurationUrl : null;
    const openEntity = (id: string) => setSheet({ kind: 'device', id: device.id, entityId: id });
    return (
      <>
        <GlassList caption={t('settings.devices.detail.status')} ariaLabel={t('settings.devices.detail.status')}>
          <GlassListRow
            title={device.status === 'unknown' && device.entityCount === 0 ? t('settings.devices.row.noEntities') : translatedStatusLabel(device.status, t)}
            note={deviceSubtitle(device)}
            icon={(() => { const Icon = deviceIcon(device); return <Icon size={17} />; })()}
            iconShape="square"
            tone={device.status === 'offline' ? 'danger' : device.status === 'warning' ? 'warning' : 'accent'}
          />
          {device.connectionState ? (
            <GlassListRow
              title={t('settings.devices.connection')}
              icon={device.connectionState === 'online' ? <Wifi size={17} /> : <WifiOff size={17} />}
              iconShape="square"
              value={device.connectionState === 'online' ? t('settings.devices.connected') : t('settings.devices.disconnected')}
            />
          ) : null}
          {device.batteryLevel !== undefined ? (
            <GlassListRow title={t('settings.devices.battery')} icon={<BatteryMedium size={17} />} iconShape="square" value={`${device.batteryLevel}%`} />
          ) : null}
          {device.signalStrength !== undefined ? (
            <GlassListRow title={t('settings.devices.signal')} icon={<Signal size={17} />} iconShape="square" value={`${device.signalStrength} ${device.signalUnit || 'dBm'}`} />
          ) : null}
          {device.lastDataUpdate !== undefined ? (
            <GlassListRow title={t('settings.devices.lastData')} icon={<Clock3 size={17} />} iconShape="square" value={formatRelativeTime(device.lastDataUpdate, locale)} />
          ) : null}
          <GlassListRow
            title={t('settings.entities.detail.room')}
            icon={<Home size={17} />}
            iconShape="square"
            value={device.roomContextUnavailable ? t('settings.common.unavailable') : device.areaName || t('settings.filters.noRoom')}
          />
          {device.updateAvailable ? (
            <GlassListRow
              title={t('settings.devices.issue.updateAvailable')}
              note={t('settings.devices.openUpdates')}
              icon={<DownloadCloud size={17} />}
              iconShape="square"
              tone="warning"
              opens
              onPress={() => onNavigate('/settings/system')}
            />
          ) : null}
        </GlassList>

        {issues.length ? (
          <GlassList caption={t('settings.devices.needsAttention')} ariaLabel={t('settings.devices.needsAttention')}>
            {issues.map((issue) => {
              const copy = translatedIssue(issue, device, t);
              return <GlassListRow key={issue.code} title={copy.label} note={copy.detail} icon={<CircleAlert size={17} />} iconShape="square" tone={device.status === 'offline' ? 'danger' : 'warning'} />;
            })}
          </GlassList>
        ) : null}

        <GlassList caption={t('settings.ha.dev.entities')} ariaLabel={t('settings.ha.dev.entities')}>
          {primary.length || diagnostic.length ? primary.map((entry) => entityRow(entry, () => openEntity(entry.id))) : (
            <GlassListRow title={t('settings.devices.noLinkedEntities')} muted />
          )}
          {showDiagnostic ? diagnostic.map((entry) => entityRow(entry, () => openEntity(entry.id))) : null}
          {diagnostic.length ? (
            <GlassListRow
              command
              title={showDiagnostic ? t('settings.ha.dev.hideDiagnostic') : t('settings.ha.dev.showDiagnostic', { count: diagnostic.length })}
              onPress={() => setShowDiagnostic((current) => !current)}
            />
          ) : null}
        </GlassList>

        <GlassList caption={t('settings.devices.detail.info')} ariaLabel={t('settings.devices.detail.info')}>
          {device.manufacturer ? <GlassListRow title={t('settings.devices.detail.manufacturer')} value={device.manufacturer} /> : null}
          {device.model ? <GlassListRow title={t('settings.devices.detail.model')} value={device.model} /> : null}
          {device.swVersion ? <GlassListRow title={t('settings.devices.detail.software')} value={device.swVersion} /> : null}
          {device.hwVersion ? <GlassListRow title={t('settings.devices.detail.hardware')} value={device.hwVersion} /> : null}
          <GlassListRow
            title={t('settings.devices.detail.dashboard')}
            value={device.dashboardWidgetCount === 1 ? t('settings.devices.detail.cardsOne') : t('settings.devices.detail.cardsMany', { count: device.dashboardWidgetCount })}
          />
          {configurationUrl ? (
            <GlassListRow
              command
              title={t('settings.devices.detail.openPage')}
              note={t('settings.devices.detail.openPageHint')}
              icon={<ExternalLink size={16} />}
              iconShape="square"
              onPress={() => window.open(configurationUrl, '_blank', 'noopener,noreferrer')}
            />
          ) : null}
        </GlassList>
      </>
    );
  };

  const sheetTitle = sheetEntity && (sheet?.kind === 'entity' || sheet?.kind === 'device' && sheet.entityId)
    ? sheetEntity.name
    : sheetDevice?.name ?? '';

  return (
    <div className="flex flex-col gap-[22px]" data-testid="settings-devices">
      <div className="flex flex-col gap-3">
        <GlassSegmented
          ariaLabel={t('settings.ha.dev.show')}
          options={[
            { value: 'devices', label: t('settings.ha.dev.devicesCount', { count: devices.length }) },
            { value: 'entities', label: t('settings.ha.dev.entitiesCount', { count: entities.length }) },
          ]}
          value={view}
          onChange={(next) => onNavigate(next === 'entities' ? '/settings/entities' : '/settings/devices')}
        />
        <GlassSearchField value={query} onChange={setQuery} label={t('settings.ha.dev.search')} placeholder={t('settings.ha.dev.search')} clearLabel={t('settings.ha.dev.searchClear')} />
      </div>

      {view === 'devices' ? (
        <>
          {toCheck.length ? (
            <GlassList caption={t('settings.ha.dev.check')} ariaLabel={t('settings.ha.dev.check')}>
              {toCheck.map((device) => deviceRow(device, true))}
            </GlassList>
          ) : null}
          <GlassList caption={t('settings.ha.dev.all')} ariaLabel={t('settings.ha.dev.all')}>
            {matchingDevices.length === 0 ? (
              <GlassListRow title={devices.length ? t('settings.ha.dev.noMatch') : t('settings.ha.dev.noDevices')} muted />
            ) : matchingDevices.slice(0, deviceCount).map((device) => deviceRow(device))}
            {more(deviceCount, matchingDevices.length, () => setDeviceCount((count) => count + DEVICE_PAGE))}
          </GlassList>
        </>
      ) : (
        <>
          <GlassList ariaLabel={t('settings.ha.dev.entities')} footer={t('settings.ha.dev.searchHint')}>
            {activeEntities.length === 0 ? (
              <GlassListRow title={entities.length ? t('settings.ha.dev.noMatch') : t('settings.ha.dev.noEntities')} muted />
            ) : activeEntities.slice(0, entityCount).map((entry) => entityRow(entry, () => setSheet({ kind: 'entity', id: entry.id })))}
            {more(entityCount, activeEntities.length, () => setEntityCount((count) => count + ENTITY_PAGE))}
          </GlassList>
          {disabledEntities.length ? (
            <GlassList caption={t('settings.ha.dev.disabled')} ariaLabel={t('settings.ha.dev.disabled')}>
              {disabledEntities.slice(0, ENTITY_PAGE).map((entry) => entityRow(entry, () => setSheet({ kind: 'entity', id: entry.id })))}
            </GlassList>
          ) : null}
        </>
      )}

      <GlassSheet isOpen={Boolean(sheetDevice || sheetEntity)} onClose={closeSheet} title={sheetTitle}
        detail={sheetEntity && sheetTitle === sheetEntity.name ? sheetEntity.domainLabel : sheetDevice ? deviceRowValue(sheetDevice, t) : undefined}>
        <div className="flex flex-col gap-[22px]">
          {sheet?.kind === 'device' && sheetDevice && sheet.entityId && sheetEntity ? (
            <>
              {entityBody(sheetEntity, true)}
              <GlassList ariaLabel={t('settings.ha.dev.back')}>
                <GlassListRow command title={t('settings.ha.dev.back')} icon={<Box size={16} />} iconShape="square" onPress={() => setSheet({ kind: 'device', id: sheetDevice.id, entityId: null })} />
              </GlassList>
            </>
          ) : sheetDevice ? deviceBody(sheetDevice) : sheetEntity ? entityBody(sheetEntity, false) : null}
        </div>
      </GlassSheet>
    </div>
  );
}

export default SettingsDevicesPage;

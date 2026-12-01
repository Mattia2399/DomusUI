import { useEffect, useState } from 'react';
import {
  AlarmClock,
  Bot,
  Box,
  CalendarDays,
  Camera,
  CloudSun,
  Fan,
  Gauge,
  Lightbulb,
  LockKeyhole,
  MapPin,
  Radio,
  Shield,
  Sparkles,
  Speaker,
  Thermometer,
  ToggleRight,
  UserRound,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import type { MockEntityState, MockEntityStateMap } from '../../types/ha';
import type { HaArea } from '../../hooks/useHaLiveConnection';
import type { useI18n } from '../../i18n/I18nProvider';
import type { TranslationKey } from '../../i18n/translations';
import type {
  HaDeviceRegistryEntry,
  HaEntityRegistryEntry,
} from '../../services/haRegistryPresentation';
import type { HaStateTranslations } from '../../services/haStateTranslations';
import { settingsHouseLookups, type SettingsHouseContext } from '../../services/settingsHouseContext';
import type { SettingsListTone } from './SettingsList';
import { formatEntityState } from './entityStateFormat';

/* The rows of the entities of Impostazioni › Dispositivi ed entità, from the states and the registries. */

const DOMAIN_LABEL_KEYS: Record<string, TranslationKey> = Object.fromEntries([
  'alarm_control_panel', 'automation', 'binary_sensor', 'button', 'calendar', 'camera',
  'climate', 'cover', 'device_tracker', 'fan', 'humidifier', 'light', 'lock',
  'media_player', 'person', 'scene', 'script', 'select', 'sensor', 'siren', 'sun',
  'switch', 'update', 'vacuum', 'weather', 'zone',
].map((domain) => [domain, `settings.domains.${domain}` as TranslationKey]));

/** Groups follow how a home is used: controls first, then people, sensors and the rest. */
const DOMAIN_ORDER = [
  'light', 'switch', 'fan', 'cover', 'climate', 'humidifier', 'lock', 'alarm_control_panel',
  'media_player', 'camera', 'vacuum', 'siren', 'person', 'device_tracker', 'binary_sensor',
  'sensor', 'weather', 'sun', 'calendar', 'automation', 'script', 'scene', 'button', 'select',
  'update', 'zone',
];

const DOMAIN_ICONS: Record<string, LucideIcon> = {
  alarm_control_panel: Shield,
  automation: Workflow,
  binary_sensor: Radio,
  calendar: CalendarDays,
  camera: Camera,
  climate: Thermometer,
  cover: Box,
  device_tracker: MapPin,
  fan: Fan,
  light: Lightbulb,
  lock: LockKeyhole,
  media_player: Speaker,
  person: UserRound,
  scene: Sparkles,
  sensor: Gauge,
  siren: AlarmClock,
  switch: ToggleRight,
  vacuum: Bot,
  weather: CloudSun,
};


export type EntityListEntry = {
  id: string;
  domain: string;
  domainLabel: string;
  name: string;
  value: string;
  tone: SettingsListTone;
  unavailable: boolean;
  disabled: boolean;
  areaId: string;
  areaLabel: string;
  roomContextUnavailable: boolean;
  deviceId: string;
  deviceName: string;
  platform: string;
  entity: MockEntityState | undefined;
};

function normalizeText(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function resolveDomain(entityId: string) {
  return entityId.split('.', 1)[0] || 'other';
}

export function humanize(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function domainRank(domain: string) {
  const index = DOMAIN_ORDER.indexOf(domain);
  return index === -1 ? DOMAIN_ORDER.length : index;
}

function formatDomain(domain: string, t: ReturnType<typeof useI18n>['t']) {
  const translationKey = DOMAIN_LABEL_KEYS[domain];
  return (translationKey ? t(translationKey) : '') || humanize(domain);
}

function formatEntityName(
  entityId: string,
  entity: MockEntityState | undefined,
  registryEntry?: HaEntityRegistryEntry,
) {
  return (
    normalizeText(entity?.rawAttributes?.friendly_name) ||
    normalizeText(registryEntry?.name) ||
    normalizeText(registryEntry?.originalName) ||
    humanize(entityId.replace(/^[^.]+\./, ''))
  );
}

export function entityIcon(domain: string): LucideIcon {
  return DOMAIN_ICONS[domain] ?? Box;
}

/** Home Assistant's state words for the current language, empty until they arrive. */
export function useHaStateTranslations(
  loadStateTranslations: ((language: string) => Promise<HaStateTranslations>) | undefined,
  locale: string,
) {
  const [translations, setTranslations] = useState<HaStateTranslations>({});
  useEffect(() => {
    if (!loadStateTranslations) return undefined;
    let live = true;
    void loadStateTranslations(locale).then((loaded) => {
      if (live) setTranslations(loaded);
    });
    return () => {
      live = false;
    };
  }, [loadStateTranslations, locale]);
  return translations;
}

/** The rows of the entity list, also used for the entities of one device. */
export function buildEntityEntries({
  haStates,
  entityRegistry,
  deviceRegistry,
  houseContext,
  translations,
  locale,
  t,
  entityIds,
}: {
  haStates: MockEntityStateMap;
  entityRegistry: HaEntityRegistryEntry[];
  deviceRegistry: HaDeviceRegistryEntry[];
  areas: HaArea[];
  houseContext?: SettingsHouseContext | null;
  translations: HaStateTranslations;
  locale: ReturnType<typeof useI18n>['locale'];
  t: ReturnType<typeof useI18n>['t'];
  /** Only these entities; every known entity when absent. */
  entityIds?: string[];
}): EntityListEntry[] {
  const registryByEntityId = new Map(entityRegistry.map((entry) => [entry.entityId, entry]));
  const deviceById = new Map(deviceRegistry.map((entry) => [entry.id, entry]));
  const house = settingsHouseLookups(houseContext ?? null);
  const labels = {
    disabled: t('settings.entities.disabled'),
    unavailable: t('settings.common.unavailable'),
    unknown: t('settings.common.unknown'),
  };
  const ids = entityIds ?? Array.from(
    new Set([...Object.keys(haStates), ...entityRegistry.map((entry) => entry.entityId)]),
  );
  return ids
    .map((id) => {
      const entity = haStates[id];
      const registryEntry = registryByEntityId.get(id);
      const device = registryEntry?.deviceId ? deviceById.get(registryEntry.deviceId) : undefined;
      const entityDomain = resolveDomain(id);
      const areaId = house.entityRoomId(id, registryEntry?.registryId) ?? '';
      const formatted = formatEntityState({ entityId: id, entity, registry: registryEntry, translations, locale, labels });
      return {
        id,
        domain: entityDomain,
        domainLabel: formatDomain(entityDomain, t),
        name: formatEntityName(id, entity, registryEntry),
        value: formatted.text,
        tone: formatted.tone,
        unavailable: formatted.unavailable,
        disabled: Boolean(registryEntry?.disabledBy),
        areaId,
        areaLabel: house.roomName(areaId) ?? '',
        roomContextUnavailable: !houseContext,
        deviceId: registryEntry?.deviceId ?? '',
        deviceName: normalizeText(device?.nameByUser) || normalizeText(device?.name),
        platform: registryEntry?.platform ?? '',
        entity,
      };
    })
    .sort(
      (left, right) =>
        domainRank(left.domain) - domainRank(right.domain) ||
        left.domainLabel.localeCompare(right.domainLabel, locale) ||
        left.name.localeCompare(right.name, locale, { sensitivity: 'base' }),
    );
}

export function formatAttribute(value: unknown) {
  if (typeof value === 'string') return value;
  try {
    const text = JSON.stringify(value);
    return text.length > 240 ? `${text.slice(0, 240)}…` : text;
  } catch {
    return String(value);
  }
}

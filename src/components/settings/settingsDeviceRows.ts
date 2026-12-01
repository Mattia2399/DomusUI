import {
  Blinds,
  Bot,
  Camera,
  Fan,
  Gauge,
  Lightbulb,
  LockKeyhole,
  Plug,
  Radio,
  Router,
  Smartphone,
  Speaker,
  Thermometer,
  type LucideIcon,
} from 'lucide-react';
import type { useI18n } from '../../i18n/I18nProvider';
import type { DeviceHealthIssue, DeviceHealthSnapshot, DeviceHealthStatus } from './deviceHealthModel';

/* What a device row of Impostazioni › Dispositivi ed entità shows: its icon, its words and its value. */

type Translate = ReturnType<typeof useI18n>['t'];

/** The kind of device, from its integration first and then from what it does. */
const DOMAIN_ICON_ORDER: Array<[string, LucideIcon]> = [
  ['camera', Camera],
  ['lock', LockKeyhole],
  ['climate', Thermometer],
  ['media_player', Speaker],
  ['vacuum', Bot],
  ['light', Lightbulb],
  ['cover', Blinds],
  ['fan', Fan],
  ['switch', Plug],
  ['binary_sensor', Radio],
  ['sensor', Gauge],
];

export function deviceIcon(device: DeviceHealthSnapshot): LucideIcon {
  if (device.platforms?.includes('mobile_app')) return Smartphone;
  const match = DOMAIN_ICON_ORDER.find(([domain]) => device.entities.some((entity) => entity.domain === domain));
  return match ? match[1] : Router;
}

export function translatedStatusLabel(status: DeviceHealthStatus, t: Translate) {
  if (status === 'operational') return t('settings.devices.status.operational');
  if (status === 'warning') return t('settings.devices.status.warning');
  if (status === 'offline') return t('settings.devices.row.unreachable');
  return t('settings.devices.row.noData');
}

export function translatedIssue(issue: DeviceHealthIssue, device: DeviceHealthSnapshot, t: Translate) {
  switch (issue.code) {
    case 'connection_unavailable':
      return {
        label: t('settings.devices.issue.connectionUnavailable'),
        detail: t('settings.devices.issue.connectionUnavailableDetail'),
      };
    case 'connectivity_off':
      return {
        label: t('settings.devices.issue.connectivityOff'),
        detail: t('settings.devices.issue.connectivityOffDetail'),
      };
    case 'entities_unavailable':
      return {
        label: t('settings.devices.issue.entitiesUnavailable'),
        detail: t('settings.devices.issue.entitiesUnavailableDetail'),
      };
    case 'entity_unavailable':
      return {
        label: t('settings.devices.issue.entityUnavailable'),
        detail: t('settings.devices.issue.entityUnavailableDetail', { count: device.unavailableEntityCount }),
      };
    case 'battery_low':
      return {
        label: t('settings.devices.issue.batteryLow', { level: device.batteryLevel ?? 0 }),
        detail: t('settings.devices.issue.batteryLowDetail'),
      };
    case 'update_available': {
      const count = device.updateEntityIds.length;
      return {
        label: t('settings.devices.issue.updateAvailable'),
        detail: count === 1
          ? t('settings.devices.issue.updateAvailableOneDetail')
          : t('settings.devices.issue.updateAvailableManyDetail', { count }),
      };
    }
  }
}

/** The one thing a row says on the right: only when something needs a look. */
export function deviceRowValue(device: DeviceHealthSnapshot, t: Translate) {
  if (device.status === 'offline') return t('settings.devices.row.unreachable');
  if (device.status === 'unknown') {
    return device.entityCount === 0 ? t('settings.devices.row.noEntities') : t('settings.devices.row.noData');
  }
  if (device.status !== 'warning') return undefined;
  const codes = new Set(device.issues.map((issue) => issue.code));
  if (codes.has('battery_low')) return t('settings.devices.row.battery', { level: device.batteryLevel ?? 0 });
  if (codes.has('entity_unavailable')) {
    return t('settings.devices.row.unavailableEntities', { count: device.unavailableEntityCount });
  }
  if (codes.has('update_available')) return t('settings.devices.row.update');
  return t('settings.devices.row.checkConnection');
}

export function deviceSubtitle(device: DeviceHealthSnapshot) {
  return [device.manufacturer, device.model].filter(Boolean).join(' · ') || undefined;
}

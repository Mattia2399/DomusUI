import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { HassEntities } from 'home-assistant-js-websocket';
import { mapHassEntitiesToMock, normalizeHassUrl } from '../services/haLive';
import type { MockEntityStateMap } from '../types/ha';
import type { HaArea, HaConnectionStatus } from './useHaLiveConnection';
import {
  HA_SHARED_HOUSE_CONFIGURATION_KEY,
  parseSharedHouseConfiguration,
} from '../services/dashboardConfigurationRepository';
import {
  HA_DASHBOARD_REVISION_HISTORY_KEY,
  parseDashboardRevisionHistory,
} from '../services/dashboardRevisionHistory';
import {
  HA_DASHBOARD_RESET_MARKER_KEY,
  parseDashboardResetMarker,
} from '../services/dashboardReset';
import {
  HA_APP_CONFIGURATIONS_KEY,
  parseSharedAppConfigurationsDocument,
} from '../services/haAppConfigurationsRepository';
import {
  isPersonPictureUrl,
  isValidImageUpload,
  parseImageUploadResponse,
} from '../services/personPicture';
import { FUNCTION_RESET_API_TYPES } from '../services/functionResetClient';
import { CAMERA_NATIVE_TYPES, isCameraNativeMessage } from '../components/camera/cameraNativeProtocol';

type HaPanelPayloadBase = {
  type: string;
};

type HaPanelContextPayload = HaPanelPayloadBase & {
  type: 'ha-panel-context';
  hassUrl?: unknown;
  user?: unknown;
  locale?: unknown;
  bridgeProtocolVersion?: unknown;
  capabilities?: unknown;
};

type HaPanelSnapshotPayload = HaPanelPayloadBase & {
  type: 'ha-panel-snapshot';
  hassUrl?: unknown;
  user?: unknown;
  locale?: unknown;
  bridgeProtocolVersion?: unknown;
  capabilities?: unknown;
  states?: unknown;
  areas?: unknown;
};

type HaPanelStateChangedPayload = HaPanelPayloadBase & {
  type: 'ha-panel-state-changed';
  entityId?: unknown;
  state?: unknown;
};

type HaPanelCallServiceResultPayload = HaPanelPayloadBase & {
  type: 'ha-panel-call-service-result';
  requestId?: unknown;
  ok?: unknown;
  error?: unknown;
};

type HaPanelCallApiResultPayload = HaPanelPayloadBase & {
  type: 'ha-panel-call-api-result';
  requestId?: unknown;
  ok?: unknown;
  error?: unknown;
  result?: unknown;
};

type HaPanelSubscribeApiResultPayload = HaPanelPayloadBase & {
  type: 'ha-panel-subscribe-api-result';
  requestId?: unknown;
  ok?: unknown;
  error?: unknown;
};

type HaPanelSubscribeApiEventPayload = HaPanelPayloadBase & {
  type: 'ha-panel-subscribe-api-event';
  requestId?: unknown;
  event?: unknown;
};

type PendingRequestRecord = {
  resolve: (payload: unknown) => void;
  reject: (error: Error) => void;
  timeoutId: ReturnType<typeof globalThis.setTimeout>;
};

const REQUEST_TIMEOUT_MS = 15000;
const BRIDGE_HEARTBEAT_INTERVAL_MS = 10_000;
const BRIDGE_RECONNECTING_AFTER_MS = 20_000;
const BRIDGE_OFFLINE_AFTER_MS = 40_000;
const HA_NAME_PATTERN = /^[a-z0-9_]+$/;
const HA_ENTITY_ID_PATTERN = /^[a-z0-9_]+\.[a-z0-9_]+$/;
const REQUEST_ID_PATTERN = /^ha-panel-(?:call-(?:service|api)|subscribe-api|upload-image)-\d{10,}-[a-z0-9]+$/;
const MAX_BRIDGE_STATES = 20_000;
// The only subscriptions: what changes while a page is open. Mirrors the panel bridge.
const PANEL_SUBSCRIBE_TYPES = new Set(['domusos/irrigation/subscribe', 'domusos/device_timers/subscribe', 'calendar/event/subscribe', 'camera/webrtc/offer']);
const PANEL_BRIDGE_CAPABILITIES = new Set([
  'camera_native_v1',
  'shared_configuration',
  'app_configurations',
  'revision_history',
  'dashboard_reset_marker',
  'irrigation_core',
  'energy_core',
  'calendar_v1',
  'waste_collection_v1',
  'security_notifications_v1',
  'profile_core_v1',
  'profile_devices_v1',
  'profile_notifications_v1',
  'profile_recipients_v1',
  'device_power_v1',
  'device_timers_v1',
  'device_timer_schedule_v1',
  'statistics_v1',
  'access_v1',
  'access_admin_v1',
  'state_translations_v1',
  'host_navigation',
  'person_links',
  'person_create',
  'person_picture',
]);

export function parsePanelBridgeCapabilities(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (entry): entry is string => typeof entry === 'string' && PANEL_BRIDGE_CAPABILITIES.has(entry),
  );
}

export function parsePanelLocale(value: unknown): string | null {
  if (typeof value === 'string' && value.trim().length > 0) {
    return value.trim();
  }
  if (
    value &&
    typeof value === 'object' &&
    typeof (value as { language?: unknown }).language === 'string' &&
    (value as { language: string }).language.trim().length > 0
  ) {
    return (value as { language: string }).language.trim();
  }
  return null;
}

export const HA_PANEL_ALLOWED_API_TYPES = new Set([
  ...CAMERA_NATIVE_TYPES,
  'auth/current_user',
  'auth/list',
  'config/auth/list',
  'get_services',
  'frontend/get_translations',
  'weather/get_forecasts',
  'call_service',
  'media_player/browse_media',
  'history/history_during_period',
  'recorder/statistics_during_period',
  'logbook/get_events',
  'config/entity_registry/list',
  'config/entity_registry/list_for_display',
  'config/entity_registry/update',
  'config/device_registry/list',
  'config/device_registry/list_for_display',
  'config/device_registry/update',
  'config/label_registry/list',
  'config/label_registry/list_for_display',
  'config/area_registry/list',
  'config/area_registry/create',
  'config/area_registry/update',
  'config/area_registry/delete',
  'config/floor_registry/list',
  'config/floor_registry/create',
  'config/floor_registry/update',
  'config/floor_registry/reorder',
  'config/floor_registry/delete',
  'get_panels',
  'frontend/get_user_data',
  'frontend/set_user_data',
  'frontend/get_system_data',
  'frontend/set_system_data',
  'domusos/irrigation/get_config',
  'domusos/climate/get_config',
  'domusos/climate/get_state',
  'domusos/climate/get_house_rooms',
  'domusos/climate/save_config',
  'domusos/climate/set_house_intent',
  'domusos/climate/set_zone_intent',
  'domusos/climate/set_zone_override',
  'domusos/climate/clear_zone_override',
  'domusos/climate/execute_plan',
  'domusos/house/get_topology',
  'domusos/house/get_snapshot',
  'domusos/dashboard/get_house_context',
  'domusos/system/get_house_context',
  ...FUNCTION_RESET_API_TYPES,
  'get_config',
  'domusos/irrigation/save_config',
  'domusos/irrigation/get_state',
  'domusos/irrigation/subscribe',
  'domusos/irrigation/start_zone',
  'domusos/irrigation/start_program',
  'domusos/irrigation/skip_next',
  'domusos/irrigation/cancel_skip',
  'domusos/irrigation/stop_zone',
  'domusos/irrigation/pause',
  'domusos/irrigation/resume',
  'domusos/irrigation/stop_all',
  'domusos/irrigation/prepare_legacy_removal',
  'domusos/irrigation/preview_legacy_migration',
  'domusos/irrigation/confirm_legacy_migration',
  'domusos/waste_collection/get_config',
  'domusos/waste_collection/save_config',
  'domusos/waste_collection/preview',
  'domusos/waste_collection/test_notification',
  'domusos/security_notifications/get_config',
  'domusos/security_notifications/save_config',
  'domusos/security_notifications/test_notification',
  'domusos/profile/get_self',
  'domusos/profile/save_self',
  'domusos/profile/discover_devices',
  'domusos/profile/add_device',
  'domusos/profile/remove_device',
  'domusos/profile/update_device',
  'domusos/profile/test_self',
  'domusos/profile/list_recipients',
  'domusos/device_power/get_state',
  'domusos/device_power/save_policy',
  'domusos/device_power/bind_policy',
  'domusos/device_power/delete_policy',
  'domusos/device_timers/get_state',
  'domusos/device_timers/subscribe',
  'domusos/device_timers/set_timer',
  'domusos/device_timers/schedule_timer',
  'domusos/device_timers/cancel_timer',
  'domusos/energy/get_state',
  'domusos/energy/get_history',
  'domusos/energy/get_appliances',
  'domusos/energy/discover',
  'domusos/energy/get_profile',
  'domusos/energy/save_profile',
  // Access Control: the account's own profile, and People and access for an administrator.
  // The shadow diagnostics stay out of the bridge.
  'domusos/access/get_self',
  'domusos/access/list_accounts',
  'domusos/access/set_assignment',
  'domusos/access/remove_assignment',
  'domusos/access/reset_policy',
  'calendar/event/subscribe',
  'calendar/event/create',
  'calendar/event/update',
  'calendar/event/delete',
  'person/list',
  'person/update',
  'person/create',
]);

const PERSON_UPDATE_KEYS = ['type', 'person_id', 'name', 'user_id', 'device_trackers', 'picture'];
const PERSON_CREATE_KEYS = ['type', 'name', 'user_id', 'device_trackers', 'picture'];

const hasExactKeys = (message: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(message).every((key) => keys.includes(key)) && keys.every((key) => key in message);

/**
 * person/create may only set a name and, optionally, a login and a picture
 * uploaded by Domus: no device trackers. Mirrors the panel bridge check.
 */
export function isValidPersonCreateMessage(message: Record<string, unknown>) {
  return (
    hasExactKeys(message, PERSON_CREATE_KEYS) &&
    typeof message.name === 'string' &&
    Boolean(message.name.trim()) &&
    message.name.length <= 255 &&
    (message.user_id === null || (typeof message.user_id === 'string' && /^[a-f0-9]{32}$/.test(message.user_id))) &&
    Array.isArray(message.device_trackers) &&
    message.device_trackers.length === 0 &&
    (message.picture === null || isPersonPictureUrl(message.picture))
  );
}

/**
 * person/update may only (un)link a login. Every field of the person record is
 * required and shape-checked, so a malformed request cannot wipe a person.
 * Mirrors the check in the Home Assistant panel bridge.
 */
export function isValidPersonUpdateMessage(message: Record<string, unknown>) {
  if (!hasExactKeys(message, PERSON_UPDATE_KEYS)) return false;
  if (typeof message.person_id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(message.person_id)) return false;
  if (typeof message.name !== 'string' || !message.name.trim() || message.name.length > 255) return false;
  if (message.user_id !== null && (typeof message.user_id !== 'string' || !/^[a-f0-9]{32}$/.test(message.user_id))) {
    return false;
  }
  if (
    !Array.isArray(message.device_trackers) ||
    message.device_trackers.length > 100 ||
    !message.device_trackers.every(
      (entity) => typeof entity === 'string' && /^device_tracker\.[a-z0-9_]+$/.test(entity),
    )
  ) {
    return false;
  }
  return message.picture === null || (typeof message.picture === 'string' && message.picture.length <= 2048);
}

/**
 * The panel sends its context again each time Home Assistant hands it a new `hass`, which happens on
 * every state or registry change. A live connection stays connected: going back to "connecting" for
 * a moment would show the loading screens and rebuild the pages, losing what the user chose in a sheet.
 */
export function resolvePanelContextStatus(current: HaConnectionStatus): HaConnectionStatus {
  return current === 'connected' ? current : 'connecting';
}

export function resolvePanelBridgeHeartbeatStatus(elapsedMs: number): 'connected' | 'reconnecting' | 'offline' {
  if (elapsedMs >= BRIDGE_OFFLINE_AFTER_MS) {
    return 'offline';
  }
  if (elapsedMs >= BRIDGE_RECONNECTING_AFTER_MS) {
    return 'reconnecting';
  }
  return 'connected';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function isValidPanelRequestId(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 160 && REQUEST_ID_PATTERN.test(value);
}

export function validatePanelServiceRequest(
  domain: unknown,
  service: unknown,
  serviceData: unknown,
) {
  return (
    typeof domain === 'string' && HA_NAME_PATTERN.test(domain) &&
    typeof service === 'string' && HA_NAME_PATTERN.test(service) &&
    isRecord(serviceData)
  );
}

/**
 * Exact save shapes: a v1 profile (`modules`) or a whole Energy Profile v2
 * (`plant`, up to 16 devices per module with their meters), never both.
 */
const ENERGY_SAVES = { profile: ['modules', 20_000], profile_v2: ['plant', 131_072] } as const;

/** History reads take only their own parameters; Home Assistant checks the period. */
const ENERGY_HISTORY_KEYS = ['type', 'range', 'start', 'end', 'bucket', 'include_devices', 'compare'];

/** Energy commands carry no parameters, except a history read and an exact-shape profile save. */
export function isValidEnergyMessage(message: Record<string, unknown>) {
  if (message.type === 'domusos/energy/get_history') {
    return Object.keys(message).every((key) => ENERGY_HISTORY_KEYS.includes(key))
      && ['range', 'start', 'end', 'bucket'].every((key) => !(key in message) || (typeof message[key] === 'string' && (message[key] as string).length <= 40))
      && (!('include_devices' in message) || typeof message.include_devices === 'boolean')
      && (!('compare' in message) || message.compare === 'previous');
  }
  if (message.type === 'domusos/energy/get_appliances') {
    return hasExactKeys(message, ['type', 'days']) && (message.days === 7 || message.days === 30);
  }
  if (message.type !== 'domusos/energy/save_profile') {
    return Object.keys(message).every((key) => key === 'type');
  }
  const field = 'profile_v2' in message ? 'profile_v2' : 'profile';
  const [content, limit] = ENERGY_SAVES[field];
  const document = message[field];
  if (!hasExactKeys(message, ['type', field, 'expected_revision']) || !isRecord(document) || !isRecord(document[content])) {
    return false;
  }
  const revision = message.expected_revision;
  if (revision !== null && (typeof revision !== 'number' || !Number.isInteger(revision) || revision < 0)) {
    return false;
  }
  try {
    return JSON.stringify(document).length <= limit;
  } catch {
    return false;
  }
}

const PROFILE_SELF_KEYS = ['notifications', 'preferences', 'personal_devices'];

/**
 * Profile commands act on the signed-in user only: no user, person or owner id
 * is ever accepted. A save carries the revision it read and the self-editable
 * fields only; Home Assistant and the Profile Core check them again.
 */
export function isValidProfileMessage(message: Record<string, unknown>) {
  // Device commands: the server creates ids and dates; the client names a device, never a record.
  const keys = Object.keys(message);
  const isRevision = (value: unknown) => typeof value === 'number' && Number.isInteger(value) && value >= 0;
  const isLabel = (value: unknown) => value === null || (typeof value === 'string' && value.length <= 256);
  const isHaDevice = (value: unknown) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value);
  const isPersonalDevice = (value: unknown) => typeof value === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(value);
  // list_recipients is administrative: Home Assistant refuses it to anyone else.
  if (message.type === 'domusos/profile/get_self'
    || message.type === 'domusos/profile/discover_devices'
    || message.type === 'domusos/profile/list_recipients') return hasExactKeys(message, ['type']);
  // The test text is chosen by the server; the client may only name one of its own devices.
  if (message.type === 'domusos/profile/test_self') {
    return keys.every((key) => key === 'type' || key === 'personal_device_id')
      && (!('personal_device_id' in message) || isPersonalDevice(message.personal_device_id));
  }
  if (message.type === 'domusos/profile/add_device') {
    return keys.every((key) => ['type', 'expected_revision', 'ha_device_id', 'label'].includes(key))
      && isRevision(message.expected_revision) && isHaDevice(message.ha_device_id)
      && (!('label' in message) || isLabel(message.label));
  }
  if (message.type === 'domusos/profile/remove_device') {
    return hasExactKeys(message, ['type', 'expected_revision', 'device_id'])
      && isRevision(message.expected_revision) && isPersonalDevice(message.device_id);
  }
  if (message.type === 'domusos/profile/update_device') {
    const notifications = message.notifications;
    return keys.every((key) => ['type', 'expected_revision', 'device_id', 'label', 'notifications'].includes(key))
      && ('label' in message || 'notifications' in message)
      && isRevision(message.expected_revision) && isPersonalDevice(message.device_id)
      && (!('label' in message) || isLabel(message.label))
      && (!('notifications' in message) || (isRecord(notifications)
        && hasExactKeys(notifications, ['enabled']) && typeof notifications.enabled === 'boolean'));
  }
  if (message.type !== 'domusos/profile/save_self') return false;
  const { profile, expected_revision: revision } = message;
  if (!hasExactKeys(message, ['type', 'expected_revision', 'profile'])
    || typeof revision !== 'number' || !Number.isInteger(revision) || revision < 0
    || !isRecord(profile) || !Object.keys(profile).length || !Object.keys(profile).every((key) => PROFILE_SELF_KEYS.includes(key))
    || ('notifications' in profile && (!isRecord(profile.notifications)
      || !hasExactKeys(profile.notifications, ['enabled']) || typeof profile.notifications.enabled !== 'boolean'))
    || ('preferences' in profile && !isRecord(profile.preferences))
    || ('personal_devices' in profile && !Array.isArray(profile.personal_devices))) {
    return false;
  }
  try {
    return JSON.stringify(profile).length <= 20_000;
  } catch {
    return false;
  }
}

const ACCESS_ROLES_ASSIGNABLE = ['admin', 'resident', 'member', 'restricted', 'wall_panel'];
const ACCESS_GRANTABLE = ['access.control', 'security.control'];

/** Access Control: only the account to change travels; who acts is the connection's, never the message's. */
export function isValidAccessMessage(message: Record<string, unknown>) {
  const exactly = (keys: string[]) =>
    Object.keys(message).length === keys.length && keys.every((key) => Object.prototype.hasOwnProperty.call(message, key));
  if (
    message.type === 'domusos/access/get_self' ||
    message.type === 'domusos/access/list_accounts' ||
    message.type === 'domusos/access/reset_policy'
  ) {
    return exactly(['type']);
  }
  if (message.type !== 'domusos/access/set_assignment' && message.type !== 'domusos/access/remove_assignment') {
    return false;
  }
  const setting = message.type === 'domusos/access/set_assignment';
  if (!exactly(setting ? ['type', 'user_id', 'role', 'grants', 'expected_revision'] : ['type', 'user_id', 'expected_revision'])) {
    return false;
  }
  if (typeof message.user_id !== 'string' || !/^[a-f0-9]{32}$/.test(message.user_id)) return false;
  if (!Number.isInteger(message.expected_revision) || Number(message.expected_revision) < 0) return false;
  if (!setting) return true;
  return (
    typeof message.role === 'string' &&
    ACCESS_ROLES_ASSIGNABLE.includes(message.role) &&
    Array.isArray(message.grants) &&
    message.grants.length <= ACCESS_GRANTABLE.length &&
    message.grants.every((grant) => typeof grant === 'string' && ACCESS_GRANTABLE.includes(grant))
  );
}

const DEVICE_TIMER_ENTITY = /^(?:switch|fan|humidifier|light)\.[a-z0-9_]+$/;

/** Device timers: Home Assistant checks the person may control the device. */
export function isValidDeviceTimerMessage(message: Record<string, unknown>) {
  const isDevice = (value: unknown) => typeof value === 'string' && DEVICE_TIMER_ENTITY.test(value);
  if (message.type === 'domusos/device_timers/get_state' || message.type === 'domusos/device_timers/subscribe') {
    return hasExactKeys(message, ['type']);
  }
  if (message.type === 'domusos/device_timers/cancel_timer') {
    return hasExactKeys(message, ['type', 'entity_id']) && isDevice(message.entity_id);
  }
  if (message.type === 'domusos/device_timers/schedule_timer') {
    return hasExactKeys(message, ['type', 'entity_id', 'starts_at', 'minutes'])
      && isDevice(message.entity_id)
      && Number.isInteger(message.minutes) && Number(message.minutes) >= 1 && Number(message.minutes) <= 1440
      && typeof message.starts_at === 'string' && message.starts_at.length <= 64
      && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(message.starts_at)
      && Number.isFinite(Date.parse(message.starts_at));
  }
  return message.type === 'domusos/device_timers/set_timer'
    && hasExactKeys(message, ['type', 'entity_id', 'minutes']) && isDevice(message.entity_id)
    && Number.isInteger(message.minutes) && Number(message.minutes) >= 1 && Number(message.minutes) <= 1440;
}

const STATISTICS_KEYS = ['type', 'start_time', 'end_time', 'statistic_ids', 'period', 'types', 'units'];
const STATISTICS_PERIODS = ['5minute', 'hour', 'day', 'week', 'month'];
// The mean, lowest and highest value are what the chart of a sensor draws over 7 and 30 days.
const STATISTICS_TYPES = ['change', 'mean', 'min', 'max'];
const STATISTICS_UNITS: Record<string, readonly string[]> = { energy: ['Wh', 'kWh', 'MWh'], power: ['W', 'kW'] };

/** Long-term statistics, read only: a few sensors, the periods and units of a meter. */
export function isValidStatisticsMessage(message: Record<string, unknown>) {
  const { statistic_ids: ids, types, units } = message;
  return hasExactKeys(message, STATISTICS_KEYS)
    && [message.start_time, message.end_time].every((value) =>
      typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value)))
    && Array.isArray(ids) && ids.length >= 1 && ids.length <= 10
    && ids.every((id) => typeof id === 'string' && /^sensor\.[a-z0-9_]+$/.test(id))
    && typeof message.period === 'string' && STATISTICS_PERIODS.includes(message.period)
    && Array.isArray(types) && types.length >= 1 && types.length <= STATISTICS_TYPES.length
    && types.every((type) => typeof type === 'string' && STATISTICS_TYPES.includes(type))
    && new Set(types).size === types.length
    && isRecord(units) && Object.entries(units).every(([kind, unit]) =>
      Object.prototype.hasOwnProperty.call(STATISTICS_UNITS, kind) && typeof unit === 'string' && STATISTICS_UNITS[kind].includes(unit));
}

const SECURITY_NOTIFICATION_CONFIG_KEYS = ['enabled', 'alarmTriggered', 'alarmStateChanges', 'doorLeftOpen', 'recipients'];

export function isValidSecurityNotificationMessage(message: Record<string, unknown>) {
  if (message.type === 'domusos/security_notifications/get_config' ||
      message.type === 'domusos/security_notifications/test_notification') {
    return hasExactKeys(message, ['type']);
  }
  if (message.type !== 'domusos/security_notifications/save_config' ||
      !hasExactKeys(message, ['type', 'config', 'expected_revision']) ||
      !Number.isSafeInteger(message.expected_revision) || Number(message.expected_revision) < 0 ||
      !isRecord(message.config) || !hasExactKeys(message.config, SECURITY_NOTIFICATION_CONFIG_KEYS)) {
    return false;
  }
  return SECURITY_NOTIFICATION_CONFIG_KEYS.slice(0, 4).every((key) => typeof (message.config as Record<string, unknown>)[key] === 'boolean') &&
    Array.isArray(message.config.recipients) && message.config.recipients.length <= 32 &&
    message.config.recipients.every((id: unknown) => typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id));
}

export function validatePanelApiMessage(message: unknown): message is Record<string, unknown> {
  if (!isRecord(message) || typeof message.type !== 'string' || !HA_PANEL_ALLOWED_API_TYPES.has(message.type)) {
    return false;
  }
  if (message.type.startsWith('camera/')) return isCameraNativeMessage(message);
  // Start a function again from zero, or bring its copy back: the message carries nothing but its type.
  if (FUNCTION_RESET_API_TYPES.includes(message.type)) {
    return hasExactKeys(message, ['type']);
  }
  if (message.type.startsWith('domusos/energy/')) {
    return isValidEnergyMessage(message);
  }
  if (message.type.startsWith('domusos/profile/')) {
    return isValidProfileMessage(message);
  }
  if (message.type.startsWith('domusos/security_notifications/')) {
    return isValidSecurityNotificationMessage(message);
  }
  if (message.type.startsWith('domusos/access/')) {
    return isValidAccessMessage(message);
  }
  if (message.type.startsWith('domusos/device_timers/')) {
    return isValidDeviceTimerMessage(message);
  }
  if (message.type === 'domusos/climate/get_config' || message.type === 'domusos/climate/get_state' ||
      message.type === 'domusos/climate/get_house_rooms' || message.type === 'domusos/system/get_house_context') {
    return hasExactKeys(message, ['type']);
  }
  if (message.type === 'domusos/house/get_topology' || message.type === 'domusos/house/get_snapshot') {
    return hasExactKeys(message, ['type']);
  }
  if (message.type === 'domusos/dashboard/get_house_context') {
    return hasExactKeys(message, ['type']);
  }
  // Home Assistant's own config: the app reads only its version and the loaded components (haCoreConfig.ts).
  if (message.type === 'get_config') {
    return hasExactKeys(message, ['type']);
  }
  // The bridge enforces closed payload shapes; the Climate backend validates modes, bounds and account rights.
  if (message.type === 'domusos/climate/set_house_intent') {
    return hasExactKeys(message, ['type', 'operating_mode', 'control_mode', 'expected_revision']);
  }
  if (message.type === 'domusos/climate/set_zone_intent') {
    return hasExactKeys(message, ['type', 'zone_id', 'mode', 'target_temperature', 'expected_revision']);
  }
  if (message.type === 'domusos/climate/set_zone_override') {
    const required = ['type', 'zone_id', 'target_temperature', 'expiry_mode', 'expected_revision'];
    const allowed = [...required, 'duration_minutes', 'until_time'];
    return required.every((key) => key in message) &&
      Object.keys(message).every((key) => allowed.includes(key));
  }
  if (message.type === 'domusos/climate/clear_zone_override') {
    return hasExactKeys(message, ['type', 'zone_id', 'expected_revision']);
  }
  if (message.type === 'domusos/climate/execute_plan') {
    return hasExactKeys(message, ['type', 'zone_id', 'expected_plan_token', 'expected_config_revision', 'expected_state_revision']);
  }
  if (message.type === 'domusos/climate/save_config') {
    if (!hasExactKeys(message, ['type', 'config', 'expected_revision']) ||
        !isRecord(message.config) ||
        !Number.isInteger(message.expected_revision) || Number(message.expected_revision) < 0) {
      return false;
    }
    try {
      return JSON.stringify(message.config).length <= 200_000;
    } catch {
      return false;
    }
  }
  if (message.type === 'recorder/statistics_during_period') {
    return isValidStatisticsMessage(message);
  }
  if (message.type === 'call_service') {
    return validatePanelServiceRequest(message.domain, message.service, message.service_data ?? {});
  }
  if (message.type === 'person/list') {
    return Object.keys(message).every((key) => key === 'type');
  }
  if (message.type === 'person/update') {
    return isValidPersonUpdateMessage(message);
  }
  if (message.type === 'person/create') {
    return isValidPersonCreateMessage(message);
  }
  if (message.type === 'domusos/irrigation/preview_legacy_migration') {
    try {
      return isRecord(message.config) && Number.isInteger(message.expected_revision) && Number(message.expected_revision) >= 0 &&
        Object.keys(message).every((key) => ['type', 'config', 'expected_revision'].includes(key)) &&
        JSON.stringify(message.config).length <= 100_000;
    } catch { return false; }
  }
  if (message.type === 'domusos/irrigation/confirm_legacy_migration') {
    return typeof message.token === 'string' && /^[a-f0-9]{32}$/.test(message.token) && message.confirmed === true &&
      Object.keys(message).every((key) => ['type', 'token', 'confirmed'].includes(key));
  }
  if (message.type.startsWith('domusos/waste_collection/')) {
    if (message.type === 'domusos/waste_collection/get_config' ||
        message.type === 'domusos/waste_collection/test_notification') {
      return Object.keys(message).every((key) => key === 'type');
    }
    if (message.type === 'domusos/waste_collection/preview') {
      return Object.keys(message).every((key) => key === 'type' || key === 'days') &&
        Number.isInteger(message.days) && Number(message.days) >= 1 && Number(message.days) <= 31;
    }
    if (message.type === 'domusos/waste_collection/save_config') {
      if (!isRecord(message.config) ||
          !(message.expected_revision === null || Number.isInteger(message.expected_revision)) ||
          !Object.keys(message).every((key) => ['type', 'config', 'expected_revision'].includes(key))) {
        return false;
      }
      try {
        return JSON.stringify(message.config).length <= 100_000;
      } catch {
        return false;
      }
    }
  }
  if (message.type.startsWith('calendar/event/')) {
    if (typeof message.entity_id !== 'string' || !/^calendar\.[a-z0-9_]+$/.test(message.entity_id)) {
      return false;
    }
    if (message.type === 'calendar/event/subscribe') {
      return typeof message.start === 'string' && Number.isFinite(Date.parse(message.start)) &&
        typeof message.end === 'string' && Number.isFinite(Date.parse(message.end));
    }
    if (message.type === 'calendar/event/delete') {
      return typeof message.uid === 'string' && message.uid.length > 0 && message.uid.length <= 512;
    }
    if (message.type === 'calendar/event/update' &&
        (typeof message.uid !== 'string' || message.uid.length === 0 || message.uid.length > 512)) {
      return false;
    }
    if (!isRecord(message.event) ||
        typeof message.event.start !== 'string' ||
        typeof message.event.end !== 'string' ||
        typeof message.event.summary !== 'string' ||
        message.event.summary.trim().length === 0 ||
        message.event.summary.length > 512) {
      return false;
    }
    try {
      return JSON.stringify(message.event).length <= 20_000;
    } catch {
      return false;
    }
  }
  if (message.type === 'get_panels') {
    return Object.keys(message).every((key) => key === 'type');
  }
  if (message.type === 'frontend/get_user_data') {
    return message.key === 'core' && Object.keys(message).every((key) => key === 'type' || key === 'key');
  }
  if (message.type === 'frontend/set_user_data') {
    if (message.key !== 'core' || !isRecord(message.value) || Object.keys(message.value).length > 128) {
      return false;
    }
    if (message.value.default_panel !== undefined &&
        (typeof message.value.default_panel !== 'string' ||
          !/^[a-z0-9][a-z0-9_-]{0,127}$/i.test(message.value.default_panel.trim()))) {
      return false;
    }
    try {
      return JSON.stringify(message.value).length <= 100_000;
    } catch {
      return false;
    }
  }
  if (message.type === 'frontend/get_system_data') {
    return message.key === HA_SHARED_HOUSE_CONFIGURATION_KEY ||
      message.key === HA_DASHBOARD_REVISION_HISTORY_KEY ||
      message.key === HA_DASHBOARD_RESET_MARKER_KEY ||
      message.key === HA_APP_CONFIGURATIONS_KEY;
  }
  if (message.type === 'frontend/set_system_data') {
    if (message.value === null) {
      return message.key === HA_SHARED_HOUSE_CONFIGURATION_KEY ||
        message.key === HA_DASHBOARD_REVISION_HISTORY_KEY ||
        message.key === HA_DASHBOARD_RESET_MARKER_KEY ||
        message.key === HA_APP_CONFIGURATIONS_KEY;
    }
    if (message.key === HA_SHARED_HOUSE_CONFIGURATION_KEY) {
      return parseSharedHouseConfiguration(message.value) !== null;
    }
    if (message.key === HA_DASHBOARD_REVISION_HISTORY_KEY) {
      return isRecord(message.value) &&
        Array.isArray(message.value.entries) &&
        message.value.entries.length <= 4 &&
        parseDashboardRevisionHistory(message.value) !== null;
    }
    if (message.key === HA_DASHBOARD_RESET_MARKER_KEY) {
      return parseDashboardResetMarker(message.value) !== null;
    }
    if (message.key === HA_APP_CONFIGURATIONS_KEY) {
      return parseSharedAppConfigurationsDocument(message.value) !== null;
    }
    return false;
  }
  return true;
}

function toObjectMap(value: unknown): Record<string, unknown> | null {
  if (!isRecord(value)) {
    return null;
  }
  const entries = Object.entries(value);
  if (entries.length > MAX_BRIDGE_STATES) {
    return null;
  }
  const safeEntries = entries.filter(
    ([entityId, state]) => HA_ENTITY_ID_PATTERN.test(entityId) && isRecord(state),
  );
  return Object.fromEntries(safeEntries);
}

function parseAreaRegistryPayload(payload: unknown): HaArea[] {
  if (!Array.isArray(payload)) {
    return [];
  }
  return payload
    .filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === 'object')
    .map((entry) => {
      const areaId = typeof entry.area_id === 'string' ? entry.area_id.trim() : '';
      const name = typeof entry.name === 'string' ? entry.name.trim() : '';
      const aliases = Array.isArray(entry.aliases)
        ? entry.aliases.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        : undefined;
      const floorId = typeof entry.floor_id === 'string' && entry.floor_id.trim().length > 0 ? entry.floor_id : null;
      const humidityEntityId =
        typeof entry.humidity_entity_id === 'string' && entry.humidity_entity_id.trim().length > 0
          ? entry.humidity_entity_id
          : null;
      const icon = typeof entry.icon === 'string' && entry.icon.trim().length > 0 ? entry.icon : null;
      const picture = typeof entry.picture === 'string' && entry.picture.trim().length > 0 ? entry.picture : undefined;
      const temperatureEntityId =
        typeof entry.temperature_entity_id === 'string' && entry.temperature_entity_id.trim().length > 0
          ? entry.temperature_entity_id
          : null;
      if (!areaId || !name) {
        return null;
      }
      const area: HaArea = { area_id: areaId, name };
      if (aliases && aliases.length > 0) {
        area.aliases = aliases;
      }
      area.floor_id = floorId;
      area.humidity_entity_id = humidityEntityId;
      area.icon = icon;
      if (picture) {
        area.picture = picture;
      }
      area.temperature_entity_id = temperatureEntityId;
      return area;
    })
    .filter((entry): entry is HaArea => entry !== null);
}

function createRequestId(prefix: string) {
  const random = Math.random().toString(36).slice(2);
  return `${prefix}-${Date.now()}-${random}`;
}

export function useHaPanelBridgeConnection() {
  const [status, setStatus] = useState<HaConnectionStatus>('disconnected');
  const [error, setError] = useState<string | null>(null);
  const [haStates, setHaStates] = useState<MockEntityStateMap>({});
  const [haAreas, setHaAreas] = useState<HaArea[]>([]);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [isManagedByParent, setIsManagedByParent] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [bridgeProtocolVersion, setBridgeProtocolVersion] = useState<number | null>(null);
  const [bridgeCapabilities, setBridgeCapabilities] = useState<string[]>([]);
  const [locale, setLocale] = useState<string | null>(null);
  const hassUrlRef = useRef<string>(typeof window !== 'undefined' ? window.location.origin : '');
  const rawStatesRef = useRef<Record<string, unknown>>({});
  const pendingRequestsRef = useRef<Map<string, PendingRequestRecord>>(new Map());
  const subscriptionCallbacksRef = useRef<Map<string, (event: unknown) => void>>(new Map());
  const lastBridgeMessageAtRef = useRef(Date.now());

  const isInIframe = useMemo(() => {
    if (typeof window === 'undefined') {
      return false;
    }
    return window.parent !== window;
  }, []);

  const postToParent = useCallback((payload: Record<string, unknown>) => {
    if (typeof window === 'undefined') {
      return false;
    }
    if (window.parent === window) {
      return false;
    }
    window.parent.postMessage(payload, window.location.origin);
    return true;
  }, []);

  const rejectPendingRequest = useCallback((requestId: string, reason: Error) => {
    const pending = pendingRequestsRef.current.get(requestId);
    if (!pending) {
      return;
    }
    pendingRequestsRef.current.delete(requestId);
    globalThis.clearTimeout(pending.timeoutId);
    pending.reject(reason);
  }, []);

  const resolvePendingRequest = useCallback((requestId: string, payload: unknown) => {
    const pending = pendingRequestsRef.current.get(requestId);
    if (!pending) {
      return;
    }
    pendingRequestsRef.current.delete(requestId);
    globalThis.clearTimeout(pending.timeoutId);
    pending.resolve(payload);
  }, []);

  const sendRequest = useCallback(
    <TResponse = unknown,>(
      type: 'ha-panel-call-service' | 'ha-panel-call-api',
      payload: Record<string, unknown>,
    ) => {
      if (!isInIframe || !isManagedByParent || isPaused || status !== 'connected') {
        return Promise.reject(new Error('Bridge Home Assistant non disponibile.'));
      }
      const validPayload = type === 'ha-panel-call-service'
        ? validatePanelServiceRequest(payload.domain, payload.service, payload.serviceData)
        : validatePanelApiMessage(payload.message);
      if (!validPayload) {
        return Promise.reject(new Error('Richiesta bridge Home Assistant non ammessa.'));
      }

      const requestId = createRequestId(type);
      return new Promise<TResponse>((resolve, reject) => {
        const timeoutId = globalThis.setTimeout(() => {
          rejectPendingRequest(requestId, new Error('Timeout richiesta verso Home Assistant.'));
        }, REQUEST_TIMEOUT_MS);
        pendingRequestsRef.current.set(requestId, {
          resolve: (value) => resolve(value as TResponse),
          reject,
          timeoutId,
        });

        const posted = postToParent({
          type,
          requestId,
          ...payload,
        });
        if (!posted) {
          rejectPendingRequest(requestId, new Error('Invio richiesta al pannello Home Assistant fallito.'));
        }
      });
    },
    [isInIframe, isManagedByParent, isPaused, postToParent, rejectPendingRequest, status],
  );

  const applySnapshot = useCallback((payload: HaPanelSnapshotPayload) => {
    const urlCandidate = typeof payload.hassUrl === 'string' ? normalizeHassUrl(payload.hassUrl) : '';
    if (urlCandidate) {
      hassUrlRef.current = urlCandidate;
    }

    const stateMap = toObjectMap(payload.states);
    if (stateMap) {
      rawStatesRef.current = stateMap;
      setHaStates((current) =>
        mapHassEntitiesToMock(stateMap as unknown as HassEntities, hassUrlRef.current, current),
      );
    }

    if (payload.areas !== undefined) {
      setHaAreas(parseAreaRegistryPayload(payload.areas));
    }
    setLastUpdatedAt(Date.now());
  }, []);

  const applyStateChanged = useCallback((payload: HaPanelStateChangedPayload) => {
    const entityId = typeof payload.entityId === 'string' ? payload.entityId.trim() : '';
    if (!HA_ENTITY_ID_PATTERN.test(entityId)) {
      return;
    }

    if (payload.state === null || payload.state === undefined) {
      delete rawStatesRef.current[entityId];
      setHaStates((current) => {
        if (!Object.prototype.hasOwnProperty.call(current, entityId)) {
          return current;
        }
        const next = { ...current };
        delete next[entityId];
        return next;
      });
      setLastUpdatedAt(Date.now());
      return;
    }

    if (!isRecord(payload.state)) {
      return;
    }

    rawStatesRef.current[entityId] = payload.state;
    setHaStates((current) => {
      const mapped = mapHassEntitiesToMock(
        { [entityId]: payload.state } as unknown as HassEntities,
        hassUrlRef.current,
        current,
      );
      return {
        ...current,
        ...mapped,
      };
    });
    setLastUpdatedAt(Date.now());
  }, []);

  useEffect(() => {
    if (!isInIframe || typeof window === 'undefined') {
      return;
    }

    if (!isManagedByParent) {
      setStatus('connecting');
      postToParent({ type: 'ha-panel-ready' });
      postToParent({ type: 'ha-panel-request-sync' });
    }

    const handleMessage = (event: MessageEvent<unknown>) => {
      if (event.source !== window.parent) {
        return;
      }
      if (event.origin !== window.location.origin) {
        return;
      }
      if (!isRecord(event.data)) {
        return;
      }

      const payload = event.data as HaPanelPayloadBase;
      lastBridgeMessageAtRef.current = Date.now();

      if (payload.type === 'ha-panel-context') {
        const contextPayload = payload as HaPanelContextPayload;
        const urlCandidate =
          typeof contextPayload.hassUrl === 'string'
            ? normalizeHassUrl(contextPayload.hassUrl)
            : '';
        if (urlCandidate) {
          hassUrlRef.current = urlCandidate;
        }
        setBridgeProtocolVersion(
          Number.isSafeInteger(contextPayload.bridgeProtocolVersion) && Number(contextPayload.bridgeProtocolVersion) > 0
            ? Number(contextPayload.bridgeProtocolVersion)
            : null,
        );
        setBridgeCapabilities(parsePanelBridgeCapabilities(contextPayload.capabilities));
        setLocale(parsePanelLocale(contextPayload.locale));
        setIsManagedByParent(true);
        if (!isPaused) {
          setStatus(resolvePanelContextStatus);
        }
        setError(null);
        return;
      }

      if (payload.type === 'ha-panel-snapshot') {
        if (isPaused) {
          return;
        }
        setIsManagedByParent(true);
        const snapshotPayload = payload as HaPanelSnapshotPayload;
        setBridgeProtocolVersion(
          Number.isSafeInteger(snapshotPayload.bridgeProtocolVersion) && Number(snapshotPayload.bridgeProtocolVersion) > 0
            ? Number(snapshotPayload.bridgeProtocolVersion)
            : null,
        );
        setBridgeCapabilities(parsePanelBridgeCapabilities(snapshotPayload.capabilities));
        setLocale(parsePanelLocale(snapshotPayload.locale));
        applySnapshot(snapshotPayload);
        setStatus('connected');
        setError(null);
        return;
      }

      if (payload.type === 'ha-panel-state-changed') {
        if (isPaused) {
          return;
        }
        setIsManagedByParent(true);
        applyStateChanged(payload as HaPanelStateChangedPayload);
        setStatus('connected');
        setError(null);
        return;
      }

      if (payload.type === 'ha-panel-call-service-result') {
        const resultPayload = payload as HaPanelCallServiceResultPayload;
        const requestId = resultPayload.requestId;
        if (!isValidPanelRequestId(requestId) || !pendingRequestsRef.current.has(requestId)) {
          return;
        }
        const ok = resultPayload.ok === true;
        if (ok) {
          resolvePendingRequest(requestId, true);
        } else {
          const message =
            typeof resultPayload.error === 'string' && resultPayload.error.trim().length > 0
              ? resultPayload.error
              : 'Richiesta Home Assistant fallita.';
          rejectPendingRequest(requestId, new Error(message));
        }
        return;
      }

      if (payload.type === 'ha-panel-call-api-result' || payload.type === 'ha-panel-upload-image-result') {
        const resultPayload = payload as HaPanelCallApiResultPayload;
        const requestId = resultPayload.requestId;
        if (!isValidPanelRequestId(requestId) || !pendingRequestsRef.current.has(requestId)) {
          return;
        }
        const ok = resultPayload.ok === true;
        if (ok) {
          resolvePendingRequest(requestId, resultPayload.result);
        } else {
          const message =
            typeof resultPayload.error === 'string' && resultPayload.error.trim().length > 0
              ? resultPayload.error
              : 'Richiesta Home Assistant fallita.';
          rejectPendingRequest(requestId, new Error(message));
        }
        return;
      }

      if (payload.type === 'ha-panel-subscribe-api-result') {
        const resultPayload = payload as HaPanelSubscribeApiResultPayload;
        const requestId = resultPayload.requestId;
        if (!isValidPanelRequestId(requestId) || !pendingRequestsRef.current.has(requestId)) {
          return;
        }
        if (resultPayload.ok === true) {
          resolvePendingRequest(requestId, true);
        } else {
          subscriptionCallbacksRef.current.delete(requestId);
          rejectPendingRequest(
            requestId,
            new Error(
              typeof resultPayload.error === 'string' && resultPayload.error.trim()
                ? resultPayload.error
                : 'Sottoscrizione Home Assistant fallita.',
            ),
          );
        }
        return;
      }

      if (payload.type === 'ha-panel-subscribe-api-event') {
        const eventPayload = payload as HaPanelSubscribeApiEventPayload;
        const requestId = eventPayload.requestId;
        if (!isValidPanelRequestId(requestId)) return;
        subscriptionCallbacksRef.current.get(requestId)?.(eventPayload.event);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
    };
  }, [
    applySnapshot,
    applyStateChanged,
    isInIframe,
    isManagedByParent,
    isPaused,
    postToParent,
    rejectPendingRequest,
    resolvePendingRequest,
  ]);

  useEffect(() => {
    if (!isInIframe || !isManagedByParent || isPaused || typeof window === 'undefined') {
      return;
    }
    const checkBridge = () => {
      const elapsed = Date.now() - lastBridgeMessageAtRef.current;
      const heartbeatStatus = resolvePanelBridgeHeartbeatStatus(elapsed);
      if (heartbeatStatus === 'offline') {
        setStatus('offline');
        setError('Il bridge Home Assistant non risponde. I controlli sono temporaneamente bloccati.');
      } else if (heartbeatStatus === 'reconnecting') {
        setStatus('reconnecting');
        setError('Riconnessione al pannello Home Assistant in corso.');
      }
      postToParent({ type: 'ha-panel-request-sync' });
    };
    const intervalId = window.setInterval(checkBridge, BRIDGE_HEARTBEAT_INTERVAL_MS);
    return () => window.clearInterval(intervalId);
  }, [isInIframe, isManagedByParent, isPaused, postToParent]);

  useEffect(() => {
    return () => {
      pendingRequestsRef.current.forEach((pending, requestId) => {
        pendingRequestsRef.current.delete(requestId);
        globalThis.clearTimeout(pending.timeoutId);
        pending.reject(new Error('Bridge Home Assistant chiuso.'));
      });
      subscriptionCallbacksRef.current.forEach((_callback, requestId) => {
        postToParent({ type: 'ha-panel-unsubscribe-api', requestId });
      });
      subscriptionCallbacksRef.current.clear();
    };
  }, [postToParent]);

  const connect = useCallback(async () => {
    if (!isInIframe || !isManagedByParent) {
      setStatus('error');
      setError('Bridge Home Assistant non disponibile in questa pagina.');
      return;
    }
    setIsPaused(false);
    setStatus('connecting');
    setError(null);
    lastBridgeMessageAtRef.current = Date.now();
    postToParent({ type: 'ha-panel-request-sync' });
  }, [isInIframe, isManagedByParent, postToParent]);

  const disconnect = useCallback(() => {
    setIsPaused(true);
    setStatus('disconnected_by_user');
    setError(null);
    setHaStates({});
    setHaAreas([]);
    setLastUpdatedAt(null);
    setBridgeProtocolVersion(null);
    setBridgeCapabilities([]);
    setLocale(null);
  }, []);

  const returnToHomeAssistant = useCallback(() => {
    if (
      !isInIframe ||
      !isManagedByParent ||
      !bridgeCapabilities.includes('host_navigation')
    ) {
      return false;
    }
    return postToParent({ type: 'ha-panel-navigate-home' });
  }, [bridgeCapabilities, isInIframe, isManagedByParent, postToParent]);

  const callService = useCallback(
    async (domain: string, service: string, serviceData: Record<string, unknown>) => {
      if (!validatePanelServiceRequest(domain, service, serviceData)) {
        setError('Richiesta servizio Home Assistant non valida.');
        return false;
      }
      try {
        await sendRequest<boolean>('ha-panel-call-service', {
          domain,
          service,
          serviceData,
        });
        setError(null);
        return true;
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : 'Richiesta Home Assistant fallita.');
        return false;
      }
    },
    [sendRequest],
  );

  const callApi = useCallback(
    async <TResponse = unknown,>(
      message: Record<string, unknown>,
      options?: { reportError?: boolean; throwOnError?: boolean },
    ) => {
      if (!validatePanelApiMessage(message)) {
        const validationError = new Error('Tipo richiesta Home Assistant non ammesso dal bridge.');
        if (options?.reportError !== false) {
          setError(validationError.message);
        }
        if (options?.throwOnError) {
          throw validationError;
        }
        return null;
      }
      try {
        const response = await sendRequest<TResponse>('ha-panel-call-api', { message });
        if (options?.reportError !== false) {
          setError(null);
        }
        return response;
      } catch (requestError) {
        if (options?.reportError !== false) {
          setError(requestError instanceof Error ? requestError.message : 'Richiesta Home Assistant fallita.');
        }
        if (options?.throwOnError) {
          throw requestError;
        }
        return null;
      }
    },
    [sendRequest],
  );

  /** Uploads an image to Home Assistant through the panel and returns its id. */
  const uploadImage = useCallback(
    async (image: Blob) => {
      if (!bridgeCapabilities.includes('person_picture')) {
        throw new Error('Caricamento immagini non supportato dal pannello Home Assistant.');
      }
      if (!isValidImageUpload(image)) {
        throw new Error('Immagine non ammessa dal bridge.');
      }
      if (!isInIframe || !isManagedByParent || isPaused || status !== 'connected') {
        throw new Error('Bridge Home Assistant non disponibile.');
      }
      const requestId = createRequestId('ha-panel-upload-image');
      const result = await new Promise<unknown>((resolve, reject) => {
        const timeoutId = globalThis.setTimeout(() => {
          rejectPendingRequest(requestId, new Error('Timeout caricamento immagine verso Home Assistant.'));
        }, REQUEST_TIMEOUT_MS);
        pendingRequestsRef.current.set(requestId, { resolve, reject, timeoutId });
        if (!postToParent({ type: 'ha-panel-upload-image', requestId, file: image })) {
          rejectPendingRequest(requestId, new Error('Invio immagine al pannello Home Assistant fallito.'));
        }
      });
      return parseImageUploadResponse(result);
    },
    [bridgeCapabilities, isInIframe, isManagedByParent, isPaused, postToParent, rejectPendingRequest, status],
  );

  const subscribeApi = useCallback(
    async <TEvent = unknown>(
      message: Record<string, unknown>,
      callback: (event: TEvent) => void,
    ) => {
      if (!validatePanelApiMessage(message) ||
          !PANEL_SUBSCRIBE_TYPES.has(String(message.type))) {
        throw new Error('Sottoscrizione Home Assistant non ammessa dal bridge.');
      }
      if (!isInIframe || !isManagedByParent || isPaused || status !== 'connected') {
        throw new Error('Bridge Home Assistant non disponibile.');
      }
      const requestId = createRequestId('ha-panel-subscribe-api');
      subscriptionCallbacksRef.current.set(requestId, callback as (event: unknown) => void);
      await new Promise<void>((resolve, reject) => {
        const timeoutId = globalThis.setTimeout(() => {
          subscriptionCallbacksRef.current.delete(requestId);
          postToParent({ type: 'ha-panel-unsubscribe-api', requestId });
          rejectPendingRequest(requestId, new Error('Timeout sottoscrizione Home Assistant.'));
        }, REQUEST_TIMEOUT_MS);
        pendingRequestsRef.current.set(requestId, {
          resolve: () => resolve(),
          reject,
          timeoutId,
        });
        if (!postToParent({ type: 'ha-panel-subscribe-api', requestId, message })) {
          subscriptionCallbacksRef.current.delete(requestId);
          rejectPendingRequest(requestId, new Error('Invio sottoscrizione al pannello fallito.'));
        }
      });
      return () => {
        subscriptionCallbacksRef.current.delete(requestId);
        postToParent({ type: 'ha-panel-unsubscribe-api', requestId });
      };
    },
    [isInIframe, isManagedByParent, isPaused, postToParent, rejectPendingRequest, status],
  );

  return {
    isManagedByParent,
    bridgeProtocolVersion,
    bridgeCapabilities,
    locale,
    supportsSharedConfiguration: bridgeCapabilities.includes('shared_configuration'),
    supportsAppConfigurations: bridgeCapabilities.includes('app_configurations'),
    supportsHostNavigation: bridgeCapabilities.includes('host_navigation'),
    supportsPersonLinks: bridgeCapabilities.includes('person_links'),
    supportsPersonCreate: bridgeCapabilities.includes('person_create'),
    supportsPersonPicture: bridgeCapabilities.includes('person_picture'),
    supportsProfileCore: bridgeCapabilities.includes('profile_core_v1'),
    supportsProfileDevices: bridgeCapabilities.includes('profile_devices_v1'),
    supportsProfileRecipients: bridgeCapabilities.includes('profile_recipients_v1'),
    supportsDevicePower: bridgeCapabilities.includes('device_power_v1'),
    supportsDeviceTimers: bridgeCapabilities.includes('device_timers_v1'),
    supportsStatistics: bridgeCapabilities.includes('statistics_v1'),
    supportsStateTranslations: bridgeCapabilities.includes('state_translations_v1'),
    hassUrl: hassUrlRef.current,
    status,
    error,
    haStates,
    haAreas,
    lastUpdatedAt,
    connect,
    disconnect,
    returnToHomeAssistant,
    callService,
    callApi,
    subscribeApi,
    uploadImage,
  };
}

export default useHaPanelBridgeConnection;

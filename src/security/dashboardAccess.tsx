import React, { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { HaConnectionStatus } from '../hooks/useHaLiveConnection';
import { LEGACY_CAPABILITY_MAP, LOADING_ACCESS, type AccessSnapshot } from './accessControl';
import { FUNCTION_RESET_API_TYPES } from '../services/functionResetClient';

/*
 * The capabilities the screens used before Domus Access Control. Each one now
 * stands for a capability of the profile the backend resolved
 * (`LEGACY_CAPABILITY_MAP`): the names stay, the decision is Access Control's.
 * New code asks `useCan` (AccessControlProvider) directly.
 */

export type DashboardRuntimeMode = 'real' | 'demo';

export type DashboardIdentityStatus = 'resolving' | 'authenticated' | 'unavailable';

export type DashboardCapability =
  | 'edit_dashboard'
  | 'manage_rooms'
  | 'manage_security_config'
  | 'download_backup'
  | 'restore_backup'
  | 'reset_dashboard'
  | 'developer_mode'
  | 'restart_home_assistant'
  | 'manage_energy';

export type DashboardAccessUser = {
  id: string;
  isOwner?: boolean;
  isAdmin?: boolean;
};

export type AccessDecision = {
  allowed: boolean;
  reason?: 'demo_restricted' | 'identity_resolving' | 'identity_unavailable' | 'not_permitted';
};

export type DashboardSecurityValue = {
  runtimeMode: DashboardRuntimeMode;
  identityStatus: DashboardIdentityStatus;
  user: DashboardAccessUser | null;
  decisions: Record<DashboardCapability, AccessDecision>;
  can: (capability: DashboardCapability) => boolean;
  /** The Access Control profile these decisions come from. */
  access: AccessSnapshot;
};

const ALL_CAPABILITIES: DashboardCapability[] = [
  'edit_dashboard',
  'manage_rooms',
  'manage_security_config',
  'download_backup',
  'restore_backup',
  'reset_dashboard',
  'developer_mode',
  'restart_home_assistant',
  'manage_energy',
];

const DEMO_CAPABILITIES = new Set<DashboardCapability>([
  'edit_dashboard',
  'download_backup',
  'restore_backup',
  'reset_dashboard',
  'developer_mode',
]);

const ADMINISTRATIVE_API_TYPES = new Set([
  'config/area_registry/create',
  'config/area_registry/update',
  'config/area_registry/delete',
  'config/floor_registry/create',
  'config/floor_registry/update',
  'config/floor_registry/reorder',
  'config/floor_registry/delete',
  'config/device_registry/update',
  'config/entity_registry/update',
  'frontend/set_system_data',
  'person/update',
  'person/create',
  'domusos/waste_collection/save_config',
  'domusos/waste_collection/test_notification',
  'domusos/security_notifications/get_config',
  'domusos/security_notifications/save_config',
  'domusos/security_notifications/test_notification',
  // Reading the Energy state is open; discovery and profiles are administrative.
  'domusos/energy/discover',
  'domusos/energy/get_profile',
  'domusos/energy/save_profile',
  // Who can receive notifications is an administrator's choice.
  'domusos/profile/list_recipients',
  // Device power drives a physical switch: administrators only, as in Home Assistant.
  'domusos/device_power/get_state',
  'domusos/device_power/save_policy',
  'domusos/device_power/bind_policy',
  'domusos/device_power/delete_policy',
  // Starting a function again from zero, or restoring its copy, is for administrators.
  ...FUNCTION_RESET_API_TYPES,
]);

export function isDashboardAdministrativeApiMessage(message: Record<string, unknown>) {
  return typeof message.type === 'string' && ADMINISTRATIVE_API_TYPES.has(message.type);
}

export function isDashboardRestartService(domain: string, service: string) {
  return domain.trim().toLowerCase() === 'homeassistant' && service.trim().toLowerCase() === 'restart';
}

export function resolveDashboardIdentityStatus(params: {
  runtimeMode: DashboardRuntimeMode;
  haStatus: HaConnectionStatus;
  user: DashboardAccessUser | null;
}): DashboardIdentityStatus {
  if (params.runtimeMode === 'demo') {
    return 'unavailable';
  }
  if (params.haStatus === 'connected' && params.user) {
    return 'authenticated';
  }
  if (params.haStatus === 'connecting' || (params.haStatus === 'connected' && !params.user)) {
    return 'resolving';
  }
  return 'unavailable';
}

export function resolveDashboardAccessDecision(params: {
  capability: DashboardCapability;
  runtimeMode: DashboardRuntimeMode;
  identityStatus: DashboardIdentityStatus;
  user: DashboardAccessUser | null;
  access: AccessSnapshot;
}): AccessDecision {
  if (params.runtimeMode === 'demo') {
    return DEMO_CAPABILITIES.has(params.capability)
      ? { allowed: true }
      : { allowed: false, reason: 'demo_restricted' };
  }
  if (params.identityStatus === 'resolving' || (params.user && params.access.status === 'loading')) {
    return { allowed: false, reason: 'identity_resolving' };
  }
  if (params.identityStatus !== 'authenticated' || !params.user || !params.access.profile) {
    return { allowed: false, reason: 'identity_unavailable' };
  }
  // The profile must be the one of the account the interface shows.
  if (params.access.profile.userId !== params.user.id) {
    return { allowed: false, reason: 'identity_unavailable' };
  }
  return params.access.can(LEGACY_CAPABILITY_MAP[params.capability])
    ? { allowed: true }
    : { allowed: false, reason: 'not_permitted' };
}

export function createDashboardSecurityValue(params: {
  runtimeMode: DashboardRuntimeMode;
  haStatus: HaConnectionStatus;
  user: DashboardAccessUser | null;
  /** The Domus access profile of `user` (useAccessProfile); nothing is allowed without it. */
  access: AccessSnapshot;
}): DashboardSecurityValue {
  const identityStatus = resolveDashboardIdentityStatus(params);
  const decisions = Object.fromEntries(
    ALL_CAPABILITIES.map((capability) => [
      capability,
      resolveDashboardAccessDecision({
        capability,
        runtimeMode: params.runtimeMode,
        identityStatus,
        user: params.user,
        access: params.access,
      }),
    ]),
  ) as Record<DashboardCapability, AccessDecision>;

  return {
    runtimeMode: params.runtimeMode,
    identityStatus,
    user: params.user,
    decisions,
    can: (capability) => decisions[capability].allowed,
    access: params.access,
  };
}

const fallbackSecurityValue = createDashboardSecurityValue({
  runtimeMode: 'real',
  haStatus: 'disconnected',
  user: null,
  access: LOADING_ACCESS,
});

const DashboardSecurityContext = createContext<DashboardSecurityValue>(fallbackSecurityValue);

export function DashboardSecurityProvider({
  value,
  children,
}: {
  value: DashboardSecurityValue;
  children: ReactNode;
}) {
  const stableValue = useMemo(() => value, [value]);
  return <DashboardSecurityContext.Provider value={stableValue}>{children}</DashboardSecurityContext.Provider>;
}

export function useDashboardSecurity() {
  return useContext(DashboardSecurityContext);
}

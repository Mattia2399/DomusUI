import type { Widget } from '../types/dashboardModels';

/**
 * What the Dashboard card of a lock asks before it opens: its saved code (kept in memory only,
 * services/widgetSecrets) and the passkey of the device. Rooms and the Security page read the
 * same profiles, so a lock asks the same everywhere (utils/lockSecurityPolicy).
 */
export type LockSecurityProfile = {
  widgetId: string;
  entityId: string;
  savedCode: string;
  requireDeviceConfirmation: boolean;
};

export function buildLockSecurityProfiles(
  widgets: readonly Widget[],
  secretsOf: (widgetId: string) => { lockCode?: string },
): LockSecurityProfile[] {
  return widgets
    .filter((widget) => widget.kind === 'lock' && widget.entityId.trim().length > 0)
    .map((widget) => ({
      widgetId: widget.id,
      entityId: widget.entityId,
      savedCode: `${secretsOf(widget.id).lockCode ?? ''}`.trim(),
      requireDeviceConfirmation: widget.lockRequireAuthToUnlock === true,
    }));
}

/** The profile of a lock: the strictest of its cards, when it has more than one. */
export function lockSecurityProfileFor(profiles: readonly LockSecurityProfile[] | undefined, entityId: string): LockSecurityProfile | null {
  const own = (profiles ?? []).filter((profile) => profile.entityId === entityId);
  if (own.length === 0) return null;
  return {
    widgetId: own[0].widgetId,
    entityId,
    savedCode: own.find((profile) => profile.savedCode)?.savedCode ?? '',
    requireDeviceConfirmation: own.some((profile) => profile.requireDeviceConfirmation),
  };
}

import {
  normalizeLower,
  toTrimmedString,
  toFiniteNumber,
} from './mainBoardValueUtils';
import {
  type HaAuthUser,
} from '../../../services/haIdentityPresentation';
import {
  type MockEntityStateMap,
} from '../../../types/ha';

export const HIDDEN_MEMBER_ACCOUNT_ALIASES = ['guest', 'ospite', 'ospiti'] as const;

export const SHOW_GUEST_MEMBERS_IN_FAMILY = true;

export function normalizeMemberAccountToken(value: string | undefined) {
  return normalizeLower(value).replace(/[^a-z0-9]+/g, '');
}

export function isGuestServiceAccountMemberCandidate({
  userId,
  displayName,
  username,
  email,
  entityId,
}: {
  userId?: string;
  displayName?: string;
  username?: string;
  email?: string;
  entityId?: string;
}) {
  if (SHOW_GUEST_MEMBERS_IN_FAMILY) {
    return false;
  }
  const emailLocalPart = toTrimmedString(email?.split('@')[0]);
  const personEntitySlug =
    typeof entityId === 'string' && entityId.startsWith('person.')
      ? entityId.slice('person.'.length)
      : entityId;
  const candidates = [userId, displayName, username, emailLocalPart, personEntitySlug]
    .map((entry) => normalizeMemberAccountToken(entry))
    .filter(Boolean);

  return candidates.some((token) =>
    HIDDEN_MEMBER_ACCOUNT_ALIASES.some((alias) => token === alias || token.startsWith(alias)),
  );
}

export function resolveGuestAliasUserId(
  usersById: Record<string, HaAuthUser>,
  userNamesById: Record<string, string>,
) {
  const matchesGuestAlias = (value: string | undefined) => {
    const token = normalizeMemberAccountToken(value);
    if (!token) {
      return false;
    }
    return HIDDEN_MEMBER_ACCOUNT_ALIASES.some((alias) => token === alias || token.startsWith(alias));
  };

  const candidatesFromUsers = Object.values(usersById).find((user) => {
    const emailLocalPart = toTrimmedString(user.email?.split('@')[0]);
    return (
      matchesGuestAlias(user.id) ||
      matchesGuestAlias(user.name) ||
      matchesGuestAlias(user.username) ||
      matchesGuestAlias(emailLocalPart)
    );
  });
  if (candidatesFromUsers?.id) {
    return candidatesFromUsers.id;
  }

  const candidatesFromNames = Object.entries(userNamesById).find(([userId, userName]) =>
    matchesGuestAlias(userId) || matchesGuestAlias(userName),
  );
  return candidatesFromNames?.[0] ?? null;
}

export function normalizeMovementLocationKey(value: string | undefined) {
  const normalized = normalizeLower(value).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return normalized;
}

export function formatMovementLocationLabel(
  state: string | undefined,
  labels: { unknown: string; home: string; away: string; generic: string },
) {
  const normalized = normalizeLower(state);
  if (!normalized) {
    return labels.unknown;
  }
  if (normalized === 'home') {
    return labels.home;
  }
  if (normalized === 'not_home') {
    return labels.away;
  }
  return state
    ?.replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (chunk) => chunk.toUpperCase()) ?? labels.generic;
}

export type MemberTrackerDeviceKind = 'smartwatch' | 'tablet' | 'smartphone';

export function classifyTrackerDeviceKind(entityId: string, rawAttributes: Record<string, unknown> | undefined): MemberTrackerDeviceKind | null {
  const entityKey = entityId.startsWith('device_tracker.')
    ? entityId.slice('device_tracker.'.length)
    : entityId;
  const normalized = normalizeLower(
    [
      entityKey,
      toTrimmedString(rawAttributes?.friendly_name),
      toTrimmedString(rawAttributes?.device_name),
      toTrimmedString(rawAttributes?.model),
      toTrimmedString(rawAttributes?.manufacturer),
      toTrimmedString(rawAttributes?.os_name),
      toTrimmedString(rawAttributes?.source_type),
      toTrimmedString(rawAttributes?.device_class),
      toTrimmedString(rawAttributes?.host_name),
    ]
      .filter(Boolean)
      .join(' '),
  );
  if (!normalized) {
    return null;
  }

  const watchTokens = ['watch', 'watchos', 'smartwatch', 'fitbit', 'garmin', 'amazfit', 'wear_os', 'wearos'];
  if (watchTokens.some((token) => normalized.includes(token))) {
    return 'smartwatch';
  }

  const tabletTokens = ['tablet', 'ipad', 'galaxy_tab', 'tab_', 'tab ', 'xiaomi_pad', 'lenovo_tab'];
  if (tabletTokens.some((token) => normalized.includes(token))) {
    return 'tablet';
  }

  const phoneTokens = [
    'phone',
    'iphone',
    'android',
    'pixel',
    'smartphone',
    'mobile',
    'oneplus',
    'xiaomi',
    'redmi',
    'galaxy_s',
  ];
  if (phoneTokens.some((token) => normalized.includes(token))) {
    return 'smartphone';
  }

  const normalizedWords = normalized.replace(/_/g, ' ');
  if (/\bs\d{2}\b/.test(normalizedWords) || normalizedWords.includes('sm-g')) {
    return 'smartphone';
  }

  return null;
}

export function readMovementCoordinates(rawAttributes: Record<string, unknown> | undefined) {
  if (!rawAttributes) {
    return null;
  }
  const latitude = toFiniteNumber(rawAttributes.latitude);
  const longitude = toFiniteNumber(rawAttributes.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }
  return {
    latitude: latitude as number,
    longitude: longitude as number,
  };
}

export function buildMovementZoneCoordinateLookup(haStates: MockEntityStateMap) {
  const lookup: Record<string, { latitude: number; longitude: number; label: string }> = {};
  Object.entries(haStates).forEach(([entityId, entity]) => {
    if (!entityId.startsWith('zone.')) {
      return;
    }
    const coordinates = readMovementCoordinates(entity.rawAttributes);
    if (!coordinates) {
      return;
    }
    const zoneKey = normalizeMovementLocationKey(entityId.slice('zone.'.length));
    const friendlyName = toTrimmedString(entity.rawAttributes?.friendly_name) ?? zoneKey;
    if (zoneKey) {
      lookup[zoneKey] = {
        ...coordinates,
        label: friendlyName,
      };
    }
    const friendlyKey = normalizeMovementLocationKey(friendlyName);
    if (friendlyKey) {
      lookup[friendlyKey] = {
        ...coordinates,
        label: friendlyName,
      };
    }
  });
  return lookup;
}

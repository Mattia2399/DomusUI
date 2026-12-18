
export const LOCK_FEATURE_OPEN = 1;

export type LockPendingAction = 'lock' | 'unlock' | 'open';

export type LockPendingState = {
  action: LockPendingAction;
  targetState: 'locked' | 'unlocked' | 'open';
  expiresAt: number;
};

export function normalizeLockState(value: string | undefined) {
  const normalized = (value ?? '').trim().toLowerCase().replace(/\s+/g, '_');
  if (!normalized) {
    return 'unknown';
  }
  if (normalized === 'opening') {
    return 'opening';
  }
  if (normalized === 'closing') {
    return 'locking';
  }
  return normalized;
}

export function isLockLockedState(state: string) {
  return state === 'locked' || state === 'locking';
}

export function translateLockState(state: string) {
  if (state === 'locked') {
    return 'Bloccata';
  }
  if (state === 'unlocked') {
    return 'Sbloccata';
  }
  if (state === 'locking') {
    return 'Blocco...';
  }
  if (state === 'unlocking') {
    return 'Sblocco...';
  }
  if (state === 'opening') {
    return 'Apertura...';
  }
  if (state === 'jammed') {
    return 'Inceppata';
  }
  if (state === 'open') {
    return 'Aperta';
  }
  if (state === 'unavailable') {
    return 'Non disponibile';
  }
  return 'Sconosciuta';
}

export function resolveLockPendingTargetState(action: LockPendingAction) {
  if (action === 'lock') {
    return 'locked' as const;
  }
  if (action === 'open') {
    return 'open' as const;
  }
  return 'unlocked' as const;
}

/**
 * «Ricomincia da zero» (decisione 10/12/2026): ogni funzione configurabile può ripartire
 * da zero. Il componente tiene una copia per 30 giorni e la rimette a posto su richiesta.
 * Solo chi amministra Home Assistant può farlo; Domus lo ricontrolla.
 */

export type ResettableFunction = 'climate' | 'irrigation' | 'security' | 'waste' | 'energy';

const PREFIX: Record<ResettableFunction, string> = {
  climate: 'domusos/climate',
  irrigation: 'domusos/irrigation',
  security: 'domusos/security_notifications',
  waste: 'domusos/waste_collection',
  energy: 'domusos/energy',
};

/** The fifteen messages, also allowed by the panel bridge (it loads at startup: kept short). */
export const FUNCTION_RESET_API_TYPES: readonly string[] = ['climate', 'irrigation', 'waste_collection', 'security_notifications', 'energy']
  .flatMap((fn) => ['get_backup', 'reset_config', 'restore_backup'].map((command) => `domusos/${fn}/${command}`));

export interface FunctionBackupInfo {
  savedAt: string;
  expiresAt: string;
  summary: Record<string, number>;
}

/** The same caller every function page already has (live connection or panel bridge). */
export type FunctionResetCall = (
  message: Record<string, unknown>,
  options?: { reportError?: boolean; throwOnError?: boolean },
) => Promise<unknown | null>;

const QUIET = { reportError: false, throwOnError: true } as const;

export function functionResetMessage(fn: ResettableFunction, command: 'get_backup' | 'reset_config' | 'restore_backup') {
  return { type: `${PREFIX[fn]}/${command}` };
}

export function isFunctionBackupInfo(value: unknown): value is FunctionBackupInfo {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return typeof record.savedAt === 'string' && typeof record.expiresAt === 'string'
    && !!record.summary && typeof record.summary === 'object';
}

export async function getFunctionBackup(call: FunctionResetCall, fn: ResettableFunction): Promise<FunctionBackupInfo | null> {
  const result = await call(functionResetMessage(fn, 'get_backup'), { reportError: false });
  return isFunctionBackupInfo(result) ? result : null;
}

export async function resetFunction(call: FunctionResetCall, fn: ResettableFunction): Promise<FunctionBackupInfo | null> {
  const result = await call(functionResetMessage(fn, 'reset_config'), QUIET);
  return isFunctionBackupInfo(result) ? result : null;
}

export async function restoreFunction(call: FunctionResetCall, fn: ResettableFunction): Promise<void> {
  await call(functionResetMessage(fn, 'restore_backup'), QUIET);
}

/** Days left before the copy goes away, at least 0. */
export function backupDaysLeft(info: FunctionBackupInfo, now: Date = new Date()): number {
  const ms = Date.parse(info.expiresAt) - now.getTime();
  return Number.isFinite(ms) ? Math.max(0, Math.ceil(ms / 86_400_000)) : 0;
}

/*
 * What opening a lock asks for: one rule for every place that can open one (the Dashboard card,
 * its detail in the sidebar, the right sidebar, Rooms and the Security page).
 *
 * - Locking never asks.
 * - Unlocking or opening always asks: at least a confirmation (in Rooms, holding the ring is it).
 * - A code when the card of the lock has a saved one (checked here, then sent) or when Home
 *   Assistant asks for one (the lock has a code_format: the code goes to Home Assistant, which checks it).
 * - The passkey of the device when the card of the lock asks for it.
 */

export type LockSecurityAction = 'lock' | 'unlock' | 'open';
export type LockCodeFormat = 'number' | 'text';

export type LockSecurityRequirement = {
  /** It asks before it goes. */
  needsConfirmation: boolean;
  /** A code must be typed. */
  needsCode: boolean;
  /** `saved`: the code of the card, checked here; `home_assistant`: sent as typed, Home Assistant checks it. */
  codeSource: 'saved' | 'home_assistant' | null;
  /** The passkey of the device may stand for the code. */
  allowsDeviceAuth: boolean;
  /** What the code of Home Assistant looks like, for the keypad or the text field. */
  codeFormat: LockCodeFormat | null;
};

export type ResolveLockSecurityRequirementOptions = {
  action: LockSecurityAction;
  /** From lockCodeFormatOf(attributes). */
  codeFormat?: LockCodeFormat | null;
  /** The card of the lock has a saved code. */
  savedCodeConfigured?: boolean;
  /** The card of the lock asks for the passkey of the device. */
  deviceAuthRequired?: boolean;
};

const NOTHING: LockSecurityRequirement = {
  needsConfirmation: false,
  needsCode: false,
  codeSource: null,
  allowsDeviceAuth: false,
  codeFormat: null,
};

export function resolveLockSecurityRequirement({
  action,
  codeFormat = null,
  savedCodeConfigured = false,
  deviceAuthRequired = false,
}: ResolveLockSecurityRequirementOptions): LockSecurityRequirement {
  if (action === 'lock') return NOTHING;
  const codeSource = savedCodeConfigured ? 'saved' : codeFormat ? 'home_assistant' : null;
  return {
    needsConfirmation: true,
    needsCode: codeSource !== null,
    codeSource,
    allowsDeviceAuth: deviceAuthRequired,
    codeFormat,
  };
}

/**
 * The code_format of a lock in Home Assistant is a pattern the code must match, or nothing when
 * the lock asks for no code. A pattern that takes digits and refuses letters is a code of digits.
 */
export function lockCodeFormatOf(attributes: Record<string, unknown> | null | undefined): LockCodeFormat | null {
  const raw = attributes?.code_format;
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  try {
    const pattern = new RegExp(raw);
    return pattern.test('1234') && !pattern.test('abcd') ? 'number' : 'text';
  } catch {
    return 'text';
  }
}

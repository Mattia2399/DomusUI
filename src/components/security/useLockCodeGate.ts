import React from 'react';
import { useI18n } from '../../i18n/I18nProvider';
import { useDeviceAuth, type AuthUserContext } from '../../hooks/useDeviceAuth';
import {
  INITIAL_AUTH_ATTEMPT_STATE,
  appendSecurityAuditEvent,
  getAuthRateLimitStatus,
  recordAuthFailure,
  recordAuthSuccess,
} from '../../services/securityAuth';
import { lockSecurityProfileFor, type LockSecurityProfile } from '../../services/lockSecurityProfiles';
import { lockCodeFormatOf, resolveLockSecurityRequirement } from '../../utils/lockSecurityPolicy';
import type { MockEntityStateMap } from '../../types/ha';
import type { LockCommand } from '../devices/model/security';
import type { GlassCodeSheetMode } from '../ui/GlassCodeSheet';

export type LockCodeGateOptions = {
  states: MockEntityStateMap;
  /** The cards of the locks on the Dashboard: their saved code and passkey. */
  profiles?: readonly LockSecurityProfile[];
  deviceAuthUser?: Partial<AuthUserContext> | null;
  /**
   * The gesture already confirmed (in Rooms, holding the ring): with no code to ask, the command
   * goes at once. Otherwise a sheet asks to confirm it.
   */
  confirmedByGesture: boolean;
  /** Sends the command to Home Assistant; false when it is refused. */
  run: (entityId: string, command: LockCommand, code?: string) => Promise<boolean>;
  /** A command that cannot be authorised: why. */
  onBlocked?: (message: string) => void;
};

type Pending = {
  entityId: string;
  name: string;
  command: 'unlock' | 'open';
  mode: GlassCodeSheetMode;
  codeSource: 'saved' | 'home_assistant' | null;
  savedCode: string;
};

export type LockCodeSheetState = {
  isOpen: boolean;
  title: string;
  mode: GlassCodeSheetMode;
  confirmLabel: string;
  /** Who checks the code, when it is Home Assistant. */
  note: string | undefined;
  error: string;
  busy: boolean;
  submit: (code: string) => void;
  close: () => void;
};

/**
 * Opening a lock, the same everywhere (utils/lockSecurityPolicy): locking goes at once; unlocking
 * and opening ask first. The passkey of the device when its card asks for it; the code sheet when a
 * code is needed (the saved code of the card is checked here, with the limit on wrong attempts; the
 * code of Home Assistant is sent as typed and Home Assistant checks it); else a confirmation, unless
 * the gesture was it. Nothing is sent before.
 */
export function useLockCodeGate({ states, profiles, deviceAuthUser, confirmedByGesture, run, onBlocked }: LockCodeGateOptions) {
  const { t } = useI18n();
  const deviceAuth = useDeviceAuth(deviceAuthUser ?? undefined);
  const [pending, setPending] = React.useState<Pending | null>(null);
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [attempts, setAttempts] = React.useState(INITIAL_AUTH_ATTEMPT_STATE);

  const close = React.useCallback(() => {
    setPending(null);
    setError('');
  }, []);

  const send = async (entityId: string, command: LockCommand, code?: string) => {
    setBusy(true);
    try {
      return await run(entityId, command, code);
    } finally {
      setBusy(false);
    }
  };

  /** Asks what is needed, then sends. True when it went at once; false when it waits or stops. */
  const request = (entityId: string, name: string, command: LockCommand): boolean => {
    // A lock Home Assistant does not know: nothing to command.
    if (!states[entityId]) {
      onBlocked?.(t('home.security.lockMissing'));
      return false;
    }
    if (command === 'lock') {
      void send(entityId, command);
      return true;
    }
    // A lock with no card on the Dashboard has an empty profile: no saved code, no passkey; the
    // code_format of its entity still decides whether Home Assistant wants a code.
    const profile = lockSecurityProfileFor(profiles, entityId);
    const requirement = resolveLockSecurityRequirement({
      action: command,
      codeFormat: lockCodeFormatOf(states[entityId]?.rawAttributes),
      savedCodeConfigured: Boolean(profile?.savedCode),
      deviceAuthRequired: Boolean(profile?.requireDeviceConfirmation),
    });
    const savedCode = profile?.savedCode ?? '';
    const sheetMode: GlassCodeSheetMode = !requirement.needsCode
      ? 'confirm'
      : requirement.codeSource === 'saved'
        ? (/^\d+$/.test(savedCode) ? 'number' : 'text')
        : requirement.codeFormat === 'text' ? 'text' : 'number';
    const openSheet = () => {
      setError('');
      setPending({ entityId, name, command, mode: sheetMode, codeSource: requirement.codeSource, savedCode });
    };

    // The passkey stands for the saved code; a code of Home Assistant is still typed.
    if (requirement.allowsDeviceAuth && requirement.codeSource !== 'home_assistant') {
      void (async () => {
        const available = await deviceAuth.isBiometricAvailable();
        const verified = available && deviceAuth.isEnrolled ? await deviceAuth.authenticate(name) : false;
        if (verified) {
          appendSecurityAuditEvent({ tone: 'success', message: t('home.security.deviceVerify'), context: entityId });
          await send(entityId, command, savedCode || undefined);
          return;
        }
        appendSecurityAuditEvent({ tone: 'warning', message: t('home.command.lockFallbackRequired'), context: entityId });
        if (requirement.needsCode) openSheet();
        else onBlocked?.(t('lockCode.passkeyUnavailable'));
      })();
      return false;
    }
    if (requirement.needsCode || !confirmedByGesture) {
      openSheet();
      return false;
    }
    void send(entityId, command);
    return true;
  };

  const submit = (code: string) => {
    const current = pending;
    if (!current || busy) return;
    if (current.codeSource === 'saved') {
      if (getAuthRateLimitStatus(attempts).isLocked || code !== current.savedCode) {
        setAttempts(recordAuthFailure(attempts));
        setError(t('home.security.unauthorized'));
        appendSecurityAuditEvent({ tone: 'warning', message: t('home.security.unauthorized'), context: current.entityId });
        return;
      }
      setAttempts(recordAuthSuccess());
    }
    void (async () => {
      const ok = await send(current.entityId, current.command, current.codeSource ? (current.codeSource === 'saved' ? current.savedCode : code) : undefined);
      if (ok) close();
      else setError(current.codeSource === 'home_assistant' ? t('lockCode.rejected') : t('home.security.unauthorized'));
    })();
  };

  const sheet: LockCodeSheetState = {
    isOpen: pending !== null,
    title: pending ? t(pending.command === 'open' ? 'lockCode.openTitle' : 'lockCode.unlockTitle', { name: pending.name }) : '',
    mode: pending?.mode ?? 'confirm',
    confirmLabel: t(pending?.command === 'open' ? 'lockCode.open' : 'lockCode.unlock'),
    note: pending?.codeSource === 'home_assistant' ? t('lockCode.homeAssistant') : undefined,
    error,
    busy,
    submit,
    close,
  };

  return { request, sheet };
}

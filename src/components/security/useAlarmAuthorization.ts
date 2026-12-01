import React, { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/I18nProvider';
import {
  INITIAL_AUTH_ATTEMPT_STATE,
  appendSecurityAuditEvent,
  getAuthRateLimitStatus,
  recordAuthFailure,
  recordAuthSuccess,
  type AuthRateLimitStatus,
} from '../../services/securityAuth';
import { normalizeAlarmState } from '../../utils/alarmUtils';
import { resolveAlarmManualCodeSubmission, resolveAlarmSecurityRequirement } from '../../utils/alarmSecurityPolicy';
import { ALARM_STATE_TRANSLATION_KEYS, resolveAlarmActionKind, resolveAlarmCodeFormat, sanitizeAlarmCode } from './alarmCommandModel';

/** The saved codes and the passkey of the Alarm card that commands this alarm. */
export type AlarmSecurityProfile = {
  widgetId?: string;
  entityId: string;
  unlockCode?: string;
  localExtraCode?: string;
  requireDeviceConfirmation?: boolean;
} | null;

export type AlarmDeviceAuth = {
  isEnrolled: boolean;
  authenticate: (actionName: string) => Promise<boolean>;
  isBiometricAvailable: () => Promise<boolean>;
};

/** How a command was authorised: the Dashboard does not ask again what was asked here. */
export type AlarmAuthorization = 'code' | 'device' | null;

/** The alarm a request is about: its entity, what Home Assistant says of its code, its card. */
export type AlarmAuthTarget = {
  entityId: string;
  attributes?: Record<string, unknown>;
  /** Overrides code_arm_required of the attributes (the Alarm panel gets it from its model). */
  codeArmRequired?: boolean;
  profile: AlarmSecurityProfile;
  /** Where the security log says it happened; the entity when not given. */
  auditContext?: string;
};

export type UseAlarmAuthorizationOptions = {
  /** The alarm of every request that does not name one (the page, the panel). */
  target: AlarmAuthTarget | null;
  deviceAuth: AlarmDeviceAuth;
  /**
   * Sends the command: the code is the one for Home Assistant, already checked; false when refused.
   * The flow that calls it keeps its own messages; this one says only "not authorised".
   */
  run: (nextState: string, haCode: string | undefined, how: AlarmAuthorization, target: AlarmAuthTarget) => Promise<boolean>;
  /** The command can go now: when it stops, what is being asked closes. */
  available: boolean;
  /** A notice before any sheet (the passkey being checked, no passkey to use). */
  onNotice?: (message: string) => void;
  onLog?: (message: string, type: 'info' | 'success' | 'warning') => void;
};

/**
 * What stands between a touch and an alarm command, the same for every place that commands the
 * alarm (/security, the Alarm panel and the Alarm card of the Dashboard): the code Home Assistant asks
 * for, the saved or combined code of the Alarm card, the passkey of the device, the limit on wrong
 * codes and the security log. Moved from useAlarmCommand (passo 4) so that there is one; the command
 * itself is given by who uses it.
 */
export function useAlarmAuthorization({ target: defaultTarget, deviceAuth, run, available, onNotice, onLog }: UseAlarmAuthorizationOptions) {
  const { t } = useI18n();
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricAvailabilityResolved, setBiometricAvailabilityResolved] = useState(false);
  const [pending, setPending] = useState<{ state: string; target: AlarmAuthTarget } | null>(null);
  const [authPinInput, setAuthPinInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [isAuthBusy, setIsAuthBusy] = useState(false);
  const [authAttemptState, setAuthAttemptState] = useState(INITIAL_AUTH_ATTEMPT_STATE);
  const authSessionActiveRef = useRef(false);
  const contextRef = useRef({ available, entityId: '' });
  contextRef.current = { available, entityId: pending?.target.entityId ?? defaultTarget?.entityId ?? '' };
  const runRef = useRef(run);
  runRef.current = run;
  const onLogRef = useRef(onLog);
  onLogRef.current = onLog;
  const appendLog = (message: string, type: 'info' | 'success' | 'warning' = 'info') => onLogRef.current?.(message, type);

  /** What a target says of its code: its format, whether arming asks it, its saved codes. */
  const codeOf = (target: AlarmAuthTarget | null) => {
    const attributes = target?.attributes;
    const format = resolveAlarmCodeFormat(attributes);
    const armRequired = target?.codeArmRequired ?? attributes?.code_arm_required === true;
    return {
      format,
      armRequired,
      stored: `${target?.profile?.unlockCode ?? ''}`.trim(),
      extra: `${target?.profile?.localExtraCode ?? ''}`.trim(),
      requireDevice: target?.profile?.requireDeviceConfirmation === true,
      typeLabel: format === 'text' ? t('security.auth.code') : t('security.auth.pin'),
      /** Home Assistant wants a code for this command (isAlarmCodeRequiredForState, with the override). */
      haAsks: (state: string) => {
        if (!format && !armRequired) return false;
        if (state === 'disarmed' || state === 'triggered') return true;
        return armRequired;
      },
    };
  };
  const requirementOf = (state: string, target: AlarmAuthTarget | null) => {
    const code = codeOf(target);
    return resolveAlarmSecurityRequirement({
      action: resolveAlarmActionKind(state),
      codeArmRequired: code.armRequired,
      codeFormat: code.format,
      storedHaPinConfigured: code.stored.length > 0,
      localExtraPinConfigured: code.extra.length > 0,
      deviceAuthEnabled: code.requireDevice,
    });
  };

  const alarmStateLabel = React.useCallback((state: unknown) => {
    const normalizedState = normalizeAlarmState(state as string | undefined);
    const key = ALARM_STATE_TRANSLATION_KEYS[normalizedState];
    return key ? t(key) : `${state ?? ''}`.trim() || t('security.state.unknown');
  }, [t]);

  const pendingTarget = pending?.target ?? null;
  const pendingCode = codeOf(pendingTarget ?? defaultTarget);
  const pendingSecurityRequirement = pending ? requirementOf(pending.state, pending.target) : null;
  const pendingStateRequiresCode = pending ? pendingCode.haAsks(pending.state) : false;
  const pendingAuthRequiresCode = pendingSecurityRequirement?.needsCodeInput ?? pendingStateRequiresCode;
  const pendingPrefersDeviceAuth = Boolean(pendingSecurityRequirement?.allowsDeviceAuth && biometricAvailable && deviceAuth.isEnrolled);
  const auditContextOf = (target: AlarmAuthTarget) => target.auditContext || target.entityId || 'Security';
  const authRateLimitStatus = getAuthRateLimitStatus(authAttemptState);
  const localizedRateLimitMessage = React.useCallback((status: AuthRateLimitStatus) => {
    if (!status.isLocked) return '';
    const totalSeconds = Math.max(1, Math.ceil(status.remainingMs / 1000));
    return totalSeconds < 60
      ? t('security.auth.tooManySeconds', { seconds: totalSeconds })
      : t('security.auth.tooManyMinutes', { minutes: Math.ceil(totalSeconds / 60) });
  }, [t]);
  const authRateLimitMessage = localizedRateLimitMessage(authRateLimitStatus);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const check = async () => {
      const ok = await deviceAuth.isBiometricAvailable();
      setBiometricAvailable(Boolean(ok));
      setBiometricAvailabilityResolved(true);
    };
    void check();
  }, [deviceAuth]);

  // The command can no longer go: what is being asked closes.
  useEffect(() => {
    if (available) return;
    authSessionActiveRef.current = false;
    setPending(null);
    setAuthPinInput('');
    setAuthError('');
    setIsAuthBusy(false);
  }, [available]);

  const close = () => {
    if (isAuthBusy) return;
    authSessionActiveRef.current = false;
    setPending(null);
    setAuthPinInput('');
    setAuthError('');
  };

  /** Sends with the code Home Assistant asks, and closes what was asked when it went. */
  const send = async (state: string, target: AlarmAuthTarget, authCode: string | undefined, how: AlarmAuthorization) => {
    const code = codeOf(target);
    const requiresCode = code.haAsks(state);
    const cleanedCode = sanitizeAlarmCode(authCode, code.format);
    if (requiresCode && !cleanedCode) {
      setAuthError(t('security.feedback.codeRequired', { code: code.typeLabel }));
      return false;
    }
    // The alarm stopped answering: nothing goes. (A change of alarm during the passkey is checked there.)
    if (!contextRef.current.available) {
      setAuthError(t('security.feedback.commandUnauthorized'));
      return false;
    }
    const ok = await runRef.current(state, requiresCode ? cleanedCode : undefined, how, target);
    if (!ok) {
      setAuthError(t('security.feedback.commandUnauthorized'));
      return false;
    }
    authSessionActiveRef.current = false;
    setPending(null);
    setAuthPinInput('');
    setAuthError('');
    return true;
  };

  /** Asks what the command needs, or sends it at once when it needs nothing. */
  const request = (state: string, target: AlarmAuthTarget | null = defaultTarget) => {
    if (!target || isAuthBusy) return;
    const requirement = requirementOf(state, target);
    if (requirement.allowsDeviceAuth && !biometricAvailabilityResolved) {
      onNotice?.(t('security.feedback.deviceCheck'));
      return;
    }
    if (requirement.allowsDeviceAuth && (!biometricAvailable || !deviceAuth.isEnrolled) && !requirement.needsCodeInput) {
      appendLog(t('security.feedback.noFallback'), 'warning');
      onNotice?.(t('security.feedback.configurePasskey'));
      return;
    }
    if (!requirement.needsCodeInput && !requirement.allowsDeviceAuth) {
      setIsAuthBusy(true);
      void (async () => {
        try {
          await send(state, target, undefined, null);
        } finally {
          setIsAuthBusy(false);
        }
      })();
      return;
    }
    contextRef.current = { available, entityId: target.entityId };
    setPending({ state, target });
    setAuthPinInput('');
    setAuthError('');
    authSessionActiveRef.current = true;
  };

  const verifyWithDevice = async () => {
    if (!pending || !pendingSecurityRequirement?.allowsDeviceAuth) return false;
    const { state, target } = pending;
    const verified = await deviceAuth.authenticate(`${t('security.title')} ${alarmStateLabel(state)}`);
    if (!authSessionActiveRef.current || contextRef.current.entityId !== target.entityId) return false;
    if (!verified) {
      appendSecurityAuditEvent({ tone: 'warning', message: t('security.auth.deviceCancelled'), context: auditContextOf(target) });
      return false;
    }
    const stored = codeOf(target).stored;
    if (pendingSecurityRequirement.needsCodeInput && !stored) return false;
    setIsAuthBusy(true);
    try {
      appendSecurityAuditEvent({ tone: 'success', message: t('security.auth.deviceCompleted'), context: auditContextOf(target) });
      return await send(state, target, pendingSecurityRequirement.needsHaCode ? stored : undefined, 'device');
    } finally {
      setIsAuthBusy(false);
    }
  };

  /** Checks the code typed (or the one given by a sheet that keeps its own field), then sends. */
  const verifyWithPin = async (typedCode?: unknown) => {
    if (!pending) return;
    const { state, target } = pending;
    const code = codeOf(target);
    const enteredCode = typeof typedCode === 'string' ? typedCode : authPinInput;
    if (pendingAuthRequiresCode) {
      const rateLimitStatus = getAuthRateLimitStatus(authAttemptState);
      if (rateLimitStatus.isLocked) {
        setAuthError(localizedRateLimitMessage(rateLimitStatus));
        appendSecurityAuditEvent({ tone: 'warning', message: localizedRateLimitMessage(rateLimitStatus), context: auditContextOf(target) });
        return;
      }
      const cleanedInput = sanitizeAlarmCode(enteredCode, code.format);
      if (cleanedInput.length === 0) {
        setAuthError(t('security.feedback.enterCode', { code: code.typeLabel.toLowerCase() }));
        return;
      }
      const manualSubmission = resolveAlarmManualCodeSubmission({
        inputCode: cleanedInput,
        localExtraCode: code.extra,
        storedHaCode: code.stored,
        requiresCode: pendingAuthRequiresCode,
      });
      if (!manualSubmission.ok) {
        const nextAttemptState = recordAuthFailure(authAttemptState);
        const nextRateLimitStatus = getAuthRateLimitStatus(nextAttemptState);
        setAuthAttemptState(nextAttemptState);
        setAuthError(nextRateLimitStatus.isLocked ? localizedRateLimitMessage(nextRateLimitStatus) : t('security.feedback.commandUnauthorized'));
        appendLog(t('security.feedback.confirmationFailed'), 'warning');
        appendSecurityAuditEvent({ tone: 'warning', message: t('security.feedback.confirmationFailed'), context: auditContextOf(target) });
        return;
      }
      setAuthAttemptState(recordAuthSuccess());
      appendSecurityAuditEvent({ tone: 'success', message: t('security.auth.deviceCompleted'), context: auditContextOf(target) });
      setIsAuthBusy(true);
      try {
        const didApply = await send(state, target, pendingStateRequiresCode && manualSubmission.ok ? manualSubmission.haCode : undefined, 'code');
        if (!didApply) {
          const nextAttemptState = recordAuthFailure(authAttemptState);
          setAuthAttemptState(nextAttemptState);
          setAuthError(
            getAuthRateLimitStatus(nextAttemptState).isLocked
              ? localizedRateLimitMessage(getAuthRateLimitStatus(nextAttemptState))
              : t('security.feedback.commandUnauthorized'),
          );
        }
      } finally {
        setIsAuthBusy(false);
      }
      return;
    }
    setIsAuthBusy(true);
    try {
      await send(state, target, undefined, pendingSecurityRequirement?.allowsDeviceAuth ? 'device' : null);
    } finally {
      setIsAuthBusy(false);
    }
  };

  const isCodeNumeric = pendingCode.format === 'number';
  return {
    request,
    /** What a command will ask, before it is asked: a code, the passkey, or nothing. */
    requirementFor: (state: string, target: AlarmAuthTarget | null = defaultTarget) => requirementOf(state, target),
    alarmStateLabel,
    biometricAvailable,
    biometricAvailabilityResolved,
    /** The code of the default alarm (the page shows it). */
    code: codeOf(defaultTarget),
    busy: isAuthBusy,
    auth: {
      isOpen: Boolean(pending),
      pendingAlarmState: pending?.state ?? null,
      pendingTarget,
      requiresCode: pendingAuthRequiresCode,
      stateRequiresCode: pendingStateRequiresCode,
      securityRequirement: pendingSecurityRequirement,
      prefersDeviceAuth: pendingPrefersDeviceAuth,
      isCodeNumeric,
      codeLabel: pendingCode.extra ? t('security.auth.combinedLabel') : pendingCode.typeLabel,
      storedCode: pendingCode.stored,
      pinInput: authPinInput,
      setPinInput: setAuthPinInput,
      error: authError,
      setError: setAuthError,
      busy: isAuthBusy,
      rateLimitMessage: authRateLimitMessage,
      verifyWithPin,
      verifyWithDevice,
      close,
    },
  };
}

export type AlarmAuthorizationState = ReturnType<typeof useAlarmAuthorization>;

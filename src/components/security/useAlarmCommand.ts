import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../i18n/I18nProvider';
import { appendSecurityAuditEvent } from '../../services/securityAuth';
import { normalizeAlarmState } from '../../utils/alarmUtils';
import { ALARM_SERVICE_BY_STATE, ALARM_STATE_TRANSLATION_KEYS, mapAlarmStateForShield, resolveAlarmExitDelaySeconds } from './alarmCommandModel';
import { useAlarmAuthorization, type AlarmDeviceAuth, type AlarmSecurityProfile } from './useAlarmAuthorization';

export type { AlarmDeviceAuth, AlarmSecurityProfile } from './useAlarmAuthorization';

type AlarmEntity = {
  state?: string;
  stateLabel?: string;
  rawAttributes?: Record<string, unknown>;
} | undefined;

export type UseAlarmCommandOptions = {
  /** The alarm the page shows. */
  entityId: string;
  entity: AlarmEntity;
  haConnected: boolean;
  runtimeMode: 'real' | 'demo';
  /** Commands are off (the page is being edited). */
  commandsBlocked: boolean;
  profile: AlarmSecurityProfile;
  deviceAuth: AlarmDeviceAuth;
  onCallService?: (domain: string, service: string, data: Record<string, unknown>) => Promise<boolean>;
  /** The events of this session, for the page that lists them. */
  onLog?: (message: string, type: 'info' | 'success' | 'warning') => void;
};

type PendingCommand = { id: string; targetState: string; expiresAt: number };

/**
 * The alarm command of /security: the command to Home Assistant, the wait for it to confirm the new
 * state, the exit countdown and what the page says meanwhile. What a command asks first (the code, the
 * saved or combined code of the Alarm card, the passkey, the limit on wrong codes, the security log)
 * is useAlarmAuthorization, the same for the Alarm panel and the Alarm card of the Dashboard.
 */
export function useAlarmCommand({
  entityId,
  entity,
  haConnected,
  runtimeMode,
  commandsBlocked,
  profile,
  deviceAuth,
  onCallService,
  onLog,
}: UseAlarmCommandOptions) {
  const { t } = useI18n();
  const [pendingCommand, setPendingCommand] = useState<PendingCommand | null>(null);
  const [commandFeedback, setCommandFeedback] = useState('');
  const [dangerActionState, setDangerActionState] = useState<string | null>(null);
  const [armingDelayTotalMs, setArmingDelayTotalMs] = useState(0);
  const [armingDelayEndAtMs, setArmingDelayEndAtMs] = useState<number | null>(null);
  const [armingDelayNowMs, setArmingDelayNowMs] = useState(() => Date.now());
  const [armingTargetState, setArmingTargetState] = useState<string | null>(null);
  const alarmCommandContextRef = useRef({ available: false, entityId: '' });
  const onLogRef = useRef(onLog);
  onLogRef.current = onLog;
  const appendLog = (message: string, type: 'info' | 'success' | 'warning' = 'info') => onLogRef.current?.(message, type);

  const normalizedLiveAlarmState = normalizeAlarmState(entity?.state ?? entity?.stateLabel);
  const alarmEntityAvailable =
    runtimeMode === 'real' &&
    haConnected &&
    Boolean(entity) &&
    !['unknown', 'unavailable'].includes(normalizedLiveAlarmState);
  const alarmCommandsAvailable = !commandsBlocked && alarmEntityAvailable && typeof onCallService === 'function';
  alarmCommandContextRef.current = { available: alarmCommandsAvailable, entityId };

  /** The command to Home Assistant, with the code already checked by useAlarmAuthorization. */
  const runCommand = async (nextState: string, haCode: string | undefined) => {
    const service = ALARM_SERVICE_BY_STATE[nextState];
    if (!service) return false;
    const commandContext = alarmCommandContextRef.current;
    // Available only with a service to call (alarmCommandsAvailable): the second check is for the types.
    if (!commandContext.available || commandContext.entityId !== entityId || !onCallService) {
      setCommandFeedback(t('security.feedback.controlsUnavailable'));
      return false;
    }
    const payload: Record<string, unknown> = { entity_id: entityId };
    if (haCode) payload.code = haCode;
    const ok = await onCallService('alarm_control_panel', service, payload);
    if (!ok) {
      setCommandFeedback(t('security.feedback.commandUnauthorized'));
      appendLog(t('security.feedback.commandFailed'), 'warning');
      appendSecurityAuditEvent({ tone: 'warning', message: t('security.feedback.commandFailed'), context: entityId || 'Security Dashboard' });
      return false;
    }
    const now = Date.now();
    setPendingCommand({ id: `${now}-${nextState}`, targetState: nextState, expiresAt: now + 20000 });
    setCommandFeedback(t('security.feedback.commandSent'));
    if (nextState !== 'disarmed' && nextState !== 'triggered') setArmingTargetState(nextState);
    appendLog(t('security.feedback.commandSentLog', { state: authorization.alarmStateLabel(nextState) }), 'info');
    appendSecurityAuditEvent({
      tone: 'success',
      message: t('security.feedback.commandSentLog', { state: authorization.alarmStateLabel(nextState) }),
      context: entityId || 'Security Dashboard',
    });
    return true;
  };

  const authorization = useAlarmAuthorization({
    target: entityId ? { entityId, attributes: entity?.rawAttributes, profile, auditContext: entityId || 'Security Dashboard' } : null,
    deviceAuth,
    run: (nextState, haCode) => runCommand(nextState, haCode),
    available: alarmEntityAvailable,
    onNotice: setCommandFeedback,
    onLog,
  });
  const alarmStateLabel = authorization.alarmStateLabel;

  const isLiveAlarmTransitioning = ['pending', 'arming', 'disarming'].includes(normalizedLiveAlarmState);
  const baseResolvedShieldState = haConnected && entity
    ? mapAlarmStateForShield(normalizedLiveAlarmState, 'unavailable')
    : 'unavailable';

  const remainingDelayMs = armingDelayEndAtMs ? Math.max(0, armingDelayEndAtMs - armingDelayNowMs) : 0;
  const hasActiveArmingDelay = armingDelayTotalMs > 0 && remainingDelayMs > 0;
  const delayProgress = hasActiveArmingDelay ? Math.min(1, Math.max(0, 1 - remainingDelayMs / armingDelayTotalMs)) : 0;
  const delayRemainingSeconds = hasActiveArmingDelay ? Math.max(0, Math.ceil(remainingDelayMs / 1000)) : 0;
  const resolvedShieldState = hasActiveArmingDelay && baseResolvedShieldState !== 'pending' ? 'pending' : baseResolvedShieldState;
  const isAlarmTransitioning = (haConnected && Boolean(entity) && isLiveAlarmTransitioning) || resolvedShieldState === 'pending' || hasActiveArmingDelay || Boolean(pendingCommand);
  /** Home Assistant counts down (arming: to leave; pending: to disarm) and no command waits: disarming may go. */
  const canDisarmWhileCounting = !pendingCommand && haConnected && Boolean(entity) && ['pending', 'arming'].includes(normalizedLiveAlarmState);

  useEffect(() => {
    if (!armingDelayEndAtMs || typeof window === 'undefined') return undefined;
    setArmingDelayNowMs(Date.now());
    const id = window.setInterval(() => setArmingDelayNowMs(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [armingDelayEndAtMs]);

  useEffect(() => {
    if (!armingDelayEndAtMs || remainingDelayMs > 0) return;
    setArmingDelayEndAtMs(null);
    setArmingDelayTotalMs(0);
    setArmingDelayNowMs(Date.now());
    setArmingTargetState(null);
  }, [armingDelayEndAtMs, remainingDelayMs, haConnected, armingTargetState]);

  useEffect(() => {
    if (!haConnected || !entity || !['pending', 'arming'].includes(normalizedLiveAlarmState) || armingDelayEndAtMs) return;
    const secs = resolveAlarmExitDelaySeconds(entity.rawAttributes);
    if (!secs) return;
    const now = Date.now();
    const totalMs = Math.max(1000, secs * 1000);
    setArmingDelayTotalMs(totalMs);
    setArmingDelayEndAtMs(now + totalMs);
    setArmingDelayNowMs(now);
  }, [haConnected, entity, normalizedLiveAlarmState, armingDelayEndAtMs]);

  useEffect(() => {
    if (!haConnected || !entity || isLiveAlarmTransitioning || (!armingDelayEndAtMs && !armingDelayTotalMs)) return;
    if (armingTargetState && mapAlarmStateForShield(normalizedLiveAlarmState, 'unavailable') !== armingTargetState) return;
    setArmingDelayEndAtMs(null);
    setArmingDelayTotalMs(0);
    setArmingDelayNowMs(Date.now());
    setArmingTargetState(null);
  }, [haConnected, entity, isLiveAlarmTransitioning, armingDelayEndAtMs, armingDelayTotalMs, armingTargetState, normalizedLiveAlarmState]);

  useEffect(() => {
    if (!pendingCommand) return undefined;
    if (normalizedLiveAlarmState === pendingCommand.targetState) {
      setPendingCommand(null);
      const stateLabel = alarmStateLabel(pendingCommand.targetState);
      setCommandFeedback(t('security.feedback.confirmed', { state: stateLabel }));
      onLogRef.current?.(t('security.feedback.confirmedLog', { state: stateLabel }), 'success');
      return undefined;
    }
    // A disarm sent during the countdown (pending, arming) waits for disarmed, or for the 20 s:
    // the countdown it interrupts is not its answer.
    const leavingCountdown = pendingCommand.targetState === 'disarmed' && ['pending', 'arming'].includes(normalizedLiveAlarmState);
    if (['pending', 'arming', 'disarming'].includes(normalizedLiveAlarmState) && !leavingCountdown) {
      setPendingCommand(null);
      setCommandFeedback(t('security.feedback.transition'));
      return undefined;
    }

    const remainingMs = Math.max(0, pendingCommand.expiresAt - Date.now());
    const timeoutId = window.setTimeout(() => {
      setPendingCommand(null);
      setCommandFeedback(t('security.feedback.unconfirmed'));
      onLogRef.current?.(t('security.feedback.unconfirmedLog'), 'warning');
    }, remainingMs);
    return () => window.clearTimeout(timeoutId);
  }, [alarmStateLabel, normalizedLiveAlarmState, pendingCommand, t]);

  useEffect(() => {
    if (alarmEntityAvailable) {
      setCommandFeedback((current) => current === t('security.feedback.controlsUnavailable') ? '' : current);
      return;
    }
    setPendingCommand(null);
    setDangerActionState(null);
    if (runtimeMode === 'real') {
      setCommandFeedback(t('security.feedback.controlsUnavailable'));
    }
  }, [alarmEntityAvailable, runtimeMode, t]);

  useEffect(() => {
    const isConfirmedFeedback = commandFeedback === t('security.feedback.transition') ||
      Object.keys(ALARM_STATE_TRANSLATION_KEYS).some((state) =>
        commandFeedback === t('security.feedback.confirmed', { state: alarmStateLabel(state) }));
    if (!isConfirmedFeedback) return undefined;
    const timeoutId = window.setTimeout(() => setCommandFeedback(''), 2800);
    return () => window.clearTimeout(timeoutId);
  }, [alarmStateLabel, commandFeedback, t]);

  /** Asks what the command needs, or sends it at once when it needs nothing. */
  const beginAlarmStateChange = (nextState: string) => {
    if (!alarmCommandsAvailable) {
      setCommandFeedback(t('security.feedback.controlsUnavailable'));
      return;
    }
    // While it changes state no new command goes, except disarming during the time to leave or to
    // disarm (HA arming, pending) when no command is still waiting (decided in passo 4, phase 3).
    if (isAlarmTransitioning && !(nextState === 'disarmed' && canDisarmWhileCounting)) {
      appendLog(t('security.feedback.changePending'), 'info');
      return;
    }
    if (nextState === resolvedShieldState || authorization.busy) return;
    authorization.request(nextState);
  };

  /** A command: the panic one (triggered) waits for its own confirmation first. */
  const requestAlarmStateChange = (nextState: string) => {
    if (nextState === 'triggered') {
      setDangerActionState(nextState);
      return;
    }
    beginAlarmStateChange(nextState);
  };

  const code = authorization.code;
  return {
    // The state of the alarm, as the shield shows it.
    alarmEntityAvailable,
    alarmCommandsAvailable,
    normalizedLiveAlarmState,
    resolvedShieldState,
    isAlarmTransitioning,
    canDisarmWhileCounting,
    hasActiveArmingDelay,
    delayProgress,
    delayRemainingSeconds,
    alarmStateLabel,
    commandFeedback,
    // The code of the alarm.
    alarmCodeFormat: code.format,
    alarmCodeTypeLabel: code.typeLabel,
    isAlarmCodeNumeric: code.format === 'number',
    storedAlarmCode: code.stored,
    localExtraCode: code.extra,
    // The passkey of this device.
    biometricAvailable: authorization.biometricAvailable,
    biometricAvailabilityResolved: authorization.biometricAvailabilityResolved,
    // A command.
    requestAlarmStateChange,
    beginAlarmStateChange,
    requirementFor: (nextState: string) => authorization.requirementFor(nextState),
    dangerActionState,
    cancelDangerAction: () => setDangerActionState(null),
    confirmDangerAction: () => {
      const target = dangerActionState;
      setDangerActionState(null);
      if (target) beginAlarmStateChange(target);
    },
    // What the command asks: the code sheet (AlarmCodeSheet).
    auth: authorization.auth,
  };
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDevicePowerCopy, type DevicePowerCopyKey } from '../../i18n/devicePowerCopy';
import {
  bindDevicePowerPolicy,
  deleteDevicePowerPolicy,
  draftFromPolicy,
  getDevicePowerState,
  saveDevicePowerPolicy,
  toDevicePowerClientError,
  validatePolicyDraft,
  type DevicePowerCallApi,
  type DevicePowerState,
  type PolicyDraft,
  type PolicyDraftErrors,
  type PolicyRuntimeStatus,
  type PowerPolicy,
} from '../../services/devicePowerClient';
import { getOrCreateDomusClientId } from '../../services/domusClientId';
import type { MockEntityStateMap } from '../../types/ha';

/*
 * The smart charging of this device (Core `domusos/device_power/*`), as DevicePowerSettings has always run it:
 * the policy of this browser's client id, saved in Home Assistant; every change saves itself after a pause;
 * the runtime is read again while the page is open. Only the page around it changed (Usare come pannello).
 */

// The runtime is read again while the page is open; the controllers do not wait for it.
const REFRESH_INTERVAL_MS = 15_000;
// Changes save themselves once the person stops typing for a moment.
const AUTOSAVE_DELAY_MS = 700;
// A confirmation steps aside after a moment; errors stay until the next action.
const CONFIRMATION_MS = 4000;

export const POWER_STATUS_COPY: Record<PolicyRuntimeStatus, DevicePowerCopyKey> = {
  disabled: 'statusDisabled',
  starting: 'statusStarting',
  charging: 'statusCharging',
  waiting: 'statusWaiting',
  battery_unavailable: 'statusBatteryUnavailable',
  switch_unavailable: 'statusSwitchUnavailable',
  error: 'statusError',
};

type FieldError = NonNullable<PolicyDraftErrors[keyof PolicyDraftErrors]> | 'missing';

const FIELD_ERROR_COPY: Record<FieldError, DevicePowerCopyKey> = {
  required: 'errorRequired',
  range: 'errorRange',
  order: 'errorOrder',
  length: 'errorLength',
  domain: 'errorDomain',
  missing: 'errorMissing',
};

/** `automation`: said under the switch; `form`: said in the sheet of the choices. */
export type PowerFeedback = { tone: 'success' | 'error'; text: string; at: 'automation' | 'form' } | null;

export type DevicePowerPolicyOptions = {
  callApi?: DevicePowerCallApi;
  connected: boolean;
  supported: boolean;
  canManage: boolean;
  haStates: MockEntityStateMap;
};

function sameDraft(first: PolicyDraft, second: PolicyDraft) {
  return (Object.keys(first) as (keyof PolicyDraft)[]).every((key) => first[key] === second[key]);
}

export function powerEntityName(states: MockEntityStateMap, entityId: string) {
  const name = states[entityId]?.rawAttributes?.friendly_name;
  return typeof name === 'string' && name.trim() ? name.trim() : entityId;
}

/** The live level, read like the controller does; `fallback` only when the entity is not in view. */
function batteryLevel(states: MockEntityStateMap, entityId: string, fallback: number | null): number | null {
  const raw = entityId ? states[entityId]?.state : undefined;
  if (raw === undefined) return fallback;
  const level = Number(raw);
  return raw.trim() !== '' && Number.isFinite(level) && level >= 0 && level <= 100 ? level : null;
}

function switchOn(states: MockEntityStateMap, entityId: string, fallback: boolean | null): boolean | null {
  const raw = entityId ? states[entityId]?.state : undefined;
  if (raw === undefined) return fallback;
  return raw === 'on' ? true : raw === 'off' ? false : null;
}

export function useDevicePowerPolicy({ callApi, connected, supported, canManage, haStates }: DevicePowerPolicyOptions) {
  const c = useDevicePowerCopy();
  const clientId = useMemo(() => getOrCreateDomusClientId(), []);
  const [state, setState] = useState<DevicePowerState | null>(null);
  const [load, setLoad] = useState<'loading' | 'ready' | 'error' | 'unsupported'>('loading');
  const [draft, setDraft] = useState<PolicyDraft>(() => draftFromPolicy(null));
  const [baseline, setBaseline] = useState<PolicyDraft>(() => draftFromPolicy(null));
  // Switched on before anything was saved: the choices open.
  const [setupOpen, setSetupOpen] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [pending, setPending] = useState<false | 'form' | 'automation'>(false);
  const busy = pending !== false;
  const [feedback, setFeedback] = useState<PowerFeedback>(null);
  // A draft the server refused is not sent again until it changes.
  const refusedDraftRef = useRef<PolicyDraft | null>(null);
  const usable = supported && canManage && connected && Boolean(callApi);

  const bound = state?.policies.find((policy) => clientId !== null && policy.clientId === clientId) ?? null;
  const others = state?.policies.filter((policy) => policy !== bound) ?? [];
  const automationOn = bound ? bound.enabled : setupOpen;
  const dirty = !sameDraft(draft, baseline);
  const validation = validatePolicyDraft(draft);

  // An entity chosen must exist in Home Assistant; the saved one may be away for a while.
  const knownEntity = (entityId: string, savedId: string | undefined) => entityId === savedId || haStates[entityId] !== undefined;
  const fieldErrors: Partial<Record<keyof PolicyDraftErrors, FieldError>> = { ...validation.errors };
  if (!fieldErrors.batteryEntityId && !knownEntity(draft.batteryEntityId, bound?.batteryEntityId)) fieldErrors.batteryEntityId = 'missing';
  if (!fieldErrors.switchEntityId && !knownEntity(draft.switchEntityId, bound?.switchEntityId)) fieldErrors.switchEntityId = 'missing';
  const savable = Boolean(validation.settings) && Object.keys(fieldErrors).length === 0;

  // The draft follows the server while nobody is editing it, and after a save of exactly what it holds.
  const baselineRef = useRef(baseline);
  const adopt = useCallback(
    (next: DevicePowerState, options: { resetDraft?: boolean; sent?: PolicyDraft } = {}) => {
      setState(next);
      const nextBound = next.policies.find((policy) => clientId !== null && policy.clientId === clientId) ?? null;
      const nextBaseline = draftFromPolicy(nextBound);
      const previous = baselineRef.current;
      baselineRef.current = nextBaseline;
      setBaseline(nextBaseline);
      setDraft((current) =>
        options.resetDraft || sameDraft(current, previous) || (options.sent && sameDraft(current, options.sent))
          ? nextBaseline
          : { ...current, enabled: nextBaseline.enabled },
      );
      if (options.resetDraft) setShowErrors(false);
    },
    [clientId],
  );

  const refresh = useCallback(
    async (options: { resetDraft?: boolean; background?: boolean } = {}) => {
      if (!callApi) return;
      try {
        adopt(await getDevicePowerState(callApi), options);
        setLoad('ready');
      } catch (error) {
        const { code } = toDevicePowerClientError(error);
        // A missed periodic read keeps what is shown; the next one tries again.
        if (options.background && code !== 'unsupported') return;
        setLoad(code === 'unsupported' ? 'unsupported' : 'error');
      }
    },
    [adopt, callApi],
  );

  useEffect(() => {
    if (!usable) return undefined;
    void refresh({ resetDraft: true });
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh({ background: true });
    }, REFRESH_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [refresh, usable]);

  const entityOptions = useMemo(() => {
    const battery: string[] = [];
    const switches: string[] = [];
    for (const [entityId, entity] of Object.entries(haStates)) {
      if (entityId.startsWith('switch.')) switches.push(entityId);
      if (!entityId.startsWith('sensor.')) continue;
      const deviceClass = entity.rawAttributes?.device_class;
      const unit = entity.unit ?? entity.rawAttributes?.unit_of_measurement;
      if (deviceClass === 'battery' || unit === '%') battery.push(entityId);
    }
    const byBatteryClass = (first: string, second: string) =>
      Number(haStates[second]?.rawAttributes?.device_class === 'battery') - Number(haStates[first]?.rawAttributes?.device_class === 'battery') ||
      powerEntityName(haStates, first).localeCompare(powerEntityName(haStates, second));
    // The saved entities stay listed even when they no longer look like a battery or are away.
    if (bound && !battery.includes(bound.batteryEntityId)) battery.push(bound.batteryEntityId);
    if (bound && !switches.includes(bound.switchEntityId)) switches.push(bound.switchEntityId);
    return {
      battery: battery.sort(byBatteryClass),
      switches: switches.sort((first, second) => powerEntityName(haStates, first).localeCompare(powerEntityName(haStates, second))),
    };
  }, [bound, haStates]);

  const describeError = (code: string) => (code === 'switch_in_use' ? c('switchInUse') : code === 'client_already_bound' ? c('clientBound') : c('saveError'));

  const run = async (action: () => Promise<void>, at: 'automation' | 'form', onRefused?: () => void) => {
    setPending(at);
    setFeedback(null);
    try {
      await action();
    } catch (error) {
      const { code } = toDevicePowerClientError(error);
      if (code === 'revision_conflict' || code === 'policy_not_found') {
        await refresh({ resetDraft: true });
        setFeedback({ tone: 'error', text: c('conflict'), at });
      } else {
        onRefused?.();
        setFeedback({ tone: 'error', text: describeError(code), at });
      }
    } finally {
      setPending(false);
    }
  };

  /** Saves the choices as they are: creates this device's policy, or changes it. */
  const persist = (sent: PolicyDraft) => {
    const settings = validatePolicyDraft(sent).settings;
    if (!callApi || !settings) return;
    if (!clientId) {
      setFeedback({ tone: 'error', text: c('noClientId'), at: 'form' });
      return;
    }
    const creating = !bound;
    void run(
      async () => {
        const next = await saveDevicePowerPolicy(callApi, { ...settings, enabled: true, clientId }, bound ? { policyId: bound.policyId, revision: bound.revision } : undefined);
        adopt(next, { sent });
        refusedDraftRef.current = null;
        if (creating) {
          setSetupOpen(false);
          setFeedback({ tone: 'success', text: c('automationOn'), at: 'automation' });
        } else {
          setFeedback({ tone: 'success', text: c('autosaved'), at: 'form' });
        }
      },
      'form',
      () => {
        refusedDraftRef.current = sent;
      },
    );
  };

  // Every change saves itself after a short pause; an invalid one shows why instead.
  useEffect(() => {
    if (!usable || !automationOn || !dirty || busy) return undefined;
    if (refusedDraftRef.current && sameDraft(refusedDraftRef.current, draft)) return undefined;
    setShowErrors(false);
    const timer = window.setTimeout(() => {
      if (savable) persist(draft);
      else setShowErrors(true);
    }, AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
    // Only an edit, a save or the switch restart the pause; live states arrive all the time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, baseline, busy, automationOn, usable]);

  useEffect(() => {
    if (feedback?.tone !== 'success') return undefined;
    const timer = window.setTimeout(() => setFeedback((current) => (current === feedback ? null : current)), CONFIRMATION_MS);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  /** The switch: on or off at once for a saved policy; before that it only opens the choices. */
  const setAutomation = (enabled: boolean) => {
    if (!bound) {
      setSetupOpen(enabled);
      setFeedback(null);
      if (!enabled) {
        setDraft(baselineRef.current);
        setShowErrors(false);
        refusedDraftRef.current = null;
      }
      return;
    }
    if (!callApi) return;
    const { policyId, revision, runtime: _runtime, createdAt: _created, updatedAt: _updated, ...settings } = bound;
    void run(async () => {
      adopt(await saveDevicePowerPolicy(callApi, { ...settings, enabled }, { policyId, revision }));
      setFeedback({ tone: 'success', text: c(enabled ? 'automationOn' : 'automationOff'), at: 'automation' });
    }, 'automation');
  };

  const link = (policy: PowerPolicy) => {
    if (!callApi) return;
    if (!clientId) {
      setFeedback({ tone: 'error', text: c('noClientId'), at: 'automation' });
      return;
    }
    void run(async () => {
      adopt(await bindDevicePowerPolicy(callApi, policy, clientId), { resetDraft: true });
      setFeedback({ tone: 'success', text: c('linked'), at: 'automation' });
    }, 'automation');
  };

  /** Removes a policy (asked first by the page); the state of its switch is not changed. */
  const remove = (target: PowerPolicy) => {
    if (!callApi) return;
    void run(async () => {
      adopt(await deleteDevicePowerPolicy(callApi, target), { resetDraft: target === bound });
      if (target === bound) setSetupOpen(false);
      setFeedback({ tone: 'success', text: c('removed'), at: 'automation' });
    }, 'automation');
  };

  // The entities being chosen, so their values show before the first save.
  const batteryId = draft.batteryEntityId || bound?.batteryEntityId || '';
  const switchId = draft.switchEntityId || bound?.switchEntityId || '';
  const level = batteryLevel(haStates, batteryId, bound?.batteryEntityId === batteryId ? bound.runtime.batteryLevel : null);
  const power = switchOn(haStates, switchId, bound?.switchEntityId === switchId ? bound.runtime.switchOn : null);
  const boundPower = bound ? switchOn(haStates, bound.switchEntityId, bound.runtime.switchOn) : null;
  // What the switch means right now, in words: the saved policy, never the choices being made.
  const automationBody = !bound
    ? setupOpen
      ? c('automationPending')
      : c('automationIntro')
    : bound.enabled
      ? c('automationOnBody', { start: bound.startThreshold, stop: bound.stopThreshold })
      : boundPower === true
        ? c('automationOffBodyOn')
        : boundPower === false
          ? c('automationOffBodyOff')
          : c('automationOffBody');
  // An empty field is not an error to point at: the page simply waits for it.
  const errorText = (field: keyof PolicyDraftErrors) => {
    const error = showErrors ? fieldErrors[field] : undefined;
    return error && error !== 'required' ? c(FIELD_ERROR_COPY[error]) : null;
  };

  return {
    c,
    load,
    state,
    usable,
    bound,
    others,
    automationOn,
    draft,
    setDraft,
    dirty,
    pending,
    busy,
    feedback,
    entityOptions,
    level,
    power,
    batteryId,
    switchId,
    automationBody,
    statusLabel: !bound ? c('statusIncomplete') : c(POWER_STATUS_COPY[bound.runtime.status]),
    errorText,
    refresh,
    setAutomation,
    link,
    remove,
  };
}

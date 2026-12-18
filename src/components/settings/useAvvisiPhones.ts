import { useCallback, useEffect, useRef, useState } from 'react';
import { getSelf, testSelf, type ProfileCallApi } from '../../services/profileClient';
import { getSecurityNotificationConfig, type SecurityNotificationCallApi } from '../../services/securityNotificationsClient';

/*
 * Impostazioni › Avvisi e notifiche: the user's own phones (from the profile) and whether the Allarme
 * reaches this user's phone today. The Allarme phone setting is a house setting that only an
 * administrator can read, so for anyone else it stays 'unknown'.
 */

export type AvvisiPhones = { status: 'loading' | 'ready' | 'error'; count: number; name: string | null };
export type AlarmPhone = 'on' | 'off' | 'unknown';
export type AvvisiTestState = 'idle' | 'sending' | 'sent' | 'failed';

export function useAvvisiPhones({ callApi, enabled, isAdmin }: { callApi?: ProfileCallApi; enabled: boolean; isAdmin: boolean }) {
  const [phones, setPhones] = useState<AvvisiPhones>({ status: 'loading', count: 0, name: null });
  const [alarmPhone, setAlarmPhone] = useState<AlarmPhone>('unknown');
  const [test, setTest] = useState<AvvisiTestState>('idle');
  const callApiRef = useRef(callApi);
  callApiRef.current = callApi;
  const active = enabled && Boolean(callApi);

  useEffect(() => {
    const api = callApiRef.current;
    if (!active || !api) return undefined;
    let live = true;
    void (async () => {
      try {
        const snapshot = await getSelf(api);
        if (!live) return;
        const devices = snapshot.profile.personalDevices.filter((device) => device.notificationsEnabled);
        const first = devices[0];
        const liveName = first ? snapshot.liveDevices.find((device) => device.deviceId === first.haDeviceId)?.displayName : null;
        setPhones({ status: 'ready', count: devices.length, name: first ? first.label || liveName || null : null });
        if (!isAdmin) return;
        const config = await getSecurityNotificationConfig(api as SecurityNotificationCallApi);
        if (!live) return;
        const personId = snapshot.owner.personId;
        setAlarmPhone(config.enabled && config.alarmTriggered && personId !== null && config.recipients.includes(personId) ? 'on' : 'off');
      } catch {
        if (live) setPhones((current) => (current.status === 'ready' ? current : { status: 'error', count: 0, name: null }));
      }
    })();
    return () => {
      live = false;
    };
  }, [active, isAdmin]);

  const sendTest = useCallback(async () => {
    const api = callApiRef.current;
    if (!api) return;
    setTest('sending');
    try {
      const result = await testSelf(api);
      const status = result && typeof result === 'object' ? (result as { status?: unknown }).status : null;
      setTest(status === 'delivered' || status === 'partial' ? 'sent' : 'failed');
    } catch {
      setTest('failed');
    }
  }, []);

  return { phones: active ? phones : null, alarmPhone: active ? alarmPhone : 'unknown' as AlarmPhone, test, sendTest };
}

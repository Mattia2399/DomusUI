import React from 'react';
import { BellRing, DoorOpen, ShieldAlert, ShieldCheck, Users } from 'lucide-react';
import { GlassList } from '../../components/ui/GlassList';
import { GlassListRow } from '../../components/ui/GlassListRow';
import { GlassLoader } from '../../components/ui/GlassLoader';
import { GlassSheet } from '../../components/ui/GlassSheet';
import { GlassSkeleton } from '../../components/ui/GlassSkeleton';
import { GlassSwitch } from '../../components/ui/GlassSwitch';
import type { MockEntityStateMap } from '../../types/ha';
import { useI18n } from '../../i18n/I18nProvider';
import { personRecipientCopy } from '../../i18n/personRecipientTranslations';
import { usePersonRecipients } from '../../components/people/usePersonRecipients';
import {
  getSecurityNotificationConfig,
  saveSecurityNotificationConfig,
  testSecurityNotification,
  type SecurityNotificationCallApi,
  type SecurityNotificationConfig,
} from '../../services/securityNotificationsClient';

const PersonRecipientList = React.lazy(() =>
  import('../../components/people/PersonRecipientList').then((module) => ({ default: module.PersonRecipientList })),
);

type Choice = 'enabled' | 'alarmTriggered' | 'alarmStateChanges' | 'doorLeftOpen';
type Busy = Choice | 'recipients' | 'test' | null;
type Feedback = 'sent' | 'partial' | 'failed' | 'saveError' | 'required' | null;
type Patch = Partial<Pick<SecurityNotificationConfig, Choice | 'recipients'>>;

/** What Home Assistant accepts with the alerts on: at least one person and one kind of alert. */
export function canSendSecurityAlerts(config: Pick<SecurityNotificationConfig, 'recipients' | 'alarmTriggered' | 'alarmStateChanges' | 'doorLeftOpen'>) {
  return config.recipients.length > 0 && (config.alarmTriggered || config.alarmStateChanges || config.doorLeftOpen);
}

/**
 * The "Avvisi" section of sicurezza.html. Like Centrale, Sensori and Telecamere every choice is kept at
 * once: each switch and the people are saved to Home Assistant (save_config, with the revision in use);
 * while it saves the switch waits, and if it fails it goes back and says so.
 *
 * Home Assistant turns the alerts on only with a person and a kind of alert. So "Attiva notifiche" can be
 * on only on the screen while they are missing (it opens the people when there is nobody); the choices
 * are kept meanwhile, and the alerts go on by themselves as soon as the pair is complete. With the alerts
 * on, the last person or the last kind of alert cannot be taken away.
 */
export function SecurityNotificationSettings({
  callApi,
  online,
  haStates,
}: {
  callApi?: SecurityNotificationCallApi;
  online: boolean;
  haStates: MockEntityStateMap;
}) {
  const { t, locale } = useI18n();
  const peopleCopy = React.useMemo(() => personRecipientCopy(locale), [locale]);
  const [saved, setSaved] = React.useState<SecurityNotificationConfig | null>(null);
  /** What is being saved: shown while it goes, dropped if it fails. */
  const [sending, setSending] = React.useState<SecurityNotificationConfig | null>(null);
  /** "Attiva notifiche" on the screen only, until a person and a kind of alert are chosen. */
  const [waitingToStart, setWaitingToStart] = React.useState(false);
  const [status, setStatus] = React.useState<'loading' | 'ready' | 'error'>('loading');
  const [busy, setBusy] = React.useState<Busy>(null);
  const [feedback, setFeedback] = React.useState<Feedback>(null);
  const [peopleOpen, setPeopleOpen] = React.useState(false);

  const recipientsApi = React.useCallback(<T,>(message: Record<string, unknown>, options?: { reportError?: boolean; throwOnError?: boolean }): Promise<T | null> =>
    callApi ? callApi(message, options) as Promise<T | null> : Promise.resolve(null), [callApi]);
  const people = usePersonRecipients(callApi ? recipientsApi : undefined);

  const load = React.useCallback(async () => {
    if (!online || !callApi) return;
    setStatus('loading');
    setFeedback(null);
    try {
      setSaved(await getSecurityNotificationConfig(callApi));
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, [callApi, online]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const shown = sending ?? saved;
  const on = Boolean(shown?.enabled) || waitingToStart;

  const send = async (next: SecurityNotificationConfig, what: Exclude<Busy, 'test' | null>) => {
    if (!callApi) return false;
    setBusy(what);
    setSending(next);
    try {
      setSaved(await saveSecurityNotificationConfig(callApi, next));
      return true;
    } catch {
      setFeedback('saveError');
      return false;
    } finally {
      setSending(null);
      setBusy(null);
    }
  };

  const change = async (patch: Patch, what: Exclude<Busy, 'test' | null>) => {
    if (!saved || busy) return;
    setFeedback(null);
    const next = { ...saved, ...patch };

    if (patch.enabled === false) {
      setWaitingToStart(false);
      if (saved.enabled) await send(next, what);
      return;
    }
    if (patch.enabled === true) {
      if (canSendSecurityAlerts(next)) {
        await send(next, what);
        return;
      }
      setWaitingToStart(true);
      if (!next.recipients.length) openPeople();
      return;
    }
    if (canSendSecurityAlerts(next)) {
      // The pair is complete: with the switch on (even only on the screen) the alerts start now.
      if (await send({ ...next, enabled: saved.enabled || waitingToStart }, what)) setWaitingToStart(false);
      return;
    }
    if (saved.enabled) {
      // Home Assistant would refuse it: the choice goes back and the page says why.
      setFeedback('required');
      return;
    }
    await send({ ...next, enabled: false }, what);
  };

  const openPeople = () => {
    setPeopleOpen(true);
    void people.load();
  };

  const test = async () => {
    if (!callApi || !saved?.recipients.length || busy) return;
    setBusy('test');
    setFeedback(null);
    try {
      const result = await testSecurityNotification(callApi);
      setFeedback(result.status === 'delivered' ? 'sent' : result.status === 'partial' ? 'partial' : 'failed');
    } catch {
      setFeedback('failed');
    } finally {
      setBusy(null);
    }
  };

  if (!online || !callApi) {
    return <GlassList caption={t('securityPage.alerts.title')}><GlassListRow title={t('securityPage.alerts.unavailable')} icon={<BellRing size={18} />} iconShape="square" tone="security" /></GlassList>;
  }
  if (status === 'loading') {
    return <GlassList caption={t('securityPage.alerts.title')}><GlassSkeleton shape="rows" label={t('securityPage.alerts.title')} /></GlassList>;
  }
  if (status === 'error' || !saved || !shown) {
    return <GlassList caption={t('securityPage.alerts.title')}>
      <GlassListRow title={t('securityPage.alerts.loadError')} action={{ label: t('securityPage.alerts.retry'), onPress: () => void load() }} />
    </GlassList>;
  }

  const missingPair = (waitingToStart && !canSendSecurityAlerts(shown)) || feedback === 'required';
  const mainNote = feedback === 'saveError' ? t('securityPage.alerts.saveError') : missingPair ? t('securityPage.alerts.required') : null;
  const testNote = feedback === 'sent' || feedback === 'partial' || feedback === 'failed' ? t(`securityPage.alerts.${feedback}`) : null;
  const count = shown.recipients.length;
  const switchRow = (choice: Exclude<Choice, 'enabled'>, title: string, note: string, icon: React.ReactNode) => (
    <GlassListRow
      title={title}
      note={note}
      icon={icon}
      iconShape="square"
      tone="security"
      value={<GlassSwitch checked={shown[choice]} onChange={(value) => void change({ [choice]: value }, choice)} label={title} pending={busy === choice} disabled={Boolean(busy) && busy !== choice} />}
    />
  );

  return (
    <>
      <GlassList
        caption={t('securityPage.alerts.title')}
        footer={mainNote ? <span role="status">{mainNote}</span> : on ? undefined : t('securityPage.alerts.shared')}
      >
        <GlassListRow
          title={t('securityPage.alerts.enabled')}
          note={t('securityPage.alerts.enabledDetail')}
          icon={<BellRing size={18} />}
          iconShape="square"
          tone="security"
          value={<GlassSwitch checked={on} onChange={(enabled) => void change({ enabled }, 'enabled')} label={t('securityPage.alerts.enabled')} pending={busy === 'enabled'} disabled={Boolean(busy) && busy !== 'enabled'} />}
        />
      </GlassList>
      {on ? (
        <>
          <GlassList caption={t('securityPage.alerts.events')}>
            {switchRow('alarmTriggered', t('securityPage.alerts.alarm'), t('securityPage.alerts.alarmDetail'), <ShieldAlert size={18} />)}
            {switchRow('alarmStateChanges', t('securityPage.alerts.stateChanges'), t('securityPage.alerts.stateChangesDetail'), <ShieldCheck size={18} />)}
            {switchRow('doorLeftOpen', t('securityPage.alerts.door'), t('securityPage.alerts.doorDetail'), <DoorOpen size={18} />)}
          </GlassList>
          <GlassList
            ariaLabel={t('securityPage.alerts.recipients')}
            footer={<>{testNote ? <span role="status" className="block">{testNote}</span> : null}{t('securityPage.alerts.shared')}</>}
          >
            <GlassListRow
              title={t('securityPage.alerts.recipients')}
              icon={<Users size={18} />}
              iconShape="square"
              tone="security"
              value={busy === 'recipients' ? <GlassLoader size="sm" /> : count === 0 ? t('securityPage.alerts.recipientsNone') : count === 1 ? peopleCopy('summary.one') : peopleCopy('summary.many', { count })}
              opens
              onPress={openPeople}
            />
            <GlassListRow
              command
              title={t('securityPage.alerts.test')}
              note={saved.recipients.length ? undefined : t('securityPage.alerts.testNeedsPeople')}
              value={busy === 'test' ? <GlassLoader size="sm" /> : undefined}
              disabled={!saved.recipients.length || Boolean(busy)}
              onPress={() => void test()}
            />
          </GlassList>
        </>
      ) : null}

      <GlassSheet
        isOpen={peopleOpen}
        onClose={() => setPeopleOpen(false)}
        title={t('securityPage.alerts.recipients')}
      >
        <div className="space-y-3">
          <p className="text-sm text-[color:var(--ui-text-secondary)]">{t('securityPage.alerts.recipientsDetail')}</p>
          {feedback === 'saveError' || feedback === 'required' ? (
            <p role="status" className="text-sm text-[color:var(--ui-text-secondary)]">{mainNote}</p>
          ) : null}
          <React.Suspense fallback={<GlassSkeleton shape="rows" label={t('securityPage.alerts.recipients')} />}>
            <PersonRecipientList
              value={shown.recipients}
              onChange={(recipients) => void change({ recipients }, 'recipients')}
              states={haStates}
              recipients={people}
              online={online}
              disabled={Boolean(busy)}
              maxRecipients={32}
            />
          </React.Suspense>
        </div>
      </GlassSheet>
    </>
  );
}

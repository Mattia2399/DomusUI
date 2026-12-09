import { useEffect, useRef, useState } from 'react';
import { Home, TriangleAlert, X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import type { HaConnectionStatus } from '../../hooks/useHaLiveConnection';
import type { DashboardRuntimeMode } from '../../security/dashboardAccess';
import {
  disableDomusUiAsDefaultPanel,
  enableDomusUiAsDefaultPanel,
  getHaDefaultPanelState,
  type HaFrontendPreferencesCallApi,
} from '../../services/haFrontendPreferences';
import GlassSwitch from '../ui/GlassSwitch';
import { GlassListRow } from '../ui/GlassListRow';
import './profilePage.css';

type ProfileStartupPanelPreferenceProps = {
  runtimeMode: DashboardRuntimeMode;
  haStatus: HaConnectionStatus;
  haUserId?: string;
  onCallApi?: HaFrontendPreferencesCallApi;
  onNotify?: (type: 'info' | 'warning' | 'alert', message: string) => unknown;
};

export function ProfileStartupPanelPreference({
  runtimeMode,
  haStatus,
  haUserId,
  onCallApi,
  onNotify,
}: ProfileStartupPanelPreferenceProps) {
  const { t } = useI18n();
  const requestVersionRef = useRef(0);
  const [checked, setChecked] = useState(false);
  const [confirmedChecked, setConfirmedChecked] = useState(false);
  const [status, setStatus] = useState<'loading' | 'ready' | 'saving' | 'error'>('loading');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const connected = haStatus === 'connected';
  const available = runtimeMode === 'real' && connected && Boolean(haUserId?.trim()) && Boolean(onCallApi);

  useEffect(() => {
    const requestVersion = ++requestVersionRef.current;
    setFeedback(null);
    if (!available || !onCallApi) {
      setChecked(false);
      setConfirmedChecked(false);
      setStatus('ready');
      return;
    }

    setStatus('loading');
    void getHaDefaultPanelState(onCallApi)
      .then((state) => {
        if (requestVersionRef.current !== requestVersion) return;
        setChecked(state.isDomusUiDefault);
        setConfirmedChecked(state.isDomusUiDefault);
        setStatus('ready');
      })
      .catch(() => {
        if (requestVersionRef.current !== requestVersion) return;
        setStatus('error');
      });
    return () => {
      if (requestVersionRef.current === requestVersion) {
        requestVersionRef.current += 1;
      }
    };
  }, [available, haUserId, onCallApi]);

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 4200);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  if (runtimeMode !== 'real') {
    return null;
  }

  const showFeedback = (type: 'success' | 'error', message: string) => {
    setFeedback({ type, message });
    onNotify?.(type === 'error' ? 'alert' : 'info', message);
  };

  const handleChange = async (nextChecked: boolean) => {
    if (!available || !onCallApi || !haUserId || status === 'saving') return;
    const previousConfirmed = confirmedChecked;
    setChecked(nextChecked);
    setStatus('saving');
    try {
      const result = nextChecked
        ? await enableDomusUiAsDefaultPanel({
            callApi: onCallApi,
            storage: window.localStorage,
            userId: haUserId,
          })
        : await disableDomusUiAsDefaultPanel({
            callApi: onCallApi,
            storage: window.localStorage,
            userId: haUserId,
          });
      setChecked(result.isDomusUiDefault);
      setConfirmedChecked(result.isDomusUiDefault);
      setStatus('ready');
      showFeedback(
        'success',
        nextChecked
          ? t('profile.startup.enabled')
          : result.restoredPanel
            ? t('profile.startup.restored')
            : t('profile.startup.systemDefault'),
      );
    } catch {
      setChecked(previousConfirmed);
      setStatus('ready');
      showFeedback('error', t('profile.startup.saveError'));
    }
  };

  const description = !connected
    ? t('profile.startup.offline')
    : !haUserId || !onCallApi
      ? t('profile.startup.unavailable')
      : status === 'saving'
        ? t('profile.startup.saving')
        : status === 'error'
          ? t('profile.startup.error')
          : t('profile.startup.description');
  const toggle = (
    <GlassSwitch
      checked={checked}
      onChange={handleChange}
      disabled={!available || status === 'error'}
      busy={status === 'saving' || status === 'loading'}
      label={t('profile.startup.toggle')}
      size="compact"
      tone="green"
    />
  );

  return (
    <>
      <GlassListRow
        title={t('profile.overview.startupTitle')}
        note={status === 'ready' && available ? t('profile.overview.startupDetail') : description}
        icon={<Home size={17} />}
        iconShape="square"
        tone="app"
        trailing={toggle}
      />

      {feedback ? (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          aria-live={feedback.type === 'error' ? 'assertive' : 'polite'}
          className={`profile-toast page-glass ${feedback.type === 'error' ? 'is-danger' : 'is-success'}`}
        >
          {feedback.type === 'error' ? <TriangleAlert size={16} aria-hidden="true" /> : <Home size={16} aria-hidden="true" />}
          <p>{feedback.message}</p>
          <button type="button" onClick={() => setFeedback(null)} aria-label={t('profile.startup.dismiss')}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </>
  );
}

export default ProfileStartupPanelPreference;

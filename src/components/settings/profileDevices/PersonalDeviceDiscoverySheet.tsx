import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { RefreshCw, SearchX, Smartphone } from 'lucide-react';
import { GlassLoader } from '../../ui/GlassLoader';
import { useI18n } from '../../../i18n/I18nProvider';
import type { PersonalDevicesFeedback } from '../../../hooks/usePersonalDevices';
import {
  discoverDevices,
  toProfileClientError,
  type DiscoveryCandidate,
  type ProfileCallApi,
  type ProfileErrorCode,
} from '../../../services/profileClient';
import { DISCOVERY_STATUS_LABEL, PROFILE_ERROR_LABEL, sortDiscovery } from '../../../services/profileDevicesModel';
import { GlassConfirmDialog } from '../../ui/GlassConfirmDialog';
import { GlassList } from '../../ui/GlassList';
import { GlassListRow } from '../../ui/GlassListRow';
import { GlassSheet } from '../../ui/GlassSheet';
import { GlassSkeleton } from '../../ui/GlassSkeleton';
import NotYourDeviceHelp from './NotYourDeviceHelp';
import {
  DEVICE_KIND_ICON,
  DISCOVERY_STATUS_VISUAL,
  TONE_CLASS,
} from './deviceVisuals';

type DiscoveryState =
  | { status: 'loading'; devices: DiscoveryCandidate[] }
  | { status: 'ready'; devices: DiscoveryCandidate[] }
  | { status: 'error'; devices: DiscoveryCandidate[]; code: ProfileErrorCode };

/**
 * Lists the Companion App devices Home Assistant ties to the signed-in user
 * and lets them link one after a light confirmation. Discovery is read only;
 * the server checks everything again when the device is added.
 */
export function PersonalDeviceDiscoverySheet({
  isOpen,
  callApi,
  disabled,
  feedback,
  onClose,
  onClaim,
}: {
  isOpen: boolean;
  callApi?: ProfileCallApi;
  disabled: boolean;
  /** The page's latest error, shown here while the sheet covers the page. */
  feedback: PersonalDevicesFeedback | null;
  onClose: () => void;
  onClaim: (haDeviceId: string) => Promise<boolean>;
}) {
  const { locale, t } = useI18n();
  const collator = useMemo(() => new Intl.Collator(locale, { sensitivity: 'base', numeric: true }), [locale]);
  const [state, setState] = useState<DiscoveryState>({ status: 'loading', devices: [] });
  const [confirming, setConfirming] = useState<DiscoveryCandidate | null>(null);
  const [claiming, setClaiming] = useState(false);

  const refresh = useCallback(async () => {
    if (!callApi) return;
    setState((current) => ({ status: 'loading', devices: current.devices }));
    try {
      const result = await discoverDevices(callApi);
      setState({ status: 'ready', devices: result.devices });
    } catch (error) {
      setState((current) => ({ status: 'error', devices: current.devices, code: toProfileClientError(error).code }));
    }
  }, [callApi]);

  useEffect(() => {
    if (!isOpen) return;
    setConfirming(null);
    setState({ status: 'loading', devices: [] });
    void refresh();
  }, [isOpen, refresh]);

  const devices = useMemo(() => sortDiscovery(state.devices, collator), [collator, state.devices]);
  const busy = state.status === 'loading' || claiming;

  const confirm = async () => {
    if (!confirming?.haDeviceId || claiming) return;
    setClaiming(true);
    const added = await onClaim(confirming.haDeviceId);
    setClaiming(false);
    if (added) {
      onClose();
      return;
    }
    setConfirming(null);
    void refresh();
  };

  const confirmName = confirming?.displayName ?? t('profile.devices.unnamed');

  return (
    <GlassSheet
      layout="auto"
      isOpen={isOpen}
      onClose={claiming ? () => undefined : onClose}
      title={t('profile.devices.discovery.title')}
      detail={t('profile.devices.discovery.description')}
    >
      {feedback?.tone === 'error' || feedback?.tone === 'info' ? (
        <p role="status" className="profile-sheet-note is-warning mb-3">
          {t(feedback.key)}
        </p>
      ) : null}

      <div aria-busy={state.status === 'loading' || undefined}>
        {state.status === 'error' ? (
          <p role="alert" className="profile-sheet-note is-danger mb-3">
            {t(PROFILE_ERROR_LABEL[state.code])}
          </p>
        ) : null}

        {state.status === 'loading' && devices.length === 0 ? (
          <GlassSkeleton shape="rows" count={2} label={t('profile.devices.discovery.loading')} />
        ) : devices.length === 0 ? (
          state.status === 'ready' ? (
            <GlassList ariaLabel={t('profile.devices.discovery.title')}>
              <GlassListRow
                title={t('profile.devices.discovery.empty')}
                note={t('profile.devices.discovery.emptyHelp')}
                icon={<SearchX size={17} />}
                iconShape="square"
                tone="tool"
                muted
              />
            </GlassList>
          ) : null
        ) : (
          <GlassList ariaLabel={t('profile.devices.discovery.title')}>
            {devices.map((candidate, index) => {
              const KindIcon = DEVICE_KIND_ICON[candidate.kind];
              const visual = DISCOVERY_STATUS_VISUAL[candidate.status];
              const StatusIcon = visual.icon;
              const name = candidate.displayName ?? t('profile.devices.unnamed');
              return (
                <div
                  key={candidate.haDeviceId ?? `registration-${index}`}
                  data-testid="discovery-device"
                  data-discovery-status={candidate.status}
                  role="group"
                  aria-label={name}
                  className="glass-list-row profile-device-row"
                >
                  <span className="glass-list-row-icon is-square" data-tone="tool" style={{ '--row-tone': 'var(--fn-tool)' } as CSSProperties} aria-hidden="true">
                    <KindIcon size={17} />
                  </span>
                  <span className="glass-list-row-text">
                    <b>{name}</b>
                    <span className={`profile-device-line ${TONE_CLASS[visual.tone]}`}>
                      <StatusIcon size={13} aria-hidden="true" />
                      <span>{t(DISCOVERY_STATUS_LABEL[candidate.status])}</span>
                    </span>
                    {candidate.status === 'ownership_conflict' ? (
                      <span>{t('profile.devices.discovery.conflictHint')}</span>
                    ) : null}
                  </span>
                  {candidate.claimable ? (
                    <button
                      type="button"
                      className="glass-list-row-action"
                      onClick={() => setConfirming(candidate)}
                      disabled={busy || disabled}
                      aria-label={t('profile.devices.discovery.associateAria', { name })}
                    >
                      {t('profile.devices.discovery.associate')}
                    </button>
                  ) : null}
                </div>
              );
            })}
          </GlassList>
        )}
        <GlassList
          ariaLabel={t('profile.devices.discovery.refresh')}
          footer={devices.length > 0 ? <NotYourDeviceHelp /> : undefined}
          className="mt-6"
        >
          <GlassListRow
            title={t('profile.devices.discovery.refresh')}
            icon={state.status === 'loading' ? <GlassLoader size="sm" /> : <RefreshCw size={17} />}
            iconShape="square"
            tone="accent"
            command
            disabled={busy}
            onPress={() => void refresh()}
          />
        </GlassList>
      </div>
      <GlassConfirmDialog
        isOpen={Boolean(confirming)}
        onClose={() => (claiming ? undefined : setConfirming(null))}
        onConfirm={() => void confirm()}
        title={t('profile.devices.discovery.confirmTitle', { name: confirmName })}
        description={t('profile.devices.discovery.description')}
        confirmLabel={t('profile.devices.discovery.confirm')}
        cancelLabel={t('profile.devices.cancel')}
        icon={<Smartphone size={22} />}
        iconTone="accent"
        confirmTone="accent"
        busy={claiming}
        zIndex={330}
      />
    </GlassSheet>
  );
}

export default PersonalDeviceDiscoverySheet;

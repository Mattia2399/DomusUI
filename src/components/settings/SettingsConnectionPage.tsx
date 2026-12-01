import { useEffect, useState } from 'react';
import { Globe, Home, KeyRound, LogIn, MonitorSmartphone } from 'lucide-react';
import type { HaConnectionStatus } from '../../hooks/useHaLiveConnection';
import { useI18n } from '../../i18n/I18nProvider';
import { validateHassUrl } from '../../services/haLive';
import { readHaCoreFacts, type HaCoreConfigCallApi } from '../../services/haCoreConfig';
import { GlassButton } from '../ui/GlassButton';
import { GlassList } from '../ui/GlassList';
import { GlassListRow } from '../ui/GlassListRow';
import { GlassLoader } from '../ui/GlassLoader';
import { GlassPasswordInput } from '../ui/GlassPasswordInput';
import { GlassSheet } from '../ui/GlassSheet';
import { GlassStatusCard } from '../ui/GlassStatusCard';
import { GlassSwitch } from '../ui/GlassSwitch';
import { GlassTextInput } from '../ui/GlassTextInput';

/*
 * Impostazioni › Connessione (impostazioni.html, "conn"): the state of the connection to Home Assistant,
 * how Domus reaches it, and, from a browser outside Home Assistant, its address and the access. Inside
 * the Home Assistant panel the connection comes from Home Assistant; address and token belong to a
 * browser that opens Domus by itself, and are kept in that browser.
 */

export type SettingsConnectionPageProps = {
  haUrl: string;
  onUrlChange: (value: string) => void;
  haToken: string;
  onTokenChange: (value: string) => void;
  haRememberToken: boolean;
  onRememberTokenChange: (value: boolean) => void;
  haStatus: HaConnectionStatus;
  haError: string | null;
  haManagedByParent?: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
  onStartOAuth: () => Promise<void>;
  isOAuthBusy: boolean;
  /** For the version of Home Assistant (get_config: only its version is read). */
  onCallApi?: HaCoreConfigCallApi;
};

type Sheet = { kind: 'address' } | { kind: 'access'; step: 'main' | 'token' };

const hostOf = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url.trim();
  }
};

export function SettingsConnectionPage({
  haUrl,
  onUrlChange,
  haToken,
  onTokenChange,
  haRememberToken,
  onRememberTokenChange,
  haStatus,
  haError,
  haManagedByParent = false,
  onConnect,
  onDisconnect,
  onStartOAuth,
  isOAuthBusy,
  onCallApi,
}: SettingsConnectionPageProps) {
  const { locale, t } = useI18n();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [addressDraft, setAddressDraft] = useState(haUrl);
  const [tokenDraft, setTokenDraft] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [version, setVersion] = useState<string | null>(null);
  const connected = haStatus === 'connected';
  const connecting = haStatus === 'connecting';

  // The version of Home Assistant, only when it says it (get_config); nothing else of its answer is kept.
  useEffect(() => {
    if (!connected) return undefined;
    let active = true;
    void readHaCoreFacts(onCallApi).then((facts) => {
      if (active) setVersion(facts?.version ?? null);
    });
    return () => {
      active = false;
    };
  }, [connected, onCallApi]);

  const address = haManagedByParent
    ? (typeof window !== 'undefined' ? window.location.host : '')
    : haUrl.trim() ? hostOf(haUrl) : '';
  const showOutside = !haManagedByParent || haUrl.trim().length > 0;
  const tokenSaved = haToken.trim().length > 0;

  const urlCheck = addressDraft.trim() ? validateHassUrl(addressDraft) : null;
  const urlError = urlCheck?.ok === false
    ? t(urlCheck.error.includes('obbligatorio')
      ? 'settings.connection.urlRequired'
      : urlCheck.error.includes('completo')
        ? 'settings.connection.urlComplete'
        : urlCheck.error.includes('http o https')
          ? 'settings.connection.urlProtocol'
          : urlCheck.error.includes('credenziali')
            ? 'settings.connection.urlCredentials'
            : urlCheck.error.includes('query')
              ? 'settings.connection.urlQuery'
              : 'settings.connection.urlHttps')
    : null;
  const urlWarning = urlCheck?.ok && urlCheck.warning ? t('settings.connection.localHttpWarning') : null;
  const errorText = actionError ?? (haError ? (locale === 'it' ? haError : t('settings.connection.operationFailed')) : null);

  const open = (next: Sheet) => {
    setActionError(null);
    setAddressDraft(haUrl);
    setTokenDraft('');
    setSheet(next);
  };
  const startOAuth = async () => {
    setActionError(null);
    try {
      await onStartOAuth();
    } catch (error) {
      setActionError(locale === 'it' && error instanceof Error && error.message ? error.message : t('settings.connection.operationFailed'));
    }
  };
  const clearToken = () => {
    setTokenDraft('');
    onTokenChange('');
    onRememberTokenChange(false);
  };
  // As before: the token goes to the connection while it is written, so "Collega" uses it at once.
  const typeToken = (value: string) => {
    setTokenDraft(value);
    onTokenChange(value.trim());
  };

  const noteParts = [address, version ? t('settings.ha.conn.version', { version }) : null].filter(Boolean).join(' · ');
  const errorLine = errorText ? <p role="alert" className="glass-list-footer !text-[color:var(--ui-danger)]">{errorText}</p> : null;

  return (
    <div className="flex flex-col gap-[22px]" data-testid="settings-connection">
      <GlassStatusCard
        tone={connected ? 'ok' : connecting ? 'wait' : 'off'}
        title={connected ? t('settings.ha.conn.connected') : connecting ? t('settings.ha.conn.connecting') : t('settings.ha.conn.notConnected')}
        note={noteParts || undefined}
      />

      <GlassList caption={t('settings.ha.conn.how')} ariaLabel={t('settings.ha.conn.how')}>
        <GlassListRow
          title={haManagedByParent ? t('settings.ha.conn.inside') : t('settings.ha.conn.browser')}
          note={haManagedByParent ? t('settings.ha.conn.insideNote') : t('settings.ha.conn.browserNote')}
          icon={haManagedByParent ? <Home size={17} /> : <MonitorSmartphone size={17} />}
          iconShape="square"
          tone="accent"
        />
      </GlassList>

      {showOutside ? (
        <GlassList
          caption={t('settings.ha.conn.outside')}
          ariaLabel={t('settings.ha.conn.outside')}
          footer={haManagedByParent ? `${t('settings.ha.conn.insideReadOnly')} ${t('settings.ha.conn.thisBrowser')}` : t('settings.ha.conn.thisBrowser')}
        >
          <GlassListRow
            title={t('settings.ha.conn.address')}
            icon={<Globe size={17} />}
            iconShape="square"
            tone="casa"
            value={haUrl.trim() ? hostOf(haUrl) : t('settings.ha.conn.addressMissing')}
            opens={!haManagedByParent}
            onPress={haManagedByParent ? undefined : () => open({ kind: 'address' })}
          />
          <GlassListRow
            title={t('settings.ha.conn.access')}
            icon={<KeyRound size={17} />}
            iconShape="square"
            tone="tool"
            value={connected ? t('settings.ha.conn.connected') : tokenSaved ? t('settings.ha.conn.accessSaved') : t('settings.ha.conn.accessMissing')}
            opens={!haManagedByParent}
            onPress={haManagedByParent ? undefined : () => open({ kind: 'access', step: 'main' })}
          />
        </GlassList>
      ) : null}
      {!sheet ? errorLine : null}

      <GlassSheet
        isOpen={sheet !== null}
        onClose={() => setSheet(null)}
        title={sheet?.kind === 'address' ? t('settings.ha.conn.address') : t('settings.ha.conn.access')}
      >
        <div className="flex flex-col gap-[22px]">
          {sheet?.kind === 'address' ? (
            <>
              <GlassList
                caption={t('settings.ha.conn.addressLabel')}
                ariaLabel={t('settings.ha.conn.addressLabel')}
                footer={urlError ?? urlWarning ?? t('settings.ha.conn.thisBrowser')}
              >
                <div className="px-4 py-3">
                  <GlassTextInput
                    label={t('settings.ha.conn.addressLabel')}
                    value={addressDraft}
                    placeholder="http://homeassistant.local:8123"
                    clearLabel={t('settings.ha.conn.addressClear')}
                    describeProblem={() => ''}
                    onInput={setAddressDraft}
                    onCommit={setAddressDraft}
                  />
                </div>
              </GlassList>
              <GlassButton
                variant="pill"
                size="compact"
                disabled={Boolean(urlError) || addressDraft.trim() === haUrl.trim()}
                onClick={() => {
                  onUrlChange(addressDraft.trim());
                  setSheet(null);
                }}
              >
                {t('settings.ha.conn.save')}
              </GlassButton>
            </>
          ) : null}

          {sheet?.kind === 'access' && sheet.step === 'main' ? (
            <>
              <GlassList ariaLabel={t('settings.ha.conn.access')} footer={!haUrl.trim() ? t('settings.ha.conn.needsAddress') : undefined}>
                <GlassListRow
                  command
                  title={t('settings.ha.conn.oauth')}
                  note={t('settings.ha.conn.oauthNote')}
                  icon={<LogIn size={17} />}
                  iconShape="square"
                  tone="accent"
                  value={isOAuthBusy ? <GlassLoader size="sm" /> : undefined}
                  disabled={!haUrl.trim() || isOAuthBusy}
                  onPress={() => void startOAuth()}
                />
                <GlassListRow
                  title={t('settings.ha.conn.useToken')}
                  note={t('settings.ha.conn.useTokenNote')}
                  icon={<KeyRound size={17} />}
                  iconShape="square"
                  opens
                  onPress={() => setSheet({ kind: 'access', step: 'token' })}
                />
              </GlassList>
              {connected ? (
                <GlassList ariaLabel={t('settings.ha.conn.disconnect')}>
                  <GlassListRow command className="is-danger" title={t('settings.ha.conn.disconnect')} onPress={onDisconnect} />
                </GlassList>
              ) : null}
              {errorLine}
            </>
          ) : null}

          {sheet?.kind === 'access' && sheet.step === 'token' ? (
            <>
              <GlassList caption={t('settings.ha.conn.token')} ariaLabel={t('settings.ha.conn.token')} footer={t('settings.connection.tokenSecurityNote')}>
                <div className="px-4 py-3">
                  <GlassPasswordInput
                    label={t('settings.ha.conn.token')}
                    value={tokenDraft}
                    placeholder={tokenSaved ? t('settings.connection.tokenSavedPlaceholder') : t('settings.connection.tokenPlaceholder')}
                    clearLabel={t('settings.ha.conn.tokenClear')}
                    showLabel={t('settings.connection.showToken')}
                    hideLabel={t('settings.connection.hideToken')}
                    describeProblem={() => ''}
                    onInput={typeToken}
                    onCommit={typeToken}
                  />
                </div>
                <GlassListRow
                  title={t('settings.connection.rememberToken')}
                  note={t('settings.connection.rememberTokenDescription')}
                  value={<GlassSwitch checked={haRememberToken} label={t('settings.connection.rememberToken')} onChange={onRememberTokenChange} />}
                />
                {tokenSaved ? <GlassListRow command className="is-danger" title={t('settings.connection.clear')} onPress={clearToken} /> : null}
              </GlassList>
              {errorLine}
              <div className="flex gap-2">
                <GlassButton variant="pill" size="compact" className="is-quiet flex-1" onClick={() => setSheet({ kind: 'access', step: 'main' })}>
                  {t('settings.ha.conn.back')}
                </GlassButton>
                {connected ? (
                  <GlassButton variant="pill" size="compact" className="flex-1" onClick={onDisconnect}>{t('settings.ha.conn.disconnect')}</GlassButton>
                ) : (
                  <GlassButton
                    variant="pill"
                    size="compact"
                    className="flex-1"
                    pending={connecting}
                    disabled={!haUrl.trim() || (!tokenDraft.trim() && !tokenSaved) || connecting}
                    onClick={onConnect}
                  >
                    {connecting ? <GlassLoader size="sm" /> : null}
                    {t('settings.ha.conn.connect')}
                  </GlassButton>
                )}
              </div>
            </>
          ) : null}
        </div>
      </GlassSheet>
    </div>
  );
}

export default SettingsConnectionPage;

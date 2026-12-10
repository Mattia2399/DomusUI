import React, { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { GlassSheet } from '../components/ui/GlassSheet';
import { useI18n } from '../i18n/I18nProvider';
import { useDeviceAuth, type AuthUserContext } from '../hooks/useDeviceAuth';
import { useDashboardSecurity, type DashboardCapability } from './dashboardAccess';

export type SensitiveActionKind =
  | 'view_security_codes'
  | 'save_security_codes'
  | 'restore_backup'
  | 'reset_dashboard'
  | 'reset_function'
  | 'restart_home_assistant';

export type SensitiveActionRequest = {
  action: SensitiveActionKind;
  capability: DashboardCapability;
  title: string;
  description: string;
  confirmationPhrase?: string;
  /**
   * The caller already showed its own confirmation sheet (Ricomincia da zero): ask only for
   * Face ID or the fingerprint when enrolled, never a second sheet with the same question.
   */
  confirmedByCaller?: boolean;
};

type SensitiveActionGateValue = {
  isUnlocked: boolean;
  authorize: (request: SensitiveActionRequest) => Promise<boolean>;
  lock: () => void;
};

type PendingConfirmation = SensitiveActionRequest & {
  resolve: (allowed: boolean) => void;
};

const SensitiveActionGateContext = createContext<SensitiveActionGateValue>({
  isUnlocked: false,
  authorize: async () => false,
  lock: () => undefined,
});

export function SensitiveActionGateProvider({
  user,
  children,
}: {
  user?: Partial<AuthUserContext>;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const phraseId = React.useId();
  const security = useDashboardSecurity();
  const deviceAuth = useDeviceAuth(user);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [pending, setPending] = useState<PendingConfirmation | null>(null);
  const [phraseInput, setPhraseInput] = useState('');
  const [isConfirming, setIsConfirming] = useState(false);
  const pendingRef = useRef<PendingConfirmation | null>(null);

  const settlePending = useCallback((allowed: boolean) => {
    const current = pendingRef.current;
    pendingRef.current = null;
    setPending(null);
    setPhraseInput('');
    setIsConfirming(false);
    if (allowed) {
      setIsUnlocked(true);
    }
    current?.resolve(allowed);
  }, []);

  const lock = useCallback(() => {
    setIsUnlocked(false);
    settlePending(false);
  }, [settlePending]);

  useEffect(() => {
    lock();
  }, [lock, security.runtimeMode, security.user?.id]);

  const authorize = useCallback(
    async (request: SensitiveActionRequest) => {
      if (!security.can(request.capability)) {
        return false;
      }
      const isCodeSessionAction = request.action === 'view_security_codes' || request.action === 'save_security_codes';
      if (isCodeSessionAction && isUnlocked) {
        return true;
      }
      if (pendingRef.current) {
        return false;
      }
      if (request.confirmedByCaller) {
        const biometric = await deviceAuth.isBiometricAvailable();
        return biometric && deviceAuth.isEnrolled ? deviceAuth.authenticate(request.title) : true;
      }

      if (!isCodeSessionAction) {
        return new Promise<boolean>((resolve) => {
          const nextPending = { ...request, resolve };
          pendingRef.current = nextPending;
          setPending(nextPending);
          setPhraseInput('');
        });
      }

      const biometricAvailable = await deviceAuth.isBiometricAvailable();
      if (biometricAvailable && deviceAuth.isEnrolled) {
        const verified = await deviceAuth.authenticate(request.title);
        if (verified) setIsUnlocked(true);
        return verified;
      }

      return new Promise<boolean>((resolve) => {
        const nextPending = { ...request, resolve };
        pendingRef.current = nextPending;
        setPending(nextPending);
        setPhraseInput('');
      });
    },
    [deviceAuth, isUnlocked, security],
  );

  const expectedPhrase = pending?.confirmationPhrase ?? '';
  const canConfirm = expectedPhrase.length === 0 || phraseInput.trim() === expectedPhrase;
  const confirmPending = useCallback(async () => {
    if (!pendingRef.current || !canConfirm || isConfirming) return;
    setIsConfirming(true);
    const current = pendingRef.current;
    const biometricAvailable = await deviceAuth.isBiometricAvailable();
    if (biometricAvailable && deviceAuth.isEnrolled) {
      const verified = await deviceAuth.authenticate(current.title);
      if (!verified) {
        settlePending(false);
        return;
      }
    }
    settlePending(true);
  }, [canConfirm, deviceAuth, isConfirming, settlePending]);

  return (
    <SensitiveActionGateContext.Provider value={{ isUnlocked, authorize, lock }}>
      {children}
      {/* A sheet as the others of the app: the summary of what happens, the phrase when it is asked, and Conferma. */}
      <GlassSheet
        layout="auto"
        host="open"
        isOpen={Boolean(pending)}
        onClose={() => settlePending(false)}
        title={pending?.title ?? t('sensitive.title')}
        closeLabel={t('sensitive.cancel')}
        zIndex={285}
        action={{
          label: isConfirming ? t('sensitive.checking') : t('sensitive.confirm'),
          onPress: () => { void confirmPending(); },
          disabled: !canConfirm || isConfirming,
        }}
        note={t('sensitive.note')}
      >
        {pending?.description ? (
          <p className="text-[15px] leading-6 text-[color:var(--ui-text-secondary)]">{pending.description}</p>
        ) : null}
        {expectedPhrase ? (
          <div className="mt-4">
            <label htmlFor={phraseId} className="block text-[13px] font-semibold text-[color:var(--ui-text-secondary)]">
              {t('sensitive.phrase', { phrase: expectedPhrase })}
            </label>
            <input
              id={phraseId}
              value={phraseInput}
              onChange={(event) => setPhraseInput(event.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className="ui-input mt-1.5 w-full rounded-xl px-3 py-2.5 text-[15px]"
            />
          </div>
        ) : null}
      </GlassSheet>
    </SensitiveActionGateContext.Provider>
  );
}

export function useSensitiveActionGate() {
  return useContext(SensitiveActionGateContext);
}

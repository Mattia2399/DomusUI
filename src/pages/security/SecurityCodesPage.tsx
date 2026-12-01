import { useId, useState } from 'react';
import { KeyRound, LockKeyhole, ShieldCheck } from 'lucide-react';
import { useDeviceAuth, type AuthUserContext } from '../../hooks/useDeviceAuth';
import { useI18n } from '../../i18n/I18nProvider';
import { setWidgetSecrets, setWidgetSecretsRemembered, useWidgetSecrets } from '../../services/widgetSecrets';
import type { MockEntityStateMap } from '../../types/ha';
import { GlassButton } from '../../components/ui/GlassButton';
import { GlassList } from '../../components/ui/GlassList';
import { GlassListRow } from '../../components/ui/GlassListRow';
import { GlassSheet } from '../../components/ui/GlassSheet';
import GlassToggle from '../../components/ui/GlassToggle';

export type SecurityAlarmCard = {
  widgetId: string;
  entityId: string;
  requireDeviceConfirmation: boolean;
};

function friendlyName(states: MockEntityStateMap, entityId: string) {
  const name = states[entityId]?.rawAttributes?.friendly_name;
  return typeof name === 'string' && name.trim() ? name.trim() : entityId;
}

function AlarmCardRow({ card, name, onOpen }: { card: SecurityAlarmCard; name: string; onOpen: () => void }) {
  const { t } = useI18n();
  const secrets = useWidgetSecrets(card.widgetId);
  const parts = [
    secrets.values.alarmUnlockCode?.trim() ? t('settings.securityPage.pinSaved') : '',
    secrets.values.alarmLocalExtraCode?.trim() ? t('settings.securityPage.extraCode') : '',
    card.requireDeviceConfirmation ? t('settings.securityPage.deviceConfirmation') : '',
  ].filter(Boolean);
  const summary = parts.length ? parts.join(' · ') : t('settings.securityPage.unprotected');
  return (
    <GlassListRow
      title={name}
      note={summary.charAt(0).toUpperCase() + summary.slice(1)}
      icon={<LockKeyhole size={18} />}
      iconShape="square"
      tone="security"
      opens
      onPress={onOpen}
    />
  );
}

function AlarmCodesSheet({ card, name, onClose }: { card: SecurityAlarmCard | null; name: string; onClose: () => void }) {
  const { t } = useI18n();
  const fieldId = useId();
  const secrets = useWidgetSecrets(card?.widgetId);
  const [draft, setDraft] = useState<{ pin: string; extra: string; remember: boolean } | null>(null);
  const current = draft ?? {
    pin: secrets.values.alarmUnlockCode ?? '',
    extra: secrets.values.alarmLocalExtraCode ?? '',
    remember: secrets.rememberOnDevice,
  };
  const close = () => {
    setDraft(null);
    onClose();
  };
  const save = () => {
    if (!card) return;
    setWidgetSecretsRemembered(card.widgetId, current.remember);
    setWidgetSecrets(card.widgetId, {
      alarmUnlockCode: current.pin.trim().slice(0, 24),
      alarmLocalExtraCode: current.extra.trim().slice(0, 12),
    });
    close();
  };
  const forget = () => {
    if (!card) return;
    setWidgetSecrets(card.widgetId, { alarmUnlockCode: '', alarmLocalExtraCode: '' });
    setWidgetSecretsRemembered(card.widgetId, false);
    close();
  };

  return (
    <GlassSheet isOpen={card !== null} onClose={close} title={name} action={{ label: t('settings.securityPage.save'), onPress: save }}>
      {card ? (
        <div className="space-y-4">
          <div>
            <label htmlFor={`${fieldId}-pin`} className="mb-1.5 block text-xs font-semibold text-[color:var(--ui-text-secondary)]">
              {t('settings.securityPage.pinLabel')}
            </label>
            <input
              id={`${fieldId}-pin`}
              type="password"
              autoComplete="off"
              aria-describedby={`${fieldId}-pin-hint`}
              className="ui-input min-h-11 w-full min-w-0 rounded-xl px-3 py-2 text-sm"
              value={current.pin}
              maxLength={24}
              onChange={(event) => setDraft({ ...current, pin: event.target.value })}
            />
            <p id={`${fieldId}-pin-hint`} className="mt-1 text-xs text-[color:var(--ui-text-tertiary)]">{t('settings.securityPage.pinHint')}</p>
          </div>
          <div>
            <label htmlFor={`${fieldId}-extra`} className="mb-1.5 block text-xs font-semibold text-[color:var(--ui-text-secondary)]">
              {t('settings.securityPage.extraLabel')}
            </label>
            <input
              id={`${fieldId}-extra`}
              type="password"
              autoComplete="off"
              aria-describedby={`${fieldId}-extra-hint`}
              className="ui-input min-h-11 w-full min-w-0 rounded-xl px-3 py-2 text-sm"
              value={current.extra}
              maxLength={12}
              onChange={(event) => setDraft({ ...current, extra: event.target.value })}
            />
            <p id={`${fieldId}-extra-hint`} className="mt-1 text-xs text-[color:var(--ui-text-tertiary)]">{t('settings.securityPage.extraHint')}</p>
          </div>
          <div className="glass-list-row">
            <span className="glass-list-row-text">
              <b>{t('settings.securityPage.remember')}</b>
              <span>{t('settings.securityPage.rememberHint')}</span>
            </span>
            <GlassToggle
              size="compact"
              checked={current.remember}
              onChange={(value) => setDraft({ ...current, remember: value })}
              label={t('settings.securityPage.remember')}
            />
          </div>
          <GlassListRow
            title={card.requireDeviceConfirmation ? t('settings.securityPage.confirmationOn') : t('settings.securityPage.confirmationOff')}
            note={t('settings.securityPage.confirmationHint')}
          />
          {secrets.values.alarmUnlockCode || secrets.values.alarmLocalExtraCode ? (
            <GlassButton variant="text" onClick={forget} className="text-[color:var(--ui-danger)]">
              {t('settings.securityPage.forget')}
            </GlassButton>
          ) : null}
        </div>
      ) : null}
    </GlassSheet>
  );
}

export function SecurityCodesPage({
  haStates,
  alarmCards = [],
  deviceAuthUser,
  onOpenProfileSecurity,
}: {
  haStates: MockEntityStateMap;
  alarmCards?: SecurityAlarmCard[];
  deviceAuthUser?: Partial<AuthUserContext> | null;
  onOpenProfileSecurity: () => void;
}) {
  const { t } = useI18n();
  const deviceAuth = useDeviceAuth(deviceAuthUser ?? undefined);
  const [editingCard, setEditingCard] = useState<SecurityAlarmCard | null>(null);
  return (
    <>
      <GlassList caption={t('settings.securityPage.group.alarms')} ariaLabel={t('settings.securityPage.group.alarms')} footer={alarmCards.length ? t('settings.securityPage.thisDevice') : undefined}>
        {alarmCards.length ? alarmCards.map((card) => (
          <AlarmCardRow
            key={card.widgetId}
            card={card}
            name={friendlyName(haStates, card.entityId)}
            onOpen={() => setEditingCard(card)}
          />
        )) : (
          <GlassListRow
            title={t('settings.securityPage.noAlarmCards')}
            note={t('settings.securityPage.noAlarmCardsHint')}
            icon={<LockKeyhole size={18} />}
            iconShape="square"
            tone="security"
          />
        )}
      </GlassList>
      <GlassList caption={t('settings.securityPage.group.confirmations')} ariaLabel={t('settings.securityPage.group.confirmations')} footer={t('settings.securityPage.sensitiveHint')}>
        <GlassListRow
          title={t('settings.securityPage.sensitive')}
          note={deviceAuth.isEnrolled ? t('settings.securityPage.sensitiveOn') : t('settings.securityPage.sensitiveOff')}
          value={deviceAuth.isEnrolled ? t('settings.securityPage.active') : undefined}
          icon={deviceAuth.isEnrolled ? <ShieldCheck size={18} /> : <KeyRound size={18} />}
          iconShape="square"
          tone="security"
          opens
          onPress={onOpenProfileSecurity}
        />
      </GlassList>
      <AlarmCodesSheet
        key={editingCard?.widgetId ?? 'none'}
        card={editingCard}
        name={editingCard ? friendlyName(haStates, editingCard.entityId) : ''}
        onClose={() => setEditingCard(null)}
      />
    </>
  );
}

export default SecurityCodesPage;

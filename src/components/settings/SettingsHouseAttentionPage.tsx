import { useState, type ReactNode } from 'react';
import { BatteryLow, BellRing, DoorOpen, Droplets, EyeOff, Gauge, LockKeyhole, Send, ShieldAlert, Smartphone, WifiOff, Wrench } from 'lucide-react';
import { GlassList } from '../ui/GlassList';
import { GlassListRow, type GlassListTone } from '../ui/GlassListRow';
import { GlassSheet } from '../ui/GlassSheet';
import { GlassSwitch } from '../ui/GlassSwitch';
import { useI18n } from '../../i18n/I18nProvider';
import type { HomeAttentionCategory } from '../homeAttention/homeAttentionEngine';
import type { HomeAttentionPreferences } from '../homeAttention/homeAttentionPreferences';
import type { DashboardRuntimeMode } from '../../security/dashboardAccess';
import type { AlarmPhone, AvvisiPhones, AvvisiTestState } from './useAvvisiPhones';

/*
 * Impostazioni › Avvisi e notifiche (sezioni/avvisi-impostazioni.html, variant A «scelta nel foglio»).
 * One row per kind of alert says where it arrives; the row opens a sheet with «Dove arriva» and, for
 * batteries and doors, the threshold. The in-app choice is saved in the signed-in user's profile.
 * Only the Allarme reaches the phone today (Sicurezza › Avvisi, a house setting); the other kinds say
 * «In arrivo» until their checks move into the Home Assistant component.
 */

const BATTERY_VALUES = [10, 15, 20, 25, 30] as const;
const OPENING_VALUES = [5, 10, 15, 30, 60] as const;

type Translate = ReturnType<typeof useI18n>['t'];
const minutesLabel = (minutes: number, t: Translate) =>
  minutes === 60 ? t('settings.house.attention.hour') : t('settings.house.attention.minutes', { count: minutes });
const percentLabel = (value: number, t: Translate) => t('settings.house.attention.percent', { count: value });

export type SettingsHouseAttentionPageProps = {
  preferences: HomeAttentionPreferences;
  onChange: (next: HomeAttentionPreferences | ((current: HomeAttentionPreferences) => HomeAttentionPreferences)) => void;
  onReset: () => void;
  suppressedCount?: number;
  onClearSuppressions?: () => void;
  runtimeMode?: DashboardRuntimeMode;
  status?: 'loading' | 'ready' | 'saving' | 'error';
  error?: string | null;
  onRetry?: () => void;
  legacyAvailable?: boolean;
  onImportLegacy?: () => void;
  /** The user's own phones; absent in the Demo. */
  phones?: AvvisiPhones | null;
  onOpenPhones?: () => void;
  test?: AvvisiTestState;
  onTest?: () => void;
  /** Whether the Allarme reaches this user's phone; only an administrator can know. */
  alarmPhone?: AlarmPhone;
  /** Administrators open Sicurezza › Avvisi to change the Allarme phone setting. */
  onOpenAlarmPhone?: () => void;
};

type Kind = { id: HomeAttentionCategory; title: string; note: string; icon: ReactNode; tone?: GlassListTone };

export function SettingsHouseAttentionPage({ preferences, onChange, onReset, suppressedCount = 0, onClearSuppressions,
  runtimeMode = 'real', status = 'ready', error, onRetry, legacyAvailable = false, onImportLegacy,
  phones, onOpenPhones, test = 'idle', onTest, alarmPhone = 'unknown', onOpenAlarmPhone,
}: SettingsHouseAttentionPageProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState<HomeAttentionCategory | null>(null);
  const on = preferences.enabled;
  const device = t(runtimeMode === 'demo' ? 'attention.preferences.demo' : 'attention.preferences.account');
  const disabled = status !== 'ready';

  const kinds: Kind[] = [
    { id: 'safety', title: t('settings.avvisi.kind.safety'), note: t('settings.attention.category.safety.description'), icon: <ShieldAlert size={17} />, tone: 'danger' },
    { id: 'security', title: t('settings.avvisi.kind.security'), note: t('settings.attention.category.security.description'), icon: <LockKeyhole size={17} />, tone: 'security' },
    { id: 'opening', title: t('settings.avvisi.kind.opening'), note: t('settings.house.attention.openingNote', { value: minutesLabel(preferences.openingWarningMinutes, t) }), icon: <DoorOpen size={17} />, tone: 'warning' },
    { id: 'availability', title: t('settings.avvisi.kind.availability'), note: t('settings.attention.category.availability.description'), icon: <WifiOff size={17} /> },
    { id: 'battery', title: t('settings.avvisi.kind.battery'), note: t('settings.house.attention.batteryNote', { value: percentLabel(preferences.batteryWarningThreshold, t) }), icon: <BatteryLow size={17} />, tone: 'energy' },
    { id: 'irrigation', title: t('settings.avvisi.kind.irrigation'), note: t('settings.avvisi.kind.irrigation.note'), icon: <Droplets size={17} />, tone: 'irrigation' },
    { id: 'energy', title: t('settings.avvisi.kind.energy'), note: t('settings.house.attention.energyNote'), icon: <Gauge size={17} />, tone: 'energy' },
    { id: 'configuration', title: t('settings.avvisi.kind.configuration'), note: t('settings.attention.category.configuration.description'), icon: <Wrench size={17} />, tone: 'tool' },
  ];

  const appOn = (id: HomeAttentionCategory) => on && preferences.categories[id];
  const phoneOn = (id: HomeAttentionCategory) => id === 'security' && alarmPhone === 'on';
  const whereLabel = (id: HomeAttentionCategory) => {
    if (phoneOn(id)) return t(appOn(id) ? 'settings.avvisi.where.both' : 'settings.avvisi.where.phoneOnly');
    if (!appOn(id)) return t('settings.avvisi.where.never');
    return t(id === 'security' && alarmPhone === 'unknown' ? 'settings.avvisi.where.inApp' : 'settings.avvisi.where.app');
  };
  const setApp = (id: HomeAttentionCategory, checked: boolean) =>
    onChange((current) => ({ ...current, enabled: checked ? true : current.enabled, categories: { ...current.categories, [id]: checked } }));

  const kind = kinds.find((item) => item.id === open) ?? null;
  const phonesNote = !phones ? null
    : phones.status === 'loading' ? t('settings.avvisi.phonesLoading')
      : phones.count === 0 ? t('settings.avvisi.phonesNone')
        : phones.count === 1 || !phones.name ? phones.name ?? t('settings.avvisi.phonesCount', { count: phones.count })
          : t('settings.avvisi.phonesMore', { name: phones.name, count: phones.count - 1 });
  const hasPhone = Boolean(phones && phones.status === 'ready' && phones.count > 0);
  const testNote = !hasPhone ? t('settings.avvisi.testNeedsPhone')
    : test === 'sending' ? t('settings.avvisi.testSending')
      : test === 'sent' ? t('settings.avvisi.testSent')
        : test === 'failed' ? t('settings.avvisi.testFailed') : t('settings.avvisi.testNote');

  return (
    <div className="flex flex-col gap-[22px]" data-testid="settings-attention">
      {status !== 'ready' || error ? (
        <div role={error ? 'alert' : 'status'}>
          <GlassList ariaLabel={t('attention.preferences.sync')}>
            <GlassListRow
              title={t(status === 'saving' ? 'attention.preferences.saving' : error ? 'attention.preferences.failed' : 'attention.preferences.loading')}
              note={error ? t(error === 'revision_conflict' ? 'attention.preferences.conflict' : 'attention.preferences.retryNote') : undefined}
              action={error && onRetry ? { label: t('attention.preferences.retry'), onPress: onRetry } : undefined}
            />
          </GlassList>
        </div>
      ) : null}
      {legacyAvailable && onImportLegacy ? (
        <GlassList ariaLabel={t('attention.preferences.import')}>
          <GlassListRow title={t('attention.preferences.import')} note={t('attention.preferences.importNote')}
            disabled={disabled} action={{ label: t('attention.preferences.importAction'), onPress: onImportLegacy }} />
        </GlassList>
      ) : null}

      <GlassList ariaLabel={t('settings.attention.show')} footer={on ? t('settings.attention.showDescription') : t('settings.attention.disabledDescription')}>
        <GlassListRow
          title={t('settings.avvisi.showInApp')}
          icon={<BellRing size={17} />}
          iconShape="square"
          tone="accent"
          value={<GlassSwitch disabled={disabled} checked={on} label={t('settings.avvisi.showInApp')} onChange={(enabled) => onChange((current) => ({ ...current, enabled }))} />}
        />
        {phones ? (
          <GlassListRow
            title={t('settings.avvisi.phones')}
            note={phonesNote}
            icon={<Smartphone size={17} />}
            iconShape="square"
            value={phones.status === 'ready' ? (phones.count > 0 ? String(phones.count) : t('settings.avvisi.phonesConnect')) : undefined}
            opens
            onPress={onOpenPhones}
          />
        ) : null}
        {phones && onTest ? (
          <GlassListRow
            title={t('settings.avvisi.test')}
            note={testNote}
            icon={<Send size={17} />}
            iconShape="square"
            tone="casa"
            disabled={!hasPhone || test === 'sending'}
            onPress={onTest}
          />
        ) : null}
      </GlassList>

      <GlassList caption={t('settings.avvisi.kinds')} ariaLabel={t('settings.avvisi.kinds')} footer={t('settings.avvisi.kindsFooter')}>
        {kinds.map((item) => (
          <GlassListRow
            key={item.id}
            title={item.title}
            note={item.note}
            icon={item.icon}
            iconShape="square"
            tone={item.tone}
            value={whereLabel(item.id)}
            opens
            disabled={disabled}
            onPress={() => setOpen(item.id)}
          />
        ))}
      </GlassList>

      <GlassList ariaLabel={t('settings.attention.restoreRecommended')} footer={`${t('settings.attention.disclaimer')} ${device}`}>
        {suppressedCount > 0 && onClearSuppressions ? (
          <GlassListRow
            title={t('settings.attention.snoozed')}
            note={`${suppressedCount === 1 ? t('settings.attention.snoozedOne') : t('settings.attention.snoozedMany', { count: suppressedCount })} ${t('attention.preferences.snoozeLocal')}`}
            icon={<EyeOff size={17} />}
            iconShape="square"
            action={{ label: t('settings.attention.showAgain'), onPress: onClearSuppressions }}
          />
        ) : null}
        <GlassListRow disabled={disabled} command title={t('settings.attention.restoreRecommended')} onPress={onReset} />
      </GlassList>

      <GlassSheet isOpen={kind !== null} onClose={() => setOpen(null)} title={kind?.title ?? ''}>
        {kind ? renderKindSheet(kind) : null}
      </GlassSheet>
    </div>
  );

  function renderKindSheet(item: Kind) {
    const id = item.id;
    const appIsOn = appOn(id);
    const phoneIsOn = phoneOn(id);
    const isAlarm = id === 'security';
    const phoneNote = !isAlarm ? t('settings.avvisi.soon')
      : onOpenAlarmPhone ? t('settings.avvisi.alarmHere') : t('settings.avvisi.locked');
    const thresholds = id === 'battery'
      ? BATTERY_VALUES.map((value) => ({ value, label: percentLabel(value, t), selected: preferences.batteryWarningThreshold === value }))
      : id === 'opening'
        ? OPENING_VALUES.map((value) => ({ value, label: minutesLabel(value, t), selected: preferences.openingWarningMinutes === value }))
        : null;
    const chooseThreshold = (value: number) =>
      onChange((current) => (id === 'battery' ? { ...current, batteryWarningThreshold: value } : { ...current, openingWarningMinutes: value }));
    const footer = id === 'safety' && !appIsOn ? t('settings.attention.criticalHidden')
      : phoneIsOn && !appIsOn ? t('settings.avvisi.alarmStays')
        : undefined;
    return (
      <div className="flex flex-col gap-[22px]">
        <GlassList caption={t('settings.avvisi.where')} ariaLabel={t('settings.avvisi.where')} footer={footer}>
            <GlassListRow
              role="radio"
              title={t('settings.avvisi.opt.both')}
              note={phoneNote}
              selected={phoneIsOn && appIsOn}
              value={isAlarm ? undefined : t('settings.avvisi.soonShort')}
              opens={isAlarm && Boolean(onOpenAlarmPhone)}
              disabled={disabled || !isAlarm || !onOpenAlarmPhone}
              onPress={() => { if (isAlarm && onOpenAlarmPhone) { setOpen(null); onOpenAlarmPhone(); } }}
            />
            <GlassListRow
              role="radio"
              title={t('settings.avvisi.opt.app')}
              note={phoneIsOn ? t('settings.avvisi.alarmOff') : t('settings.avvisi.opt.appNote')}
              selected={appIsOn && !phoneIsOn}
              disabled={disabled || phoneIsOn}
              onPress={() => setApp(id, true)}
            />
            <GlassListRow
              role="radio"
              title={t('settings.avvisi.opt.never')}
              note={t('settings.avvisi.opt.neverNote')}
              selected={!appIsOn}
              disabled={disabled}
              onPress={() => setApp(id, false)}
            />
        </GlassList>
        {thresholds ? (
          <GlassList caption={t('settings.avvisi.threshold')} ariaLabel={t('settings.avvisi.threshold')} footer={device}>
              {thresholds.map((choice) => (
                <GlassListRow disabled={disabled || !appIsOn} key={choice.value} role="radio" title={choice.label} selected={choice.selected} onPress={() => chooseThreshold(choice.value)} />
              ))}
          </GlassList>
        ) : null}
      </div>
    );
  }
}

export default SettingsHouseAttentionPage;

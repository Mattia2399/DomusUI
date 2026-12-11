import { useState, type ReactNode } from 'react';
import { BatteryLow, BellRing, DoorOpen, EyeOff, Gauge, LockKeyhole, ShieldAlert, WifiOff, Wrench } from 'lucide-react';
import { GlassList } from '../ui/GlassList';
import { GlassListRow, type GlassListTone } from '../ui/GlassListRow';
import { GlassSheet } from '../ui/GlassSheet';
import { GlassSwitch } from '../ui/GlassSwitch';
import { useI18n } from '../../i18n/I18nProvider';
import type { HomeAttentionCategory } from '../homeAttention/homeAttentionEngine';
import type { HomeAttentionPreferences } from '../homeAttention/homeAttentionPreferences';
import type { DashboardRuntimeMode } from '../../security/dashboardAccess';

/*
 * Impostazioni › Avvisi (impostazioni.html, "attention"): what the Centro attenzione shows at the top of the
 * Dashboard. Only the kinds of alert and the thresholds that exist (homeAttentionPreferences); they are
 * saved in the signed-in user's Profile Core; Demo stays in this browser.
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
};

export function SettingsHouseAttentionPage({ preferences, onChange, onReset, suppressedCount = 0, onClearSuppressions,
  runtimeMode = 'real', status = 'ready', error, onRetry, legacyAvailable = false, onImportLegacy,
}: SettingsHouseAttentionPageProps) {
  const { t } = useI18n();
  const [sheet, setSheet] = useState<'battery' | 'opening' | null>(null);
  const on = preferences.enabled;
  const device = t(runtimeMode === 'demo' ? 'attention.preferences.demo' : 'attention.preferences.account');
  const disabled = status !== 'ready';

  const rows: Array<{ id: HomeAttentionCategory; title: string; note: string; icon: ReactNode; tone?: GlassListTone }> = [
    { id: 'security', title: t('settings.house.attention.security'), note: t('settings.attention.category.security.description'), icon: <LockKeyhole size={17} />, tone: 'security' },
    { id: 'safety', title: t('settings.house.attention.safety'), note: t('settings.attention.category.safety.description'), icon: <ShieldAlert size={17} />, tone: 'danger' },
    {
      id: 'opening',
      title: t('settings.house.attention.opening'),
      note: t('settings.house.attention.openingNote', { value: minutesLabel(preferences.openingWarningMinutes, t) }),
      icon: <DoorOpen size={17} />,
      tone: 'warning',
    },
    {
      id: 'battery',
      title: t('settings.house.attention.battery'),
      note: t('settings.house.attention.batteryNote', { value: percentLabel(preferences.batteryWarningThreshold, t) }),
      icon: <BatteryLow size={17} />,
      tone: 'energy',
    },
    { id: 'availability', title: t('settings.house.attention.availability'), note: t('settings.attention.category.availability.description'), icon: <WifiOff size={17} /> },
    { id: 'energy', title: t('settings.house.attention.energy'), note: t('settings.house.attention.energyNote'), icon: <Gauge size={17} />, tone: 'energy' },
    { id: 'configuration', title: t('settings.attention.category.configuration.title'), note: t('settings.attention.category.configuration.description'), icon: <Wrench size={17} />, tone: 'tool' },
  ];

  const setCategory = (category: HomeAttentionCategory, checked: boolean) =>
    onChange((current) => ({ ...current, categories: { ...current.categories, [category]: checked } }));

  const sheetChoices = sheet === 'battery'
    ? BATTERY_VALUES.map((value) => ({ value, label: percentLabel(value, t), selected: preferences.batteryWarningThreshold === value }))
    : OPENING_VALUES.map((value) => ({ value, label: minutesLabel(value, t), selected: preferences.openingWarningMinutes === value }));
  const choose = (value: number) => {
    onChange((current) => (sheet === 'battery' ? { ...current, batteryWarningThreshold: value } : { ...current, openingWarningMinutes: value }));
    setSheet(null);
  };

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
          title={t('settings.attention.show')}
          icon={<BellRing size={17} />}
          iconShape="square"
          tone="accent"
          value={<GlassSwitch disabled={disabled} checked={on} label={t('settings.attention.show')} onChange={(enabled) => onChange((current) => ({ ...current, enabled }))} />}
        />
      </GlassList>

      <GlassList
        caption={t('settings.house.attention.show')}
        ariaLabel={t('settings.house.attention.show')}
        footer={on && !preferences.categories.safety ? `${t('settings.attention.criticalHidden')} ${device}` : device}
      >
        {rows.map((row) => (
          <GlassListRow
            key={row.id}
            title={row.title}
            note={row.note}
            icon={row.icon}
            iconShape="square"
            tone={row.tone}
            value={
              <GlassSwitch
                checked={preferences.categories[row.id]}
                label={row.title}
                disabled={disabled || !on}
                onChange={(checked) => setCategory(row.id, checked)}
              />
            }
          />
        ))}
      </GlassList>

      <GlassList caption={t('settings.house.attention.thresholds')} ariaLabel={t('settings.house.attention.thresholds')} footer={device}>
        <GlassListRow
          title={t('settings.house.attention.batteryThreshold')}
          icon={<BatteryLow size={17} />}
          iconShape="square"
          tone="energy"
          value={percentLabel(preferences.batteryWarningThreshold, t)}
          opens
          disabled={disabled || !on || !preferences.categories.battery}
          onPress={() => setSheet('battery')}
        />
        <GlassListRow
          title={t('settings.house.attention.openingThreshold')}
          icon={<DoorOpen size={17} />}
          iconShape="square"
          tone="warning"
          value={minutesLabel(preferences.openingWarningMinutes, t)}
          opens
          disabled={disabled || !on || !preferences.categories.opening}
          onPress={() => setSheet('opening')}
        />
      </GlassList>

      <GlassList ariaLabel={t('settings.attention.restoreRecommended')} footer={t('settings.attention.disclaimer')}>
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

      <GlassSheet
        isOpen={sheet !== null}
        onClose={() => setSheet(null)}
        title={sheet === 'battery' ? t('settings.house.attention.batteryThreshold') : t('settings.house.attention.openingThreshold')}
      >
        <GlassList ariaLabel={sheet === 'battery' ? t('settings.house.attention.batteryThreshold') : t('settings.house.attention.openingThreshold')} footer={device}>
          {sheetChoices.map((choice) => (
            <GlassListRow disabled={disabled} key={choice.value} role="radio" title={choice.label} selected={choice.selected} onPress={() => choose(choice.value)} />
          ))}
        </GlassList>
      </GlassSheet>
    </div>
  );
}

export default SettingsHouseAttentionPage;

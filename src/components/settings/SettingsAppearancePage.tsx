import { useI18n } from '../../i18n/I18nProvider';
import type { TranslationKey } from '../../i18n/translations';
import {
  DASHBOARD_BACKGROUND_PRESETS,
  type DashboardAppearanceMode,
  type DashboardBackgroundPreset,
} from '../../theme/dashboardTheme';
import { GlassSegmented } from '../ui/GlassSegmented';
import { GlassThumbGrid } from '../ui/GlassThumbGrid';

const BACKGROUND_NAME: Record<DashboardBackgroundPreset, TranslationKey> = {
  neutral: 'settings.device.background.neutral',
  'home-hub': 'settings.device.background.homeHub',
  'ocean-mist': 'settings.device.background.oceanMist',
  'sunset-amber': 'settings.device.background.sunsetAmber',
  'forest-glass': 'settings.device.background.forestGlass',
  dynamic: 'settings.device.background.dynamic',
};

export type SettingsAppearancePageProps = {
  appearanceMode: DashboardAppearanceMode;
  onAppearanceModeChange: (mode: DashboardAppearanceMode) => void;
  background: DashboardBackgroundPreset;
  onBackgroundChange: (background: DashboardBackgroundPreset) => void;
};

/**
 * Impostazioni › Questo dispositivo › Aspetto (impostazioni.html, look): the theme as a segmented control,
 * then the backgrounds that exist, as pictures with their name. Both stay in this browser
 * (`ha.dashboard.theme`, `ha.dashboard.background`), where they always were.
 */
export function SettingsAppearancePage({ appearanceMode, onAppearanceModeChange, background, onBackgroundChange }: SettingsAppearancePageProps) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-[22px]" data-testid="settings-appearance">
      <GlassSegmented<DashboardAppearanceMode>
        ariaLabel={t('settings.here.look.theme')}
        value={appearanceMode}
        onChange={onAppearanceModeChange}
        options={[
          { value: 'auto', label: t('settings.here.look.auto') },
          { value: 'light', label: t('settings.device.themeLight') },
          { value: 'dark', label: t('settings.device.themeDark') },
        ]}
      />
      <section aria-label={t('settings.here.look.background')} className="flex flex-col gap-[10px]">
        <span className="glass-list-caption" aria-hidden="true">{t('settings.here.look.background')}</span>
        <GlassThumbGrid<DashboardBackgroundPreset>
          ariaLabel={t('settings.here.look.background')}
          value={background}
          onChange={onBackgroundChange}
          options={DASHBOARD_BACKGROUND_PRESETS.map((preset) => ({
            value: preset.id,
            label: t(BACKGROUND_NAME[preset.id]),
            preview: <span className={`profile-background-thumb profile-background-thumb-${preset.id}`} />,
          }))}
        />
        <p className="glass-list-footer">{t('settings.device.backgroundNote')}</p>
      </section>
    </div>
  );
}

export default SettingsAppearancePage;

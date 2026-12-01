import { SUPPORTED_LOCALES, useI18n } from '../../i18n/I18nProvider';
import type { TranslationKey } from '../../i18n/translations';
import { GlassList } from '../ui/GlassList';
import { GlassListRow } from '../ui/GlassListRow';

/**
 * Impostazioni › Questo dispositivo › Lingua (impostazioni.html, lang): the languages of Domus, with a tick on the
 * one in use. Saved in this browser (`domusui.language.v1`). There is no "automatic" choice: the browser language
 * is used only until one is chosen.
 */
export function SettingsLanguagePage() {
  const { locale, setLocale, t } = useI18n();
  return (
    <div data-testid="settings-language" role="radiogroup" aria-label={t('language.page.title')}>
      <GlassList ariaLabel={t('language.page.group')}>
        {SUPPORTED_LOCALES.map((language) => (
          <GlassListRow
            key={language}
            role="radio"
            title={t(`language.name.${language}` as TranslationKey)}
            selected={locale === language}
            onPress={() => setLocale(language)}
          />
        ))}
      </GlassList>
    </div>
  );
}

export default SettingsLanguagePage;

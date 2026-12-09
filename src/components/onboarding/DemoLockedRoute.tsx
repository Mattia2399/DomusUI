import { LockKeyhole } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import {
  translateOnboarding,
  useOnboardingTranslations,
  type OnboardingTranslationKey,
} from '../../i18n/onboardingTranslations';
import { GlassButton } from '../ui/GlassButton';
import { SetupActionButton, SetupBackdrop } from './OnboardingGlass';

/*
 * The page of the Demo that asks to connect the home (Sicurezza, Consumi…): a file of its own, so that the
 * first setup does not load it and it does not load the setup.
 */
// The page names the demo lock screen speaks of, as the menu shows them.
const DEMO_LOCKED_SECTION_KEYS = {
  security: 'navigation.security',
  consumi: 'navigation.consumption',
  automations: 'navigation.automations',
  settings: 'navigation.settings',
  profile: 'profile.title',
} as const;

export function DemoLockedRoute({ pathname, onConnect }: { pathname: string; onConnect: () => void }) {
  useOnboardingTranslations();
  const { locale, t } = useI18n();
  const firstSegment = pathname.split('/').filter(Boolean)[0]?.toLowerCase() ?? '';
  const sectionKey = DEMO_LOCKED_SECTION_KEYS[firstSegment as keyof typeof DEMO_LOCKED_SECTION_KEYS];
  const sectionName = sectionKey
    ? t(sectionKey)
    : firstSegment
      ? `${firstSegment.charAt(0).toUpperCase()}${firstSegment.slice(1)}`
      : 'Home';
  const ot = (key: OnboardingTranslationKey, parameters?: Record<string, string | number>) =>
    translateOnboarding(locale, key, parameters);
  return (
    <SetupBackdrop>
      <section className="onboarding-window w-full max-w-xl !min-h-0 flex-col items-center p-6 text-center sm:p-10">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-[color:color-mix(in_srgb,var(--ui-warning)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--ui-warning)_13%,transparent)] text-[color:var(--ui-warning)]"><LockKeyhole size={25} /></span>
        <div className="mt-6 text-[10px] font-semibold uppercase tracking-[0.2em] text-[color:var(--ui-warning)]">{ot('demoLocked.label')}</div>
        <h1 className="mt-3 text-3xl font-semibold tracking-[-0.04em] text-[color:var(--ui-text-primary)]">{ot('demoLocked.title')}</h1>
        <p className="mt-3 text-sm leading-6 text-[color:var(--ui-text-secondary)]">{ot('demoLocked.description', { section: sectionName })}</p>
        <div className="mt-8 flex w-full flex-col-reverse justify-center gap-2 sm:w-auto sm:flex-row"><GlassButton variant="soft" size="lg" className="!h-12 !rounded-full px-5 text-sm" onClick={() => window.location.assign('/home')}>{ot('demoLocked.back')}</GlassButton><SetupActionButton onClick={onConnect}>{ot('demoLocked.connect')}</SetupActionButton></div>
      </section>
    </SetupBackdrop>
  );
}

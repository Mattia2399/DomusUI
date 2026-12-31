import type { ReactNode } from 'react';
import { Rocket } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import type { TranslationKey } from '../../i18n/translations';
import { isComingSoon } from '../../navigation/comingSoon';
import { functionLookOf } from '../../navigation/functionIcons';
import { WASTE_ROUTES, type CasaFunctionId } from '../../navigation/functionRoutes';
import type { CasaFunctionDefinition } from '../../pages/casa/casaModel';
import type { HouseFunctions } from '../../pages/casa/useHouseFunctions';
import { GlassList } from '../ui/GlassList';
import { GlassListRow } from '../ui/GlassListRow';
import { GlassSkeleton } from '../ui/GlassSkeleton';

/** The settings of a function set up. Clima and Energia keep theirs behind the gear of their page. */
const SETTINGS_OF: Record<CasaFunctionId, string> = {
  security: '/security/settings',
  climate: '/settings/climate',
  energy: '/consumi/energia',
  irrigation: '/irrigation/settings',
  waste: WASTE_ROUTES.calendar,
};

/** Where a function is set up: its guide opens over Casa. */
const SETUP_OF: Record<CasaFunctionId, string> = {
  security: '/security/settings',
  climate: '/casa?configure=climate',
  energy: '/casa?configure=energy',
  irrigation: '/casa?configure=irrigation',
  waste: WASTE_ROUTES.calendar,
};

/** Impostazioni › Funzioni (docs/design/app/impostazioni-funzioni.html): those to set up first, then those ready. */
export default function SettingsFunctionsPage({ functions, connected, onNavigate }: {
  functions: HouseFunctions;
  connected: boolean;
  onNavigate: (route: string) => void;
}) {
  const { t } = useI18n();
  const { statuses, ready, toSetUp, needDevices, unreadable, retry } = functions;
  const row = (fn: CasaFunctionDefinition, rest: { note?: ReactNode; opens?: boolean; onPress?: () => void; action?: { label: string; ariaLabel: string; onPress: () => void } }) => {
    const Icon = functionLookOf(fn.id).icon;
    return <GlassListRow key={fn.id} title={t(fn.nameKey)} icon={<Icon size={17} strokeWidth={2.2} />} iconShape="square" tone={fn.id} {...rest} />;
  };
  const list = (caption: string, rows: ReactNode[], footer?: string) =>
    rows.length ? <GlassList caption={caption} ariaLabel={caption} footer={footer}>{rows}</GlassList> : null;
  const reading = connected && !ready.length && !toSetUp.length && !needDevices.length && !unreadable.length;

  return (
    <div className="flex flex-col gap-[22px]">
      {!connected ? <p className="page-sheet-note">{t('settings.functions.offline')}</p> : null}
      {reading ? <GlassSkeleton shape="rows" label={t('settings.functions.reading')} /> : null}
      {list(t('settings.functions.toSetUp'), [
        ...toSetUp.map((fn) => row(fn, {
          note: t(fn.aboutKey),
          action: { label: t('casa.all.configure'), ariaLabel: t('casa.all.configureName', { name: t(fn.nameKey) }), onPress: () => onNavigate(SETUP_OF[fn.id]) },
        })),
        ...needDevices.map((fn) => row(fn, { note: t(`casa.need.${fn.id}` as TranslationKey) })),
      ], toSetUp.length ? t('settings.functions.toSetUpNote') : undefined)}
      {list(t('casa.all.check'), unreadable.map((fn) => row(fn, {
        note: t('casa.all.unreadable'),
        action: { label: t('casa.all.retry'), ariaLabel: t('casa.all.retryName', { name: t(fn.nameKey) }), onPress: retry },
      })))}
      {list(t('settings.functions.ready'), ready.map((fn) => {
        const status = statuses[fn.id];
        return row(fn, { note: status.kind === 'ready' ? status.text : undefined, opens: true, onPress: () => onNavigate(SETTINGS_OF[fn.id]) });
      }))}
      {isComingSoon('automations')
        ? list(t('settings.functions.later'), [
            <GlassListRow key="automations" title={t('casa.tool.automations')} note={t('casa.all.soon')} icon={<Rocket size={17} strokeWidth={2.2} />} iconShape="square" tone="tool" muted />,
          ])
        : null}
    </div>
  );
}

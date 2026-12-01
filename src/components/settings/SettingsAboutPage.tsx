import { useState } from 'react';
import { Box, Bug, Code2, DownloadCloud, FileText, Info, LayoutGrid, Package, Scale } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import type { CardSizingEngine } from '../../services/cardSizingEngine';
import type { DomusUpdateView } from '../../services/domusUpdate';
import { GlassList } from '../ui/GlassList';
import { GlassListRow } from '../ui/GlassListRow';
import { GlassSheet } from '../ui/GlassSheet';
import { GlassSwitch } from '../ui/GlassSwitch';

const REPOSITORY_URL = 'https://github.com/Mattia2399/DomusUI';

export const LICENSE_LINKS = {
  domus: `${REPOSITORY_URL}/blob/main/LICENSE`,
  loader: 'https://uiverse.io/mobinkakei/pink-deer-76',
  libraries: `${REPOSITORY_URL}/network/dependencies`,
} as const;

/** The credit the MIT license asks for, as written in GlassLoader.tsx; never translated. */
export const LOADER_COPYRIGHT = 'MIT License, Copyright (c) mobinkakei (Mobeen)';

export type SettingsAboutPageProps = {
  /** The Domus that runs and the one of this page (fase 3, services/domusUpdate.ts). */
  domus: Pick<DomusUpdateView, 'frontend' | 'current' | 'available' | 'latest' | 'needsRestart' | 'needsReload'>;
  /** The running integration, when known (`?v=` of the panel). */
  running?: string | null;
  /** Whether Aggiornamenti e diagnostica can open for this person. */
  canOpenUpdates: boolean;
  entityCount: number;
  /** developer.use: the group Avanzate. */
  showAdvanced: boolean;
  developerMode: boolean;
  onDeveloperModeChange: (on: boolean) => void;
  /** The card sizing switch, shown as today: with the developer mode on, for who may use it. */
  showCardSizing: boolean;
  cardSizingEngine: CardSizingEngine;
  onCardSizingEngineChange?: (engine: CardSizingEngine) => void;
  /** The debug summary, with the developer mode on (it was under Aggiornamenti e diagnostica). */
  debugSummary?: string;
  onNavigate: (route: string) => void;
};

/**
 * Impostazioni › Supporto › Informazioni (impostazioni.html, about): the version, a way to the update when there is
 * one, the entities; for an administrator the group Avanzate, saved in this browser; credits and licenses in a sheet.
 * It holds what was /settings/advanced.
 */
export function SettingsAboutPage({
  domus,
  running,
  canOpenUpdates,
  entityCount,
  showAdvanced,
  developerMode,
  onDeveloperModeChange,
  showCardSizing,
  cardSizingEngine,
  onCardSizingEngineChange,
  debugSummary,
  onNavigate,
}: SettingsAboutPageProps) {
  const { t } = useI18n();
  const [licensesOpen, setLicensesOpen] = useState(false);
  const version = domus.current ?? domus.frontend;
  const versionNote = running && running !== domus.frontend ? t('settings.here.about.versionNote', { frontend: domus.frontend, running }) : undefined;
  const update = domus.available && domus.latest
    ? t('settings.here.about.updateAvailable', { version: domus.latest })
    : domus.needsRestart
      ? t('settings.ha.sys.needsRestart')
      : domus.needsReload
        ? t('settings.ha.sys.reloadReady')
        : null;

  return (
    <div className="flex flex-col gap-[22px]" data-testid="settings-about">
      <GlassList ariaLabel={t('settings.overview.about')}>
        <GlassListRow title={t('settings.here.about.version')} note={versionNote} icon={<Info size={17} />} iconShape="square" tone="accent" value={version} />
        {update && canOpenUpdates ? (
          <GlassListRow title={update} icon={<DownloadCloud size={17} />} iconShape="square" tone="accent" opens onPress={() => onNavigate('/settings/system')} />
        ) : null}
        <GlassListRow title={t('settings.advanced.entities')} icon={<Box size={17} />} iconShape="square" tone="tool" value={String(entityCount)} />
        <GlassListRow title={t('settings.here.about.licenses')} note={t('settings.here.about.licensesNote')} icon={<Scale size={17} />} iconShape="square" tone="tool" opens onPress={() => setLicensesOpen(true)} />
      </GlassList>

      {showAdvanced ? (
        <GlassList caption={t('settings.here.about.advanced')} ariaLabel={t('settings.here.about.advanced')} footer={`${t('settings.here.onlyHere')}.`}>
          <GlassListRow
            title={t('settings.advanced.developer')}
            note={t('settings.advanced.developerSubtitle')}
            icon={<Code2 size={17} />}
            iconShape="square"
            tone="tool"
            value={<GlassSwitch checked={developerMode} label={t('settings.advanced.developer')} onChange={onDeveloperModeChange} />}
          />
          {showCardSizing ? (
            <GlassListRow
              title={t('settings.here.about.adaptive')}
              note={t('settings.here.about.adaptiveNote')}
              icon={<LayoutGrid size={17} />}
              iconShape="square"
              tone="app"
              value={
                <GlassSwitch
                  checked={cardSizingEngine === 'adaptive'}
                  label={t('settings.here.about.adaptive')}
                  onChange={(on) => onCardSizingEngineChange?.(on ? 'adaptive' : 'legacy')}
                />
              }
            />
          ) : null}
          {developerMode && debugSummary ? (
            <GlassListRow title={t('settings.here.about.debug')} note={debugSummary} icon={<Bug size={17} />} iconShape="square" tone="tool" />
          ) : null}
        </GlassList>
      ) : null}

      <GlassSheet isOpen={licensesOpen} onClose={() => setLicensesOpen(false)} title={t('settings.here.about.licenses')}>
        <GlassList ariaLabel={t('settings.here.about.licenses')}>
          <GlassListRow title={t('settings.here.about.domusLicense')} note={t('settings.here.about.domusLicenseNote')} icon={<FileText size={17} />} iconShape="square" tone="accent" href={LICENSE_LINKS.domus} />
          <GlassListRow
            title={t('settings.here.about.loader')}
            note={
              <>
                {t('settings.here.about.loaderNote')}
                <br />
                {LOADER_COPYRIGHT}
              </>
            }
            icon={<Scale size={17} />}
            iconShape="square"
            tone="app"
            href={LICENSE_LINKS.loader}
          />
          <GlassListRow title={t('settings.here.about.libraries')} note={t('settings.here.about.librariesNote')} icon={<Package size={17} />} iconShape="square" tone="tool" href={LICENSE_LINKS.libraries} />
        </GlassList>
      </GlassSheet>
    </div>
  );
}

export default SettingsAboutPage;

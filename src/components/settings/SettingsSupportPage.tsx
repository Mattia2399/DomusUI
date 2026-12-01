import { useState } from 'react';
import { Bug, CircleHelp, Download, Lightbulb, ListChecks, ShieldAlert } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { GlassList } from '../ui/GlassList';
import { GlassListRow } from '../ui/GlassListRow';
import { GlassLoader } from '../ui/GlassLoader';

const REPOSITORY_URL = 'https://github.com/Mattia2399/DomusUI';

export const SUPPORT_LINKS = {
  report: `${REPOSITORY_URL}/issues/new?template=bug_report.yml`,
  idea: `${REPOSITORY_URL}/discussions/new?category=ideas`,
  help: `${REPOSITORY_URL}/discussions/new?category=q-a`,
  known: `${REPOSITORY_URL}/issues`,
  security: `${REPOSITORY_URL}/security/advisories/new`,
} as const;

export type SettingsSupportPageProps = {
  /** Builds the diagnostics file and hands it to the browser; it throws when it cannot. */
  onDownloadDiagnostics: () => void;
};

/**
 * Impostazioni › Supporto › Supporto e feedback (impostazioni.html, support). Every row does only what exists:
 * the forms and pages of the repository on GitHub, in a new tab, and the diagnostics file, made here and never
 * sent (only numbers and the version: services/supportDiagnostics.ts).
 */
export function SettingsSupportPage({ onDownloadDiagnostics }: SettingsSupportPageProps) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<{ ok: boolean; text: string } | null>(null);

  const download = () => {
    setBusy(true);
    setOutcome(null);
    // A frame for the ring, then the file: building it is quick but synchronous.
    window.setTimeout(() => {
      try {
        onDownloadDiagnostics();
        setOutcome({ ok: true, text: t('settings.system.diagnosticsDownloaded') });
      } catch {
        setOutcome({ ok: false, text: t('settings.here.support.diagnosticsFailed') });
      } finally {
        setBusy(false);
      }
    }, 0);
  };

  return (
    <div className="flex flex-col gap-[22px]" data-testid="settings-support">
      <GlassList ariaLabel={t('settings.here.support.write')}>
        <GlassListRow title={t('settings.here.support.report')} note={t('settings.here.support.reportNote')} icon={<Bug size={17} />} iconShape="square" tone="danger" href={SUPPORT_LINKS.report} />
        <GlassListRow title={t('settings.here.support.idea')} icon={<Lightbulb size={17} />} iconShape="square" tone="warning" href={SUPPORT_LINKS.idea} />
        <GlassListRow title={t('settings.here.support.help')} icon={<CircleHelp size={17} />} iconShape="square" tone="accent" href={SUPPORT_LINKS.help} />
      </GlassList>

      <GlassList ariaLabel={t('settings.here.support.known')}>
        <GlassListRow title={t('settings.here.support.known')} note={t('settings.here.support.knownNote')} icon={<ListChecks size={17} />} iconShape="square" tone="tool" href={SUPPORT_LINKS.known} />
      </GlassList>

      <GlassList
        ariaLabel={t('settings.here.support.diagnostics')}
        footer={<span role={outcome ? 'status' : undefined}>{outcome?.text ?? t('settings.here.support.diagnosticsFooter')}</span>}
      >
        <GlassListRow
          title={t('settings.here.support.diagnostics')}
          note={t('settings.here.support.diagnosticsNote')}
          icon={<Download size={17} />}
          iconShape="square"
          tone="tool"
          value={busy ? <GlassLoader size="sm" /> : undefined}
          disabled={busy}
          onPress={download}
        />
      </GlassList>

      <GlassList ariaLabel={t('settings.here.support.security')} footer={t('settings.here.support.securityFooter')}>
        <GlassListRow title={t('settings.here.support.security')} icon={<ShieldAlert size={17} />} iconShape="square" tone="security" href={SUPPORT_LINKS.security} />
      </GlassList>
    </div>
  );
}

export default SettingsSupportPage;

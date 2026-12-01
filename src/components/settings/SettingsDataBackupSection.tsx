import { GlassList } from '../ui/GlassList';
import { GlassListRow } from '../ui/GlassListRow';
import { useRef, useState, type ChangeEvent } from 'react';
import { Download, Share2, Upload } from 'lucide-react';
import { useDashboardSecurity } from '../../security/dashboardAccess';
import { useSensitiveActionGate } from '../../security/SensitiveActionGate';
import type {
  DashboardResetProgressReporter,
  DashboardResetStage,
} from '../../services/dashboardReset';
import { useI18n } from '../../i18n/I18nProvider';
import GlassLoader from '../ui/GlassLoader';
import GlassModal from '../ui/GlassModal';
import { GlassSheet } from '../ui/GlassSheet';
import { useSettingsDataSlot } from './settingsDataSlot';
import { useDashboardShare } from './useDashboardShare';

/**
 * Impostazioni › Dati e backup (impostazioni.html "data"): the configuration of Domus, the backup of Home
 * Assistant (from the page, settingsDataSlot) and the two red commands.
 */
export type SettingsDataBackupSectionProps = {
  onDownloadBackup: () => void;
  onRestoreBackup: (file: File) => Promise<void>;
  onResetAll: (reportProgress?: DashboardResetProgressReporter) => Promise<void>;
  onRestoreStarterTemplate?: () => Promise<void>;
  /** For "Condividi la Dashboard": the file says who made it and for which role. */
  currentUserName?: string;
  currentUserRole?: string;
};

function normalizeError(error: unknown, fallback: string) {
  return error instanceof Error && error.message
    ? error.message
    : fallback;
}

export function SettingsDataBackupSection({
  onDownloadBackup,
  onRestoreBackup,
  onResetAll,
  onRestoreStarterTemplate,
  currentUserName,
  currentUserRole,
}: SettingsDataBackupSectionProps) {
  const { t } = useI18n();
  const dashboardSecurity = useDashboardSecurity();
  const sensitiveGate = useSensitiveActionGate();
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const shareInputRef = useRef<HTMLInputElement | null>(null);
  const slot = useSettingsDataSlot();
  const share = useDashboardShare({ currentUserName, currentUserRole });
  const [shareOpen, setShareOpen] = useState(Boolean(slot.openShare));
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [isActionBusy, setIsActionBusy] = useState(false);
  const [resetStage, setResetStage] = useState<DashboardResetStage | null>(null);

  const handleDownloadBackup = () => {
    if (!dashboardSecurity.can('download_backup')) {
      return;
    }
    setActionError(null);
    try {
      onDownloadBackup();
    } catch (error) {
      setActionError(normalizeError(error, t('settings.connection.operationFailed')));
    }
  };

  const handleRestoreBackup = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !dashboardSecurity.can('restore_backup')) {
      return;
    }

    const authorized = await sensitiveGate.authorize({
      action: 'restore_backup',
      capability: 'restore_backup',
      title: t('settings.backup.restorePrompt'),
      description: t('settings.backup.restoreDescription', {
        file: file.name,
        size: Math.max(1, Math.round(file.size / 1024)),
      }),
    });
    if (!authorized) {
      return;
    }

    setActionError(null);
    setIsActionBusy(true);
    try {
      await onRestoreBackup(file);
    } catch (error) {
      setActionError(normalizeError(error, t('settings.connection.operationFailed')));
    } finally {
      setIsActionBusy(false);
    }
  };

  const handleResetAll = async () => {
    if (!dashboardSecurity.can('reset_dashboard')) {
      return;
    }
    const authorized = await sensitiveGate.authorize({
      action: 'reset_dashboard',
      capability: 'reset_dashboard',
      title: t('settings.backup.resetPrompt'),
      description: t('settings.backup.resetDescription'),
      confirmationPhrase: 'RESET',
    });
    if (!authorized) {
      return;
    }

    setActionError(null);
    setIsActionBusy(true);
    setResetStage('preparing');
    try {
      await onResetAll(setResetStage);
    } catch (error) {
      setResetStage(null);
      setActionError(normalizeError(error, t('settings.connection.operationFailed')));
    } finally {
      setIsActionBusy(false);
    }
  };

  const handleRestoreStarterTemplate = async () => {
    if (!onRestoreStarterTemplate || !dashboardSecurity.can('restore_backup')) return;
    const authorized = await sensitiveGate.authorize({
      action: 'restore_backup',
      capability: 'restore_backup',
      title: t('settings.backup.starterPrompt'),
      description: t('settings.backup.starterPromptDescription'),
    });
    if (!authorized) return;

    setActionError(null);
    setActionSuccess(null);
    setIsActionBusy(true);
    try {
      await onRestoreStarterTemplate();
      setActionSuccess(t('settings.backup.starterRestored'));
    } catch (error) {
      setActionError(normalizeError(error, t('settings.connection.operationFailed')));
    } finally {
      setIsActionBusy(false);
    }
  };

  const resetProgress = resetStage === 'preparing'
    ? 8
    : resetStage === 'publishing_reset'
      ? 20
      : resetStage === 'clearing_history'
        ? 35
      : resetStage === 'clearing_shared_configuration'
        ? 52
        : resetStage === 'verifying_server'
          ? 68
          : resetStage === 'finalizing_reset'
            ? 80
          : resetStage === 'clearing_device'
            ? 91
            : 100;
  const resetCopy: Record<DashboardResetStage, { label: string; description: string }> = {
    preparing: {
      label: t('settings.backup.reset.preparing'),
      description: t('settings.backup.reset.preparingDescription'),
    },
    publishing_reset: {
      label: t('settings.backup.reset.publishing'),
      description: t('settings.backup.reset.publishingDescription'),
    },
    clearing_history: {
      label: t('settings.backup.reset.history'),
      description: t('settings.backup.reset.historyDescription'),
    },
    clearing_shared_configuration: {
      label: t('settings.backup.reset.shared'),
      description: t('settings.backup.reset.sharedDescription'),
    },
    verifying_server: {
      label: t('settings.backup.reset.verifying'),
      description: t('settings.backup.reset.verifyingDescription'),
    },
    finalizing_reset: {
      label: t('settings.backup.reset.finalizing'),
      description: t('settings.backup.reset.finalizingDescription'),
    },
    clearing_device: {
      label: t('settings.backup.reset.device'),
      description: t('settings.backup.reset.deviceDescription'),
    },
    restarting: {
      label: t('settings.backup.reset.complete'),
      description: t('settings.backup.reset.completeDescription'),
    },
  };

  return (
    <section className="pb-6">
      <div className="flex flex-col gap-[22px]" data-testid="settings-data">
        {dashboardSecurity.can('download_backup') || dashboardSecurity.can('restore_backup') || share.canShare ? (
          <GlassList caption={t('settings.ha.data.config')} ariaLabel={t('settings.ha.data.config')}>
            {dashboardSecurity.can('download_backup') ? (
              <GlassListRow title={t('settings.ha.data.export')} note={t('settings.ha.data.exportNote')} icon={<Download size={17} />} iconShape="square" tone="accent" opens disabled={isActionBusy} onPress={handleDownloadBackup} />
            ) : null}
            {dashboardSecurity.can('restore_backup') ? (
              <GlassListRow title={t('settings.ha.data.import')} note={t('settings.ha.data.importNote')} icon={<Upload size={17} />} iconShape="square" tone="casa" opens disabled={isActionBusy} onPress={() => restoreInputRef.current?.click()} />
            ) : null}
            {share.canShare ? (
              <GlassListRow title={t('settings.ha.data.share')} note={t('settings.ha.data.shareNote')} icon={<Share2 size={17} />} iconShape="square" tone="app" opens onPress={() => setShareOpen(true)} />
            ) : null}
          </GlassList>
        ) : null}

        {slot.haBackup ?? null}

        {(dashboardSecurity.can('restore_backup') && onRestoreStarterTemplate) || dashboardSecurity.can('reset_dashboard') ? (
          <GlassList
            ariaLabel={t('settings.ha.data.starter')}
            footer={[
              dashboardSecurity.can('restore_backup') && onRestoreStarterTemplate ? t('settings.ha.data.starterNote') : null,
              dashboardSecurity.can('reset_dashboard') ? t('settings.ha.data.resetNote') : null,
            ].filter(Boolean).join(' ')}
          >
            {dashboardSecurity.can('restore_backup') && onRestoreStarterTemplate ? (
              <GlassListRow
                command
                className="is-danger"
                title={t('settings.ha.data.starter')}
                value={isActionBusy && !resetStage ? <GlassLoader size="sm" /> : undefined}
                disabled={isActionBusy}
                onPress={() => void handleRestoreStarterTemplate()}
              />
            ) : null}
            {dashboardSecurity.can('reset_dashboard') ? (
              <GlassListRow command className="is-danger" title={t('settings.backup.totalReset')} disabled={isActionBusy} onPress={() => void handleResetAll()} />
            ) : null}
          </GlassList>
        ) : null}
      </div>

      <GlassSheet isOpen={shareOpen} onClose={() => setShareOpen(false)} title={t('settings.ha.data.share')}>
        <div className="flex flex-col gap-[22px]">
          <GlassList ariaLabel={t('settings.ha.data.share')} footer={t('settings.access.importNote')}>
            <GlassListRow title={t('settings.ha.data.role')} value={share.roleLabel} />
            <GlassListRow command title={t('settings.ha.data.shareDownload')} icon={<Download size={16} />} iconShape="square" onPress={share.download} />
            <GlassListRow command title={t('settings.ha.data.shareImport')} icon={<Upload size={16} />} iconShape="square" onPress={() => shareInputRef.current?.click()} />
          </GlassList>
          {share.feedback.text ? (
            <p role={share.feedback.tone === 'error' ? 'alert' : 'status'} className={`glass-list-footer ${share.feedback.tone === 'error' ? '!text-[color:var(--ui-danger)]' : ''}`}>{share.feedback.text}</p>
          ) : null}
          <input
            ref={shareInputRef}
            type="file"
            accept=".json,application/json,text/plain"
            className="hidden"
            aria-label={t('settings.ha.data.shareImport')}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              void share.importFile(file);
            }}
          />
        </div>
      </GlassSheet>

      <input
        ref={restoreInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(event) => {
          void handleRestoreBackup(event);
        }}
      />

      {actionError ? <p role="alert" className="glass-list-footer mt-3 !text-[color:var(--ui-danger)]">{actionError}</p> : null}
      {actionSuccess ? <p role="status" className="glass-list-footer mt-3">{actionSuccess}</p> : null}

      <GlassModal
        isOpen={resetStage !== null}
        onClose={() => undefined}
        eyebrow={t('settings.backup.totalReset')}
        title={t('settings.backup.resetting')}
        description={t('settings.backup.doNotClose')}
        variant="responsive"
        size="sm"
        dismissible={false}
        showCloseButton={false}
        zIndex={300}
        backdropClassName="bg-black/78 backdrop-blur-3xl"
      >
        {resetStage ? (
          <div className="flex min-h-[15rem] flex-col items-center justify-center px-2 py-6 text-center">
            <GlassLoader label={resetCopy[resetStage].label} />
            {/* The steps of a long reset: they say what happens, so they stay under the rings. */}
            <p className="mt-4 text-sm font-semibold text-[color:var(--ui-text-primary)]">{resetCopy[resetStage].label}</p>
            <p className="mt-1.5 max-w-[22rem] text-xs leading-relaxed text-[color:var(--ui-text-secondary)]">
              {resetCopy[resetStage].description}
            </p>
            <div
              className="mt-7 h-1.5 w-full overflow-hidden rounded-full bg-[color:var(--ui-fill-tertiary)]"
              role="progressbar"
              aria-label={t('settings.backup.resetProgress')}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={resetProgress}
            >
              <div
                className="h-full rounded-full bg-[color:var(--ui-accent)] transition-[width] duration-500 ease-out"
                style={{ width: `${resetProgress}%` }}
              />
            </div>
            <p className="mt-3 text-xs font-medium text-[color:var(--ui-text-tertiary)]">
              {resetProgress}%
            </p>
          </div>
        ) : null}
      </GlassModal>
    </section>
  );
}

export default SettingsDataBackupSection;

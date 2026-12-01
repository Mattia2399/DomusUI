import { TriangleAlert } from 'lucide-react';
import { useI18n } from '../../../i18n/I18nProvider';
import type { IrrigationMigrationPreview } from '../../../services/irrigationCoreClient';
import GlassSheet from '../../ui/GlassSheet';
import { GlassList } from '../../ui/GlassList';
import { GlassListRow } from '../../ui/GlassListRow';
import { GlassButton } from '../../ui/GlassButton';

/** Approved first-run step “Ultimi controlli”, with the real server inventory. */
export function IrrigationMigrationSheet({ isOpen, preview, busy, error, onClose, onConfirm, onRefresh }: {
  isOpen: boolean;
  preview: IrrigationMigrationPreview | null;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void;
  onRefresh: () => void;
}) {
  const { t } = useI18n();
  const blocked = !preview || preview.activeSessions || preview.blockingActuators.length > 0 || Boolean(preview.unverifiableAutomations?.length);
  return (
    <GlassSheet
      isOpen={isOpen}
      onClose={() => { if (!busy) onClose(); }}
      title={t('irrigation.migration.title')}
      detail={t('irrigation.migration.required')}
      action={!error ? {
        label: t(busy ? 'irrigation.core.guidePreparing' : 'irrigation.migration.confirm'),
        onPress: onConfirm,
        disabled: busy || blocked,
      } : undefined}
      footer={<>
        <GlassButton onClick={onClose} disabled={busy}>{t('irrigation.core.guideLater')}</GlassButton>
        {error ? <GlassButton onClick={onRefresh} disabled={busy}>{t('irrigation.migration.refresh')}</GlassButton> : null}
      </>}
    >
      {error ? <p className="page-note" role="alert">{error}</p> : null}
      {preview ? <>
        <p className="page-note">{t('irrigation.migration.description')}</p>
        <GlassList caption={t('irrigation.migration.automations')} footer={t('irrigation.migration.preserved')}>
          {preview.automations.length ? preview.automations.map((item) => (
            <GlassListRow key={item.entityId} title={item.name} note={item.entityId}
              icon={<TriangleAlert />} iconShape="square" tone="warning"
              value={t(item.disabledBy ? 'irrigation.migration.disabled' : item.state === null ? 'irrigation.config.unavailable' : 'irrigation.migration.toDisable')} />
          )) : <GlassListRow title={t('irrigation.migration.none')} muted />}
        </GlassList>
        {preview.unverifiableAutomations?.length ? <GlassList caption={t('irrigation.migration.checkAutomations')}>
          {preview.unverifiableAutomations.map((id) => <GlassListRow key={id} title={id} note={t('irrigation.config.unavailable')} />)}
          <GlassListRow title={t('irrigation.migration.refresh')} onPress={onRefresh} disabled={busy} command />
        </GlassList> : null}
        {preview.activeSessions || preview.blockingActuators.length > 0 ? <GlassList caption={t('irrigation.migration.checkValves')}>
          <GlassListRow title={t('irrigation.migration.closeValves')} note={preview.blockingActuators.join(' · ')}
            icon={<TriangleAlert />} iconShape="square" tone="warning" />
          <GlassListRow title={t('irrigation.migration.refresh')} onPress={onRefresh} disabled={busy} command />
        </GlassList> : null}
        <p className="page-note">{t('irrigation.migration.coreStopped')}</p>
      </> : !error ? <p className="page-note" role="status">{t('irrigation.migration.loading')}</p> : null}
    </GlassSheet>
  );
}

import { Video } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { GlassLoader } from './GlassLoader';
import GlassModal from './GlassModal';

/** The viewer opens with the same dark 16:9 stage as the video. */
export function GlassCameraViewerSkeleton({ title, onClose }: { title?: string; onClose: () => void }) {
  const { t } = useI18n();
  return (
    <GlassModal
      isOpen
      onClose={onClose}
      icon={<span className="glass-confirm-mark is-accent !h-12 !w-12"><Video size={22} strokeWidth={2} /></span>}
      title={title ?? t('camera.fallback')}
      size="xl"
      zIndex={310}
      closeLabel={t('camera.viewer.close')}
      panelClassName="!max-w-[640px]"
      bodyClassName="flex flex-col gap-3.5"
    >
      <div className="camera-frame flex items-center justify-center text-white" role="status" aria-label={t('common.loading')}>
        <GlassLoader size="sm" />
      </div>
    </GlassModal>
  );
}

export default GlassCameraViewerSkeleton;

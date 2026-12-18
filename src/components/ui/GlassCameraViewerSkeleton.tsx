import { useI18n } from '../../i18n/I18nProvider';
import GlassModal from './GlassModal';
import '../camera/camera.css';

/** The viewer opens as it will be: the whole screen, black, with the picture waiting in the middle. */
export function GlassCameraViewerSkeleton({ title, onClose }: { title?: string; onClose: () => void }) {
  const { t } = useI18n();
  return (
    <GlassModal
      isOpen
      onClose={onClose}
      title={title ?? t('camera.fallback')}
      variant="fullscreen"
      zIndex={310}
      closeLabel={t('camera.viewer.close')}
      panelClassName="camera-viewer dashboard-theme-dark"
      headerClassName="camera-viewer-head"
      bodyClassName="camera-viewer-body"
    >
      <div className="camera-viewer-stage">
        <div className="camera-picture camera-viewer-picture is-empty" role="status" aria-label={t('common.loading')}>
          <div className="camera-message is-waiting">
            <i className="camera-spinner" aria-hidden="true" />
          </div>
        </div>
      </div>
    </GlassModal>
  );
}

export default GlassCameraViewerSkeleton;

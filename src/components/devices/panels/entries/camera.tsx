import React from 'react';
import { Expand, Info, Lock, Move, Video, WifiOff } from 'lucide-react';
import clsx from 'clsx';
import { useI18n } from '../../../../i18n/I18nProvider';
import CameraPtzJoystick, { type CameraPtzDirection } from '../../../camera/CameraPtzJoystick';
import { GlassButton } from '../../../ui/GlassButton';
import { GlassSkeleton } from '../../../ui/GlassSkeleton';
import CameraClock from '../../../camera/CameraClock';
import { CameraPictureMessage } from '../../../camera/CameraPictureMessage';
import { GlassCameraViewerSkeleton } from '../../../ui/GlassCameraViewerSkeleton';
import { GlassValueRows } from '../../../ui/GlassListRow';
import type { PanelControl, PanelEntry, PanelSpec } from '../registry';
import { relatedControl } from './related';
import { accentOf, ICON, PanelRows } from './shared';
import './data.css';
import { useAmbientAssetUrl } from '../../../../theme/ambient/AmbientProvider';
import { useCan } from '../../../../security/AccessControlProvider';

/*
 * A camera: its picture in the middle at 16:9, the events of the day under it, and
 * only what Home Assistant exposes around it (pannello-videocamera.html, version A).
 * What is missing disappears: nothing here is a decorative control.
 */

export type CameraRelatedEntityCategory = 'detection' | 'diagnostic' | 'control' | 'action' | 'media' | 'other';

export type CameraRelatedEntity = {
  entityId: string;
  name: string;
  domain: string;
  category: CameraRelatedEntityCategory;
  state?: string;
  stateLabel?: string;
  unit?: string;
  deviceClass?: string;
  options?: string[];
  min?: number;
  max?: number;
  step?: number;
  numericValue?: number;
};

export type CameraRelatedAction = {
  entity: CameraRelatedEntity;
  action: 'toggle' | 'press' | 'select' | 'set_value';
  value?: string | number | boolean;
};

export type CameraPanelModel = {
  name: string;
  status?: string;
  entityId?: string;
  streamUrl?: string;
  snapshotUrl?: string;
  isOffline?: boolean;
  supportsPtz?: boolean;
  deviceInfo?: {
    manufacturer?: string;
    model?: string;
    swVersion?: string;
    hwVersion?: string;
  };
  relatedEntities?: CameraRelatedEntity[];
  historyEntries?: Array<{
    entityId: string;
    state: string;
    timestampMs: number;
    attributes?: Record<string, unknown>;
  }>;
  historyStatus?: 'idle' | 'loading' | 'available' | 'empty' | 'error' | 'offline';
  historyError?: string;
  onRefreshHistory?: () => void;
};

export type CameraPanelInput = {
  camera: CameraPanelModel;
  roomName?: string;
  commandsEnabled?: boolean;
  onPtzMove?: (direction: CameraPtzDirection) => void;
  onPtzStop?: () => void;
  onRelatedAction?: (request: CameraRelatedAction) => boolean | void | Promise<boolean | void>;
};

const CameraViewer = React.lazy(() => import('../../../camera/CameraViewer').then((module) => ({ default: module.CameraViewer })));

const appendNonce = (url: string, nonce: number) => {
  if (nonce === 0 || /^(?:data|blob):/i.test(url)) return url;
  return `${url}${url.includes('?') ? '&' : '?'}_domus=${nonce}`;
};

function useCameraSpec({ camera, roomName, commandsEnabled = true, onPtzMove, onPtzStop, onRelatedAction }: CameraPanelInput): PanelSpec {
  const { t, locale } = useI18n();
  const resolveAssetUrl = useAmbientAssetUrl();
  const canViewCamera = useCan('security.view');
  const [nonce, setNonce] = React.useState(0);
  const [imageFailed, setImageFailed] = React.useState(false);
  const [loaded, setLoaded] = React.useState(false);
  const [viewerOpen, setViewerOpen] = React.useState(false);
  const [moving, setMoving] = React.useState(false);
  const [ptzDirection, setPtzDirection] = React.useState<CameraPtzDirection | null>(null);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  React.useEffect(
    () => () => {
      if (ptzDirection) onPtzStop?.();
    },
    [onPtzStop, ptzDirection],
  );
  React.useEffect(() => {
    setImageFailed(false);
    setLoaded(false);
    setNonce(0);
  }, [camera.entityId, camera.isOffline, camera.snapshotUrl, camera.streamUrl]);
  React.useEffect(() => {
    setViewerOpen(false);
    setMoving(false);
  }, [camera.entityId]);
  React.useEffect(() => { if (!canViewCamera) setViewerOpen(false); }, [canViewCamera]);

  const visual = !canViewCamera || camera.isOffline ? null : camera.snapshotUrl ?? camera.streamUrl ?? null;
  const visualUrl = visual ? appendNonce(resolveAssetUrl(visual) ?? visual, nonce) : null;
  const status = [roomName, camera.isOffline ? t('camera.unreachable') : camera.status?.trim() || t('camera.online')].filter(Boolean).join(' · ');
  const related = camera.relatedEntities ?? [];
  const relatedById = new Map(related.map((entity) => [entity.entityId.toLowerCase(), entity]));
  const canPtz = Boolean(canViewCamera && commandsEnabled && camera.supportsPtz && onPtzMove && !camera.isOffline);
  const retry = () => {
    setImageFailed(false);
    setLoaded(false);
    setNonce((value) => value + 1);
  };

  const run = async (request: CameraRelatedAction) => {
    if (!commandsEnabled || !onRelatedAction || busyId) return;
    setBusyId(request.entity.entityId);
    try {
      await onRelatedAction(request);
    } finally {
      setBusyId(null);
    }
  };

  const joystick = (size: 'default' | 'hero') => (
    <CameraPtzJoystick
      size={size}
      activeDirection={ptzDirection}
      onDirectionStart={(direction) => {
        setPtzDirection(direction);
        onPtzMove?.(direction);
      }}
      onDirectionStop={() => {
        setPtzDirection(null);
        onPtzStop?.();
      }}
    />
  );
  const controls: PanelControl[] = [];
  if (canPtz) {
    // On a phone the cross takes the place of the events, under the picture that keeps showing where it looks.
    controls.push({ id: 'ptz', icon: <Move {...ICON} />, label: t('camera.panel.move'), on: moving, onPress: () => setMoving((value) => !value), group: joystick('default') });
  }
  if (commandsEnabled && onRelatedAction) {
    let shown = 0;
    for (const entity of related) {
      if (entity.category !== 'control' && entity.category !== 'action') continue;
      const control = relatedControl(entity, {
        runLabel: t('camera.action.run'),
        busy: busyId === entity.entityId,
        // The first two stand in the row; the others wait in Altro.
        place: shown < 2 ? 'main' : 'more',
        commands: {
          toggle: () => void run({ entity, action: 'toggle' }),
          press: () => void run({ entity, action: 'press' }),
          select: (value) => void run({ entity, action: 'select', value }),
          number: (value) => void run({ entity, action: 'set_value', value }),
        },
      });
      if (control) {
        controls.push(control);
        shown += 1;
      }
    }
  }
  const info = [
    [t('camera.info.manufacturer'), camera.deviceInfo?.manufacturer],
    [t('camera.info.model'), camera.deviceInfo?.model],
    [t('camera.info.firmware'), camera.deviceInfo?.swVersion],
    [t('camera.info.hardware'), camera.deviceInfo?.hwVersion],
  ].filter((entry): entry is [string, string] => Boolean(entry[1]));
  if (info.length > 0) {
    controls.push({
      id: 'info',
      icon: <Info {...ICON} />,
      label: t('camera.settings.info'),
      looks: ['rows'],
      big: () => <GlassValueRows size="hero" rows={info.map(([title, value]) => ({ key: title, title, value }))} />,
      group: <PanelRows rows={info} />,
    });
  }

  const events = canViewCamera ? (camera.historyEntries ?? []).slice(0, 6) : [];
  const eventRows = events.map((event) => [
    relatedById.get(event.entityId.toLowerCase())?.name ?? event.state,
    new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(event.timestampMs),
  ] as const);
  const eventsShown = canViewCamera && (events.length > 0 || camera.historyStatus === 'loading' || camera.historyStatus === 'error' || camera.historyStatus === 'offline');
  const eventsBlock = eventsShown ? (
    <section className="panel-camera-events" aria-label={t('camera.events.title')}>
      <h3>{t('camera.events.title')}</h3>
      {events.length > 0 ? (
        <GlassValueRows rows={eventRows.map(([title, value], index) => ({ key: String(index), title, value }))} />
      ) : camera.historyStatus === 'loading' ? (
        <GlassSkeleton shape="rows" count={3} label={t('camera.events.loading')} />
      ) : (
        <div className="panel-camera-events-note">
          <p className="panel-screen-note">{camera.historyError || t('camera.events.historyUnavailable')}</p>
          {camera.onRefreshHistory ? (
            <GlassButton variant="soft" className="panel-group-action" onClick={camera.onRefreshHistory}>
              {t('camera.events.retry')}
            </GlassButton>
          ) : null}
        </div>
      )}
    </section>
  ) : null;

  const openViewer = () => setViewerOpen(true);
  let message: React.ReactNode = null;
  if (!canViewCamera) {
    message = <CameraPictureMessage icon={<Lock size={26} aria-hidden="true" />} title={t('camera.state.deniedTitle')} hint={t('camera.state.deniedHint')} />;
  } else if (camera.isOffline) {
    message = <CameraPictureMessage icon={<WifiOff size={28} aria-hidden="true" />} title={t('camera.state.offlineTitle', { name: camera.name })} hint={t('camera.state.offlineHint')} />;
  } else if (!visualUrl) {
    message = <CameraPictureMessage icon={<Video size={28} aria-hidden="true" />} title={t('camera.preview.streamUnavailable')} />;
  } else if (imageFailed) {
    message = <CameraPictureMessage icon={<Video size={28} aria-hidden="true" />} title={t('camera.imageUnavailable')} hint={t('camera.state.offlineHint')} action={{ label: t('camera.state.retry'), onPress: retry }} />;
  } else if (!loaded) {
    message = (
      <div className="camera-message is-waiting" role="status">
        <i className="camera-spinner" aria-hidden="true" />
        <b>{t('camera.state.connecting', { name: camera.name })}</b>
      </div>
    );
  }
  const showing = Boolean(visualUrl && loaded && !imageFailed);

  const entityId = camera.entityId ?? 'camera.preview';
  return {
    owner: entityId,
    name: camera.name,
    status,
    layout: 'camera',
    heroName: status,
    accent: accentOf('255 69 58'),
    // A camera has no colour of its own: the red belongs to the alarm.
    tint: false,
    heroKind: 'data',
    hero: (
      <div className="panel-camera">
        <div className={clsx('camera-picture dashboard-theme-dark', !showing && 'is-empty')} onClick={showing ? openViewer : undefined}>
          {visualUrl && !imageFailed ? (
            <img
              src={visualUrl}
              alt={camera.name}
              onLoad={() => setLoaded(true)}
              onError={() => setImageFailed(true)}
            />
          ) : null}
          {message}
          {showing ? (
            <>
              <span className="camera-tag is-live">
                <i aria-hidden="true" />
                LIVE
              </span>
              <CameraClock className="camera-tag is-clock" />
            </>
          ) : null}
          {/* Without a preview the live view can still work: the button stays. */}
          {visual ? (
            <button
              type="button"
              className="camera-glass-button camera-picture-open"
              aria-label={t('camera.preview.fullscreen')}
              onClick={(event) => {
                event.stopPropagation();
                openViewer();
              }}
            >
              <Expand size={18} strokeWidth={2.2} aria-hidden="true" />
            </button>
          ) : null}
        </div>
        {moving && canPtz ? <div className="panel-camera-ptz">{joystick('hero')}</div> : eventsBlock}
        {viewerOpen && canViewCamera ? (
          <React.Suspense fallback={<GlassCameraViewerSkeleton title={camera.name} onClose={() => setViewerOpen(false)} />}>
            <CameraViewer
              isOpen
              cameras={[{ entityId, name: camera.name, statusLabel: camera.status ?? '', streamUrl: camera.streamUrl, snapshotUrl: camera.snapshotUrl, isOffline: camera.isOffline, supportsPtz: canPtz }]}
              activeEntityId={entityId}
              onActiveEntityChange={() => undefined}
              onClose={() => setViewerOpen(false)}
              commandsEnabled={canPtz}
              onPtzMove={onPtzMove ? (_entityId, direction) => onPtzMove(direction) : undefined}
              onPtzStop={onPtzStop}
            />
          </React.Suspense>
        ) : null}
      </div>
    ),
    controls,
  };
}

export const cameraEntry: PanelEntry<CameraPanelInput> = { useSpec: useCameraSpec };

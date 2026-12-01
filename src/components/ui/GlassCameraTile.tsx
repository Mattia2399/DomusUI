import React from 'react';
import clsx from 'clsx';
import { Camera } from 'lucide-react';
import './glassCameraTile.css';

export type GlassCameraTileProps = {
  name: string;
  /** The picture Home Assistant gives (entity_picture or camera_proxy); none shows the camera icon. */
  imageUrl?: string;
  /** The small label at the top left ("Live"); with `live` it has the red dot. */
  statusLabel?: string;
  live?: boolean;
  offline?: boolean;
  /** Every how many ms the picture is asked again while the page is visible; 0 never. */
  refreshMs?: number;
  onPress?: () => void;
  ariaLabel?: string;
  className?: string;
};

function withRefreshKey(url: string, key: number) {
  if (key === 0 || /^(?:data|blob):/i.test(url)) return url;
  return `${url}${url.includes('?') ? '&' : '?'}dashboard_refresh=${key}`;
}

/**
 * A camera in a grid of previews (docs/design/app/sicurezza.html, .cam): the picture, 16:10 with round
 * corners, the name at the bottom left and the state at the top. A tap opens the camera viewer. The
 * picture is only what Home Assistant gives: nothing is kept.
 */
export function GlassCameraTile({ name, imageUrl, statusLabel, live = false, offline = false, refreshMs = 0, onPress, ariaLabel, className }: GlassCameraTileProps) {
  const [failed, setFailed] = React.useState(false);
  const [refreshKey, setRefreshKey] = React.useState(0);

  React.useEffect(() => {
    setFailed(false);
    setRefreshKey(0);
  }, [imageUrl]);

  React.useEffect(() => {
    if (!imageUrl || offline || refreshMs <= 0 || typeof window === 'undefined') return undefined;
    const refresh = () => {
      if (document.visibilityState === 'hidden') return;
      setFailed(false);
      setRefreshKey(Date.now());
    };
    const id = window.setInterval(refresh, refreshMs);
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [imageUrl, offline, refreshMs]);

  const picture = imageUrl && !failed && !offline ? withRefreshKey(imageUrl, refreshKey) : null;
  const body = (
    <>
      {picture ? (
        <img className="glass-camera-tile-picture" src={picture} alt="" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <span className="glass-camera-tile-empty" aria-hidden="true">
          <Camera size={26} strokeWidth={1.8} />
        </span>
      )}
      <i className="glass-camera-tile-shade" aria-hidden="true" />
      {statusLabel ? (
        <em className={clsx('glass-camera-tile-state', live && 'is-live')}>
          {live ? <i aria-hidden="true" /> : null}
          {statusLabel}
        </em>
      ) : null}
      <span className="glass-camera-tile-name">{name}</span>
    </>
  );
  const classes = clsx('glass-camera-tile', offline && 'is-offline', className);
  if (!onPress) return <div className={classes}>{body}</div>;
  return (
    <button type="button" className={classes} aria-label={ariaLabel} onClick={onPress}>
      {body}
    </button>
  );
}

export default GlassCameraTile;

import React from 'react';
import { ChevronDown, ChevronLeft, BookOpen, Layers, Monitor, Music, Music2, Power, Repeat, Repeat1, Shuffle, SlidersHorizontal, Speaker, Tv, Volume2, VolumeX, X } from 'lucide-react';
import { clsx } from 'clsx';
import { useDevicesTranslations } from '../../../i18n/devicesTranslations';
import { useMediaPlayerWords } from '../../../i18n/mediaPlayerTranslations';
import { extractPictureColor } from '../../../theme/ambient/roomPictureColor';
import { GlassShortcut } from '../../ui/GlassShortcut';
import { GlassSlider } from '../../ui/GlassSlider';
import { MediaProgress, MediaTransport, useMediaClock } from '../cards/MediaCard';
import { ScrollingName } from '../cards/ScrollingName';
import { REPEAT_NEXT, type MediaAction, type MediaModel } from '../model/media';
import type { MediaZone } from './MediaPlayerParts';
import { usePanelServices } from './panelServicesContext';
import { loadMediaPlayerParts } from './registry';
import './mediaPlayer.css';

/*
 * The player: over the whole screen on a phone, a window in Rooms on a large screen, the
 * column in the Home. The only place of the volume. Docs: docs/design/pannelli/MediaPlayer.dc.html
 *
 * What is behind it comes from the cover: blurred, so that it works with any picture.
 * A row of what the player offers (punto 35, lettore-musicale.html, A): Dove suona (the speakers together,
 * each with its volume, and the Spotify devices), Coda (Music Assistant), Libreria (what Home Assistant can
 * browse), Sorgente and Audio. As in the other panels: on a phone the row stays at the bottom and what it
 * opens is a page in place of the player, with ‹ to go back; on a wide screen the player is at the left and
 * at the right the row with one of them always open.
 */

export type MediaGroupCandidate = { entityId: string; name: string; roomName: string | null; /** 0–100, when known. */ volume?: number | null };

export type MediaPlayerSurface = 'screen' | 'window' | 'column';

export type MediaPlayerProps = {
  model: MediaModel;
  pictureUrl: string | null;
  /** Other players this one can play together with. */
  groupCandidates: MediaGroupCandidate[];
  surface?: MediaPlayerSurface;
  onAction: (action: MediaAction) => void;
  onClose: () => void;
};

type Zone = MediaZone;
const ZONES: Zone[] = ['where', 'queue', 'library', 'source', 'audio'];

// What the row opens loads the first time one of its parts opens.
const MediaPlayerParts = React.lazy(loadMediaPlayerParts);

const ICON = { size: 20, strokeWidth: 2 } as const;

const ZONE_ICONS: Record<Zone, React.ReactNode> = {
  where: <Layers {...ICON} />,
  queue: <Music2 {...ICON} />,
  library: <BookOpen {...ICON} />,
  source: <Monitor {...ICON} />,
  audio: <SlidersHorizontal {...ICON} />,
};

/** Wide enough for the player and its menus side by side. */
function useWide(ref: React.RefObject<HTMLDivElement | null>, wanted: boolean) {
  const [wide, setWide] = React.useState(false);
  React.useLayoutEffect(() => {
    const node = ref.current;
    if (!wanted || !node || typeof ResizeObserver === 'undefined') {
      setWide(false);
      return undefined;
    }
    const observer = new ResizeObserver(([entry]) => setWide(entry.contentRect.width >= 720));
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref, wanted]);
  return wide;
}

/** The cover's colour for the column, which keeps a neutral ground. */
function useCoverColour(url: string | null, wanted: boolean) {
  const [colour, setColour] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!wanted || !url) {
      setColour(null);
      return undefined;
    }
    let stale = false;
    void extractPictureColor(url).then((found) => {
      if (!stale) setColour(found);
    });
    return () => {
      stale = true;
    };
  }, [url, wanted]);
  return colour;
}

export function MediaPlayer({ model, pictureUrl, groupCandidates, surface = 'screen', onAction, onClose }: MediaPlayerProps) {
  const dt = useDevicesTranslations();
  const words = useMediaPlayerWords();
  const now = useMediaClock(model.playing);
  const root = React.useRef<HTMLDivElement | null>(null);
  const closeRef = React.useRef<HTMLButtonElement | null>(null);
  const [zone, setZone] = React.useState<Zone | null>(null);
  const [libraryFolder, setLibraryFolder] = React.useState<{ title: string; back: () => void } | null>(null);
  const [brokenUrl, setBrokenUrl] = React.useState<string | null>(null);
  const picture = pictureUrl && pictureUrl !== brokenUrl ? pictureUrl : null;
  const modal = surface !== 'column';
  const colour = useCoverColour(picture, surface === 'column');

  const off = !model.on;
  const nothing = !off && !model.title && !model.app && !model.source;
  const isTv = model.kind === 'tv';
  const hasCover = Boolean(picture) && !off && !nothing;
  const hasSources = model.supports.source && model.sources.length > 0;
  const hasAudio = model.supports.soundMode && model.soundModes.length > 0;
  const canGroup = model.supports.group && groupCandidates.length > 0;
  const services = usePanelServices();
  const live = Boolean(services && services.houseConnected !== false);
  const spotifyDevices = Boolean(model.spotify) && hasSources;
  const available: Record<Zone, boolean> = {
    where: canGroup || spotifyDevices,
    queue: live && model.queue === 'music_assistant',
    library: live && model.supports.browse && model.supports.playMedia,
    source: hasSources && !model.spotify,
    audio: hasAudio,
  };
  const others = model.groupMembers.filter((member) => member !== model.entityId).length;
  const wide = useWide(root, surface !== 'column');
  const zones = off ? [] : ZONES.filter((key) => available[key]);
  // On a wide screen one is always open; on a phone only the one touched, as a page.
  const shown = zone && zones.includes(zone) ? zone : wide ? zones[0] ?? null : null;
  const page = !wide && shown !== null;
  const press = (key: Zone) => setZone(!wide && shown === key ? null : key);

  // What the row opens is on its way while the player is open: on a wide screen one is open at once.
  const hasMenus = zones.length > 0;
  React.useEffect(() => {
    if (hasMenus) void loadMediaPlayerParts();
  }, [hasMenus]);

  React.useEffect(() => {
    if (!modal) return undefined;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const above = Array.from(document.querySelectorAll('[role="dialog"][aria-modal="true"]')).some((dialog) => dialog !== root.current && !dialog.contains(root.current));
      if (!above) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      before?.focus();
    };
  }, [modal, onClose]);

  const onWhat = off ? dt('mediaOff') : isTv ? dt('mediaOnAir') : model.playing ? dt('mediaPlayingOn') : words('mediaPausedOn');
  const title = off ? dt('mediaOff') : model.title ?? model.app ?? model.source ?? dt('mediaNothing');
  const subtitle = off ? model.name : nothing ? words('mediaChoose') : model.title ? model.artist : model.title === null && model.source && model.app ? model.source : null;
  const volume = model.muted ? 0 : model.volume ?? 0;
  const KindIcon = others > 0 ? Layers : isTv ? Tv : Speaker;
  const RepeatIcon = model.repeat === 'one' ? Repeat1 : Repeat;
  const repeatLabel = model.repeat === 'off' ? dt('mediaRepeatOff') : model.repeat === 'all' ? dt('mediaRepeatAll') : dt('mediaRepeatOne');
  const NoCover = isTv && !off && !nothing ? Tv : Music;
  const name = others > 0 ? `${model.name} + ${others}` : model.name;
  const canPower = off ? model.supports.turnOn : model.supports.turnOff;

  const zoneNames: Record<Zone, string> = {
    where: words('mediaWhere'),
    queue: words('mediaQueue'),
    library: words('mediaLibrary'),
    source: dt('mediaSourceLabel'),
    audio: dt('mediaTabAudio'),
  };

  const style = colour ? ({ '--device-accent': colour, '--device-accent-ink': '#ffffff' } as React.CSSProperties) : undefined;

  const row =
    zones.length > 0 ? (
      <div className="panel-media-row" role="group" aria-label={dt('mediaControls')}>
        {zones.map((key) => (
          <GlassShortcut key={key} kind="control" tone="neutral" on={key === 'where' && others > 0} selected={shown === key} icon={ZONE_ICONS[key]} label={zoneNames[key]} onPress={() => press(key)} />
        ))}
      </div>
    ) : null;

  const player = (
    <div
      ref={root}
      className={clsx('panel-media', `is-${surface}`, wide && 'is-wide', hasMenus && 'has-menus', page && 'has-page', off ? 'is-state-off' : nothing ? 'is-state-nothing' : isTv && !hasCover ? 'is-state-tv' : null, colour && 'has-colour')}
      style={style}
      role={modal ? 'dialog' : 'group'}
      aria-modal={modal ? true : undefined}
      aria-labelledby="panel-media-title"
      data-testid="media-player"
    >
      {hasCover && surface !== 'column' ? <img className="panel-media-backdrop" src={picture ?? undefined} alt="" aria-hidden="true" /> : null}
      <div className="panel-media-body">
        <div className="panel-media-head">
          {canPower ? (
            <button
              type="button"
              className={clsx('panel-media-round', off && 'is-lit')}
              aria-label={off ? dt('mediaPowerOn', { name: model.name }) : dt('mediaPowerOff', { name: model.name })}
              onClick={() => onAction({ type: 'power', on: off })}
            >
              <Power size={18} strokeWidth={2.2} aria-hidden="true" />
            </button>
          ) : (
            <span className="panel-media-round is-empty" aria-hidden="true" />
          )}
          <div className="panel-media-where">
            <span>{onWhat}</span>
            {available.where && !off ? (
              <button type="button" aria-expanded={shown === 'where'} onClick={() => setZone('where')}>
                <KindIcon size={14} strokeWidth={2.2} aria-hidden="true" />
                <b>{name}</b>
                <ChevronDown size={14} strokeWidth={2.6} aria-hidden="true" />
              </button>
            ) : (
              <b>
                <KindIcon size={14} strokeWidth={2.2} aria-hidden="true" />
                {name}
              </b>
            )}
          </div>
          <button ref={closeRef} type="button" className="panel-media-round" aria-label={dt('mediaMinimize')} onClick={onClose}>
            {surface === 'screen' ? <ChevronDown size={22} strokeWidth={2.4} aria-hidden="true" /> : <X size={18} strokeWidth={2.4} aria-hidden="true" />}
          </button>
        </div>

        <div className="panel-media-main">
          {page ? null : (
            <div className="panel-media-play">
              <div className="panel-media-cover">
                {hasCover ? (
                  <img src={picture ?? undefined} alt="" onError={() => setBrokenUrl(pictureUrl)} />
                ) : (
                  <span className="panel-media-nocover" aria-hidden="true">
                    <NoCover size={56} strokeWidth={1.5} />
                    {isTv && !off && !nothing && model.source ? <em>{model.source}</em> : null}
                  </span>
                )}
              </div>

              <div className="panel-media-side">
                <div className="panel-media-title">
                  <h2 id="panel-media-title">
                    <ScrollingName name={title} />
                  </h2>
                  {subtitle ? <span>{subtitle}</span> : null}
                </div>

                {!off ? <MediaProgress model={model} now={now} onAction={onAction} /> : null}

                <div className="panel-media-keys">
                  {model.supports.shuffle && !off && !nothing ? (
                    <button type="button" className={clsx('panel-media-key', model.shuffle && 'is-on')} aria-pressed={model.shuffle} aria-label={dt('mediaShuffle')} onClick={() => onAction({ type: 'shuffle', shuffle: !model.shuffle })}>
                      <Shuffle {...ICON} aria-hidden="true" />
                    </button>
                  ) : (
                    <span className="panel-media-key is-empty" aria-hidden="true" />
                  )}
                  <MediaTransport model={model} onAction={onAction} large />
                  {model.supports.repeat && !off && !nothing ? (
                    <button type="button" className={clsx('panel-media-key', model.repeat !== 'off' && 'is-on')} aria-label={repeatLabel} onClick={() => onAction({ type: 'repeat', repeat: REPEAT_NEXT[model.repeat] })}>
                      <RepeatIcon {...ICON} aria-hidden="true" />
                    </button>
                  ) : (
                    <span className="panel-media-key is-empty" aria-hidden="true" />
                  )}
                </div>

                {model.volume !== null && model.supports.volume ? (
                  <div className="panel-media-volume">
                    {model.supports.mute ? (
                      <button type="button" className={clsx('panel-media-key', model.muted && 'is-on')} aria-pressed={model.muted} aria-label={model.muted ? words('mediaUnmute') : words('mediaMuteIt')} onClick={() => onAction({ type: 'mute', muted: !model.muted })}>
                        {model.muted ? <VolumeX {...ICON} aria-hidden="true" /> : <Volume2 {...ICON} aria-hidden="true" />}
                      </button>
                    ) : (
                      <span className="panel-media-key is-plain" aria-hidden="true">
                        <Volume2 {...ICON} />
                      </span>
                    )}
                    <GlassSlider variant="bar" tone={colour ? 'device' : 'neutral'} label={dt('mediaVolume')} value={volume} valueText={`${volume}%`} disabled={off} onValueChange={(level) => onAction({ type: 'volume', level })} />
                    <b>{model.muted ? words('mediaMuted') : `${volume}%`}</b>
                  </div>
                ) : null}

                {off ? (
                  <p className="panel-media-empty">
                    <b>{words('mediaOffTitle')}</b>
                    <span>{canPower ? words('mediaOffNote') : null}</span>
                  </p>
                ) : null}
              </div>
            </div>
          )}

          {shown ? (
            <section className="panel-media-menus" aria-label={zoneNames[shown]}>
              {wide ? (
                row
              ) : (
                <div className="panel-media-page-head">
                  <button type="button" className="panel-media-round" aria-label={dt('back')} onClick={() => (shown === 'library' && libraryFolder ? libraryFolder.back() : setZone(null))}>
                    <ChevronLeft size={20} strokeWidth={2.4} aria-hidden="true" />
                  </button>
                  <h3>{shown === 'library' && libraryFolder ? libraryFolder.title : zoneNames[shown]}</h3>
                </div>
              )}
              <React.Suspense fallback={<div className="panel-media-zone is-waiting" />}>
                <MediaPlayerParts
                  zone={shown}
                  names={zoneNames}
                  titled={wide}
                  model={model}
                  groupCandidates={groupCandidates}
                  volume={volume}
                  live={live}
                  canGroup={canGroup}
                  spotifyDevices={spotifyDevices}
                  onAction={onAction}
                  onLibraryFolder={setLibraryFolder}
                />
              </React.Suspense>
            </section>
          ) : null}
        </div>

        {wide ? null : row}
      </div>
    </div>
  );

  return player;
}

export default MediaPlayer;

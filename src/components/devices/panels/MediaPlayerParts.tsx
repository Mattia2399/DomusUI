import React from 'react';
import { Check, ChevronLeft, Disc3, Heart, History, Library, ListMusic, MicVocal, Music, Play, Plus, Podcast, Radio, Smartphone, Volume2 } from 'lucide-react';
import { clsx } from 'clsx';
import { useMediaPartsWords } from '../../../i18n/mediaPlayerPartsTranslations';
import { useDevicesTranslations } from '../../../i18n/devicesTranslations';
import { GlassChips } from '../../ui/GlassChips';
import { GlassLoader } from '../../ui/GlassLoader';
import { GlassSlider } from '../../ui/GlassSlider';
import type { MediaAction, MediaModel } from '../model/media';
import { useMediaBrowse, useMediaQueue, type MediaBrowseItem } from './mediaLibrary';
import type { MediaGroupCandidate } from './MediaPlayer';
import { usePanelServices } from './panelServicesContext';
import './mediaPlayerParts.css';

/*
 * What the row of the player opens (punto 35, lettore-musicale.html, A): Dove suona, Coda, Libreria, Sorgente
 * and Audio. On a phone it is a page in place of the player, under its title; on a wide screen the column at
 * the right of the player, with its own title. Apart from the player: it loads the first time one of them opens.
 */

export type MediaPart = 'where' | 'queue' | 'library';
export type MediaZone = MediaPart | 'source' | 'audio';

export type MediaPlayerPartsProps = {
  zone: MediaZone;
  names: Record<MediaZone, string>;
  /** It says its own name: on a wide screen. On a phone the page above already says it. */
  titled: boolean;
  model: MediaModel;
  groupCandidates: MediaGroupCandidate[];
  /** The volume of this player, 0–100. */
  volume: number;
  /** Home Assistant answers: the volume of the other speakers can be set. */
  live: boolean;
  canGroup: boolean;
  spotifyDevices: boolean;
  onAction: (action: MediaAction) => void;
  /** A folder of the library is open: the page above shows its name, and its ‹ goes back one folder. */
  onLibraryFolder?: (folder: { title: string; back: () => void } | null) => void;
};

/** The kinds of what the library shows, as Home Assistant names them (MediaClass). */
const KIND_WORDS: Record<string, 'mediaKindPlaylist' | 'mediaKindAlbum' | 'mediaKindArtist' | 'mediaKindTrack' | 'mediaKindPodcast' | 'mediaKindRadio'> = {
  playlist: 'mediaKindPlaylist',
  album: 'mediaKindAlbum',
  artist: 'mediaKindArtist',
  track: 'mediaKindTrack',
  music: 'mediaKindTrack',
  podcast: 'mediaKindPodcast',
  episode: 'mediaKindPodcast',
  channel: 'mediaKindRadio',
};

/** The sign of each kind when Home Assistant sends no cover: a playlist does not look like an album. */
const KIND_ICONS: Record<string, typeof Music> = {
  playlist: ListMusic,
  album: Disc3,
  artist: MicVocal,
  track: Music,
  music: Music,
  podcast: Podcast,
  episode: Podcast,
  channel: Radio,
};

/** Folders of Spotify that say more than what they hold. */
const FOLDER_ICONS: Record<string, typeof Music> = {
  current_user_saved_tracks: Heart,
  current_user_recently_played: History,
};

function itemIcon(item: MediaBrowseItem): typeof Music {
  return (
    (item.kind ? KIND_ICONS[item.kind] : undefined) ??
    FOLDER_ICONS[item.type] ??
    (item.contents ? KIND_ICONS[item.contents] : undefined) ??
    (item.canExpand ? Library : Music)
  );
}

export default function MediaPlayerParts({ zone, names, titled, model, groupCandidates, volume, live, canGroup, spotifyDevices, onAction, onLibraryFolder }: MediaPlayerPartsProps) {
  const dt = useDevicesTranslations();
  const partWords = useMediaPartsWords();
  const services = usePanelServices();
  const library = useMediaBrowse(services, model, zone === 'library', names.library);
  const folderTitle = zone === 'library' && library.depth > 1 ? library.level?.title ?? null : null;
  const libraryBack = library.back;
  React.useEffect(() => {
    onLibraryFolder?.(folderTitle ? { title: folderTitle, back: libraryBack } : null);
  }, [onLibraryFolder, folderTitle, libraryBack]);
  React.useEffect(() => () => onLibraryFolder?.(null), [onLibraryFolder]);
  const queue = useMediaQueue(services, model, zone === 'queue');
  const playItem = (item: MediaBrowseItem, enqueue: boolean) => {
    void services?.callService('media_player', 'play_media', {
      entity_id: model.entityId,
      media_content_id: item.id,
      media_content_type: item.type,
      ...(enqueue ? { enqueue: 'add' } : {}),
    });
  };
  const setMemberVolume = (member: string, level: number) => {
    void services?.callService('media_player', 'volume_set', { entity_id: member, volume_level: Math.round(level) / 100 });
  };

  const zoneTitle = (title: string, note?: string | null, always = false) =>
    titled || always || note ? (
      <p className="panel-media-zone-title">
        {titled || always ? <b>{title}</b> : null}
        {note ? <span>{note}</span> : null}
      </p>
    ) : null;

  const thumb = (url: string | null, Icon: typeof Music) => (
    <span className="panel-media-thumb" aria-hidden="true">
      {url ? <img src={url} alt="" /> : <Icon size={18} strokeWidth={2} />}
    </span>
  );

  function kindName(kind: string | null) {
    const key = kind ? KIND_WORDS[kind] : undefined;
    return key ? partWords(key) : null;
  }

  const body = () => {
    if (zone === 'where') {
      return (
        <>
          {canGroup ? (
            <>
              {zoneTitle(names.where, partWords('mediaWhereNote'))}
              <div className="panel-media-speakers">
                <div className="panel-media-speaker is-on">
                  <span className="panel-media-tick" aria-hidden="true">
                    <Check size={14} strokeWidth={3} />
                  </span>
                  <span>
                    <b>{model.name}</b>
                    {model.volume !== null ? <span>{volume}%</span> : null}
                  </span>
                </div>
                {groupCandidates.map((candidate) => {
                  const joined = model.groupMembers.includes(candidate.entityId);
                  const level = candidate.volume ?? null;
                  return (
                    <div key={candidate.entityId} className={clsx('panel-media-member', joined && 'is-on')}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={joined}
                        className={clsx('panel-media-speaker', joined && 'is-on')}
                        onClick={() => onAction({ type: 'group', member: candidate.entityId, joined: !joined })}
                      >
                        <span className="panel-media-tick" aria-hidden="true">
                          {joined ? <Check size={14} strokeWidth={3} /> : null}
                        </span>
                        <span>
                          <b>{candidate.name}</b>
                          {candidate.roomName ? <span>{candidate.roomName}</span> : null}
                        </span>
                      </button>
                      {joined && level !== null && live ? (
                        <GlassSlider
                          className="panel-media-member-volume"
                          variant="bar"
                          size="compact"
                          tone="neutral"
                          label={partWords('mediaMemberVolume', { name: candidate.name })}
                          value={level}
                          valueText={`${level}%`}
                          commit="release"
                          onValueChange={(next) => setMemberVolume(candidate.entityId, next)}
                        />
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </>
          ) : null}
          {spotifyDevices ? (
            <>
              {zoneTitle(canGroup ? partWords('mediaSpotifyDevices') : names.where, canGroup ? null : partWords('mediaSpotifyDevices'), canGroup)}
              <div className="panel-media-speakers">
                {model.sources.map((source) => {
                  const here = model.source === source;
                  return (
                    <button key={source} type="button" role="radio" aria-checked={here} className={clsx('panel-media-speaker', here && 'is-on')} onClick={() => onAction({ type: 'source', source })}>
                      <span className="panel-media-tick" aria-hidden="true">
                        {here ? <Check size={14} strokeWidth={3} /> : <Smartphone size={14} strokeWidth={2.2} />}
                      </span>
                      <span>
                        <b>{source}</b>
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : null}
        </>
      );
    }
    if (zone === 'queue') {
      const ready = queue.status === 'ready' ? queue.value : null;
      return (
        <>
          {zoneTitle(names.queue, partWords('mediaQueueNote'))}
          {queue.status === 'loading' ? (
            <span className="panel-media-wait"><GlassLoader size="sm" /></span>
          ) : !ready ? (
            <p className="panel-media-empty"><b>{partWords('mediaLibraryFailed')}</b></p>
          ) : (
            <div className="panel-media-list">
              {ready.now ? (
                <div className="panel-media-item is-now">
                  {thumb(ready.now.thumbnail, Volume2)}
                  <span>
                    <b>{ready.now.title}</b>
                    <span>{[partWords('mediaQueueNow'), ready.now.artist].filter(Boolean).join(' · ')}</span>
                  </span>
                </div>
              ) : null}
              {ready.next ? (
                <button type="button" className="panel-media-item" onClick={() => onAction({ type: 'next' })}>
                  {thumb(ready.next.thumbnail, Music)}
                  <span>
                    <b>{ready.next.title}</b>
                    <span>{[partWords('mediaQueueNext'), ready.next.artist].filter(Boolean).join(' · ')}</span>
                  </span>
                </button>
              ) : (
                <p className="panel-media-item-note">{partWords('mediaQueueEmpty')}</p>
              )}
            </div>
          )}
        </>
      );
    }
    if (zone === 'library') {
      const level = library.level;
      return (
        <>
          {library.depth > 1 && level ? (
            // On a phone the page above says the folder and goes back; on a wide screen one ‹ with the name does both.
            titled ? (
              <button type="button" className="panel-media-crumb is-title" aria-label={partWords('mediaBackTo', { name: library.parentTitle ?? names.library })} onClick={library.back}>
                <ChevronLeft size={18} strokeWidth={2.4} aria-hidden="true" />
                <b>{level.title}</b>
              </button>
            ) : null
          ) : (
            zoneTitle(level?.title ?? names.library)
          )}
          {library.loading ? (
            <span className="panel-media-wait"><GlassLoader size="sm" /></span>
          ) : library.failed ? (
            <p className="panel-media-empty">
              <b>{partWords('mediaLibraryFailed')}</b>
              <button type="button" className="panel-media-retry" onClick={library.retry}>{partWords('mediaRetry')}</button>
            </p>
          ) : level && level.items.length > 0 ? (
            <div className="panel-media-list">
              {level.items.map((item) => (
                <div key={`${item.type}:${item.id}`} className="panel-media-item">
                  <button
                    type="button"
                    className="panel-media-item-main"
                    onClick={() => (item.canExpand ? library.openItem(item) : item.canPlay ? playItem(item, false) : undefined)}
                    aria-label={item.canExpand ? undefined : partWords('mediaPlayItem', { name: item.title })}
                  >
                    {thumb(item.thumbnail, itemIcon(item))}
                    <span>
                      <b>{item.title}</b>
                      {kindName(item.kind) ? <span>{kindName(item.kind)}</span> : null}
                    </span>
                  </button>
                  {item.canPlay && item.canExpand ? (
                    <button type="button" className="panel-media-item-key" aria-label={partWords('mediaPlayItem', { name: item.title })} onClick={() => playItem(item, false)}>
                      <Play size={16} strokeWidth={2.4} aria-hidden="true" />
                    </button>
                  ) : null}
                  {item.canPlay && model.supports.enqueue ? (
                    <button type="button" className="panel-media-item-key" aria-label={partWords('mediaEnqueue', { name: item.title })} onClick={() => playItem(item, true)}>
                      <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <p className="panel-media-empty"><b>{partWords('mediaLibraryEmpty')}</b></p>
          )}
        </>
      );
    }
    if (zone === 'source') {
      return (
        <>
          {zoneTitle(dt('mediaSourceLabel'), partWords('mediaSourceNote', { name: model.name }))}
          <GlassChips<string> size="dialog" ariaLabel={dt('mediaSourceLabel')} options={model.sources.map((source) => ({ value: source, label: source }))} value={model.source} onChange={(source) => onAction({ type: 'source', source })} />
        </>
      );
    }
    return (
      <>
        {zoneTitle(dt('mediaTabAudio'), partWords('mediaAudioNote', { name: model.name }))}
        <GlassChips<string> size="dialog" ariaLabel={dt('mediaSoundMode')} options={model.soundModes.map((mode) => ({ value: mode, label: mode }))} value={model.soundMode} onChange={(mode) => onAction({ type: 'sound_mode', mode })} />
      </>
    );
  };

  return (
<div className="panel-media-zone">{body()}</div>
  );
}

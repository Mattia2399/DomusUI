import type { MockEntityState } from '../../../types/ha';
import {
  MEDIA_FEATURE_PAUSE,
  MEDIA_FEATURE_SEEK,
  MEDIA_FEATURE_VOLUME_SET,
  MEDIA_FEATURE_VOLUME_MUTE,
  MEDIA_FEATURE_PREVIOUS_TRACK,
  MEDIA_FEATURE_NEXT_TRACK,
  MEDIA_FEATURE_TURN_ON,
  MEDIA_FEATURE_TURN_OFF,
  MEDIA_FEATURE_PLAY_MEDIA,
  MEDIA_FEATURE_VOLUME_STEP,
  MEDIA_FEATURE_SELECT_SOURCE,
  MEDIA_FEATURE_STOP,
  MEDIA_FEATURE_CLEAR_PLAYLIST,
  MEDIA_FEATURE_PLAY,
  MEDIA_FEATURE_SHUFFLE_SET,
  MEDIA_FEATURE_SELECT_SOUND_MODE,
  MEDIA_FEATURE_BROWSE_MEDIA,
  MEDIA_FEATURE_REPEAT_SET,
  MEDIA_FEATURE_GROUPING,
  MEDIA_FEATURE_ANNOUNCE,
  MEDIA_FEATURE_ENQUEUE,
  MEDIA_FEATURE_SEARCH_MEDIA,
} from '../../widgets/mediaCardModel';
import { normalizeMediaPlayerStateKey } from '../../../utils/mediaPlayerState';
import { normalizeLower, toBoolean, toStringArray, toTrimmedString } from './mainBoardValueUtils';

export const MEDIA_COMMAND_TTL_MS = 8000;

export type MediaRepeatMode = 'off' | 'all' | 'one';

export function resolveMediaState(value: string | undefined) {
  return normalizeMediaPlayerStateKey(value);
}

export function resolveMediaRepeatMode(value: unknown): MediaRepeatMode {
  const normalized = normalizeLower(toTrimmedString(value));
  if (normalized === 'one' || normalized === 'single' || normalized === 'track' || normalized === '1') {
    return 'one';
  }
  if (normalized === 'all' || normalized === 'playlist' || normalized === 'on' || normalized === 'true') {
    return 'all';
  }
  return 'off';
}

export type MediaOutputKind = 'speaker' | 'tv' | 'cast';

export function inferMediaOutputKind(value: string | undefined): MediaOutputKind {
  const normalized = normalizeLower(value);
  if (
    normalized.includes('tv') ||
    normalized.includes('television') ||
    normalized.includes('chromecast')
  ) {
    return 'tv';
  }
  if (
    normalized.includes('cast') ||
    normalized.includes('airplay') ||
    normalized.includes('google home')
  ) {
    return 'cast';
  }
  return 'speaker';
}

export function formatMediaPlayerEntityLabel(entityId: string) {
  const slug = entityId
    .replace(/^media_player\./, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  if (!slug) {
    return entityId;
  }
  return slug.replace(/\b\w/g, (char) => char.toUpperCase());
}

export function resolveLiveMediaPosition(
  basePosition: number,
  duration: number,
  state: string | undefined,
  updatedAt: number | undefined,
  nowMs: number,
) {
  if (!(duration > 0)) {
    return 0;
  }
  const safeBase = Math.max(0, Math.min(duration, Math.round(basePosition || 0)));
  const mediaState = (state ?? '').trim().toLowerCase();
  if (mediaState !== 'playing' || !updatedAt || nowMs <= updatedAt) {
    return safeBase;
  }
  const elapsedSeconds = Math.floor((nowMs - updatedAt) / 1000);
  if (elapsedSeconds <= 0) {
    return safeBase;
  }
  return Math.max(0, Math.min(duration, safeBase + elapsedSeconds));
}

export function resolveMediaCapabilities(entity?: MockEntityState) {
  if (!entity) {
    return {
      supportsSeek: true,
      supportsVolume: true,
      supportsMute: true,
      supportsNextTrack: true,
      supportsPreviousTrack: true,
      supportsPower: true,
      supportsShuffle: true,
      supportsRepeat: true,
      supportsSelectSource: true,
      supportsGrouping: true,
      supportsStop: true,
      supportsClearPlaylist: true,
      supportsVolumeStep: true,
      supportsPlayMedia: true,
      supportsSelectSoundMode: true,
      supportsBrowseMedia: true,
      supportsAnnounce: true,
      supportsEnqueue: true,
      supportsSearchMedia: true,
    };
  }

  const rawSupported = entity.rawAttributes?.supported_features;
  const fromRaw = typeof rawSupported === 'number' ? rawSupported : undefined;
  const features =
    typeof entity.supportedFeatures === 'number'
      ? entity.supportedFeatures
      : fromRaw ?? 0;

  return {
    supportsSeek: (features & MEDIA_FEATURE_SEEK) !== 0 || typeof entity.mediaDuration === 'number',
    supportsVolume: (features & MEDIA_FEATURE_VOLUME_SET) !== 0 || typeof entity.volumeLevel === 'number',
    supportsMute:
      features === 0 ||
      (features & MEDIA_FEATURE_VOLUME_MUTE) !== 0 ||
      typeof entity.mediaMuted === 'boolean' ||
      typeof entity.rawAttributes?.is_volume_muted === 'boolean',
    supportsNextTrack: (features & MEDIA_FEATURE_NEXT_TRACK) !== 0,
    supportsPreviousTrack: (features & MEDIA_FEATURE_PREVIOUS_TRACK) !== 0,
    supportsPower:
      (features & MEDIA_FEATURE_TURN_ON) !== 0 ||
      (features & MEDIA_FEATURE_TURN_OFF) !== 0 ||
      (features & MEDIA_FEATURE_PLAY) !== 0 ||
      (features & MEDIA_FEATURE_PAUSE) !== 0,
    supportsShuffle:
      (features & MEDIA_FEATURE_SHUFFLE_SET) !== 0 ||
      typeof toBoolean(entity.rawAttributes?.shuffle) === 'boolean',
    supportsRepeat:
      (features & MEDIA_FEATURE_REPEAT_SET) !== 0 ||
      ['off', 'all', 'one'].includes(normalizeLower(toTrimmedString(entity.rawAttributes?.repeat))),
    supportsSelectSource:
      (features & MEDIA_FEATURE_SELECT_SOURCE) !== 0 ||
      toStringArray(entity.rawAttributes?.source_list).length > 0,
    supportsGrouping:
      (features & MEDIA_FEATURE_GROUPING) !== 0 ||
      toStringArray(entity.rawAttributes?.group_members).length > 0,
    supportsStop: (features & MEDIA_FEATURE_STOP) !== 0,
    supportsClearPlaylist: (features & MEDIA_FEATURE_CLEAR_PLAYLIST) !== 0,
    supportsVolumeStep: (features & MEDIA_FEATURE_VOLUME_STEP) !== 0,
    supportsPlayMedia: (features & MEDIA_FEATURE_PLAY_MEDIA) !== 0,
    supportsSelectSoundMode:
      (features & MEDIA_FEATURE_SELECT_SOUND_MODE) !== 0 ||
      toStringArray(entity.rawAttributes?.sound_mode_list).length > 0,
    supportsBrowseMedia: (features & MEDIA_FEATURE_BROWSE_MEDIA) !== 0,
    supportsAnnounce: (features & MEDIA_FEATURE_ANNOUNCE) !== 0,
    supportsEnqueue: (features & MEDIA_FEATURE_ENQUEUE) !== 0,
    supportsSearchMedia: (features & MEDIA_FEATURE_SEARCH_MEDIA) !== 0,
  };
}

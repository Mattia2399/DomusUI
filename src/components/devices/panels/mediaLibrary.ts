import React from 'react';
import type { MediaModel } from '../model/media';
import type { PanelServices } from './panelServicesContext';

/*
 * What the player can show beyond the song (punto 35, docs/design/sezioni/lettore-musicale.html):
 * the library Home Assistant can browse for a player, and what plays next when Music Assistant says it.
 * Both are asked of Home Assistant only while their part of the player is open.
 */

export type MediaBrowseItem = {
  id: string;
  type: string;
  title: string;
  /** "Playlist", "Album", ... as Home Assistant names the class; null when it says nothing useful. */
  kind: string | null;
  /** For a folder: the class of what it holds ("playlist", "artist"...), to draw it when it has no cover. */
  contents: string | null;
  thumbnail: string | null;
  canPlay: boolean;
  canExpand: boolean;
};

export type MediaBrowseLevel = { id: string | null; type: string | null; title: string; items: MediaBrowseItem[] };

type BrowseResponse = {
  title?: unknown;
  media_class?: unknown;
  children_media_class?: unknown;
  media_content_id?: unknown;
  media_content_type?: unknown;
  can_play?: unknown;
  can_expand?: unknown;
  thumbnail?: unknown;
  children?: unknown;
};

const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null);

/** A thumbnail the page can load by itself: an address of its own, not a path of Home Assistant that needs a sign-in. */
export function usableThumbnail(value: unknown) {
  const url = text(value);
  return url && /^https:\/\//.test(url) ? url : null;
}

function itemOf(raw: BrowseResponse): MediaBrowseItem | null {
  const id = text(raw.media_content_id);
  const type = text(raw.media_content_type);
  const title = text(raw.title);
  if (id === null || type === null || title === null) return null;
  const kind = text(raw.media_class);
  return {
    id,
    type,
    title,
    kind: kind && kind !== 'directory' && kind !== 'app' ? kind : null,
    contents: text(raw.children_media_class),
    thumbnail: usableThumbnail(raw.thumbnail),
    canPlay: raw.can_play === true,
    canExpand: raw.can_expand === true,
  };
}

export function browseLevelOf(response: unknown, fallbackTitle: string): MediaBrowseLevel {
  const raw = (response && typeof response === 'object' ? response : {}) as BrowseResponse;
  const children = Array.isArray(raw.children) ? (raw.children as BrowseResponse[]) : [];
  return {
    id: text(raw.media_content_id),
    type: text(raw.media_content_type),
    title: text(raw.title) ?? fallbackTitle,
    items: children.map(itemOf).filter((item): item is MediaBrowseItem => item !== null),
  };
}

type Loaded<T> = { status: 'loading' } | { status: 'error' } | { status: 'ready'; value: T };

/** The library of a player, a level at a time: the levels opened stay, so ‹ goes back without asking again. */
export function useMediaBrowse(services: PanelServices | null, model: MediaModel, open: boolean, rootTitle: string) {
  const [levels, setLevels] = React.useState<MediaBrowseLevel[]>([]);
  const [state, setState] = React.useState<Loaded<null>>({ status: 'loading' });
  const asked = React.useRef(0);

  const load = React.useCallback(
    async (target: { id: string; type: string } | null, title: string, replace: boolean) => {
      if (!services) return;
      const ticket = ++asked.current;
      setState({ status: 'loading' });
      const response = await services
        .callApi(
          {
            type: 'media_player/browse_media',
            entity_id: model.entityId,
            ...(target ? { media_content_id: target.id, media_content_type: target.type } : {}),
          },
          { reportError: false },
        )
        .catch(() => null);
      if (ticket !== asked.current) return;
      if (!response) {
        setState({ status: 'error' });
        return;
      }
      const level = browseLevelOf(response, title);
      // A top that holds only one folder (one service, say Spotify) is a step for nothing: open that folder in its place.
      const only = level.items.length === 1 ? level.items[0] : null;
      if (replace && only && only.canExpand && !only.canPlay) {
        void load({ id: only.id, type: only.type }, rootTitle, true);
        return;
      }
      setLevels((current) => (replace ? [level] : [...current, level]));
      setState({ status: 'ready', value: null });
    },
    [services, model.entityId, rootTitle],
  );

  const back = React.useCallback(() => {
    asked.current += 1;
    setState({ status: 'ready', value: null });
    setLevels((current) => current.slice(0, -1));
  }, []);

  React.useEffect(() => {
    if (!open || levels.length > 0) return;
    void load(null, rootTitle, true);
  }, [open, levels.length, load, rootTitle]);

  React.useEffect(() => {
    // Another player: its library starts again from the top.
    setLevels([]);
  }, [model.entityId]);

  return {
    level: levels[levels.length - 1] ?? null,
    depth: levels.length,
    parentTitle: levels.length > 1 ? levels[levels.length - 2].title : null,
    loading: state.status === 'loading',
    failed: state.status === 'error',
    openItem: (item: MediaBrowseItem) => void load({ id: item.id, type: item.type }, item.title, false),
    back,
    retry: () => {
      const last = levels[levels.length - 1];
      void load(last && last.id && last.type ? { id: last.id, type: last.type } : null, last?.title ?? rootTitle, levels.length <= 1);
    },
  };
}

export type MediaQueueItem = { title: string; artist: string | null; thumbnail: string | null };
export type MediaQueue = { now: MediaQueueItem | null; next: MediaQueueItem | null };

function queueItemOf(raw: unknown): MediaQueueItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as { name?: unknown; image?: unknown; media_item?: { name?: unknown; image?: unknown; artists?: unknown } };
  const media = item.media_item && typeof item.media_item === 'object' ? item.media_item : {};
  const artists = Array.isArray(media.artists) ? media.artists : [];
  const first = artists[0] as { name?: unknown } | string | undefined;
  const title = text(media.name) ?? text(item.name);
  if (!title) return null;
  return {
    title,
    artist: typeof first === 'string' ? text(first) : text(first?.name),
    thumbnail: usableThumbnail(item.image) ?? usableThumbnail(media.image),
  };
}

/** The answer of music_assistant.get_queue: the queue of each player asked, by its entity. */
export function queueOf(response: unknown, entityId: string): MediaQueue | null {
  if (!response || typeof response !== 'object') return null;
  const outer = (response as { response?: unknown }).response ?? response;
  const queue = (outer as Record<string, unknown>)[entityId];
  if (!queue || typeof queue !== 'object') return null;
  const value = queue as { current_item?: unknown; next_item?: unknown };
  return { now: queueItemOf(value.current_item), next: queueItemOf(value.next_item) };
}

/** What plays now and next, asked again when the song changes. */
export function useMediaQueue(services: PanelServices | null, model: MediaModel, open: boolean) {
  const [state, setState] = React.useState<Loaded<MediaQueue>>({ status: 'loading' });
  React.useEffect(() => {
    if (!open || !services || model.queue !== 'music_assistant') return undefined;
    let stale = false;
    void services
      .callApi(
        {
          type: 'call_service',
          domain: 'music_assistant',
          service: 'get_queue',
          service_data: { entity_id: model.entityId },
          return_response: true,
        },
        { reportError: false },
      )
      .catch(() => null)
      .then((response) => {
        if (stale) return;
        const queue = queueOf(response, model.entityId);
        setState(queue ? { status: 'ready', value: queue } : { status: 'error' });
      });
    return () => {
      stale = true;
    };
  }, [open, services, model.entityId, model.queue, model.title]);
  return state;
}

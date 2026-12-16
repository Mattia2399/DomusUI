import { useMemo } from 'react';
import { useI18n, type AppLocale } from './I18nProvider';

/* The words of Dove suona, Coda and Libreria of the player: they load with those parts, not with the player. */

const it = {
  mediaSourceNote: 'Cosa suona su {name}',
  mediaAudioNote: 'Modalità del suono di {name}',
  mediaWhereNote: 'Tocca per far suonare anche le altre',
  mediaSpotifyDevices: 'Altri dispositivi Spotify: la musica si sposta lì',
  mediaMemberVolume: 'Volume di {name}',
  mediaQueueNow: 'Adesso',
  mediaQueueNext: 'Dopo',
  mediaQueueNote: 'Music Assistant dice a Domus il brano di adesso e il prossimo. Tocca il prossimo per passare a quello.',
  mediaQueueEmpty: 'Dopo questo brano non c’è altro',
  mediaLibraryEmpty: 'Qui non c’è niente da ascoltare',
  mediaLibraryFailed: 'La libreria non risponde',
  mediaRetry: 'Riprova',
  mediaBackTo: 'Torna a {name}',
  mediaPlayItem: 'Fai partire {name}',
  mediaEnqueue: 'Aggiungi {name} in coda',
  mediaKindPlaylist: 'Playlist',
  mediaKindAlbum: 'Album',
  mediaKindArtist: 'Artista',
  mediaKindTrack: 'Brano',
  mediaKindPodcast: 'Podcast',
  mediaKindRadio: 'Radio',
};

type MediaPartsKey = keyof typeof it;

const en: Record<MediaPartsKey, string> = {
  mediaSourceNote: 'What plays on {name}',
  mediaAudioNote: 'Sound mode of {name}',
  mediaWhereNote: 'Tap to play on the others too',
  mediaSpotifyDevices: 'Other Spotify devices: the music moves there',
  mediaMemberVolume: 'Volume of {name}',
  mediaQueueNow: 'Now',
  mediaQueueNext: 'Next',
  mediaQueueNote: 'Music Assistant tells Domus the song playing now and the next one. Tap the next one to skip to it.',
  mediaQueueEmpty: 'Nothing comes after this song',
  mediaLibraryEmpty: 'Nothing to listen to here',
  mediaLibraryFailed: 'The library does not respond',
  mediaRetry: 'Try again',
  mediaBackTo: 'Back to {name}',
  mediaPlayItem: 'Play {name}',
  mediaEnqueue: 'Add {name} to the queue',
  mediaKindPlaylist: 'Playlist',
  mediaKindAlbum: 'Album',
  mediaKindArtist: 'Artist',
  mediaKindTrack: 'Song',
  mediaKindPodcast: 'Podcast',
  mediaKindRadio: 'Radio',
};

const fr: Record<MediaPartsKey, string> = {
  mediaSourceNote: 'Ce qui joue sur {name}',
  mediaAudioNote: 'Mode audio de {name}',
  mediaWhereNote: 'Touchez pour jouer aussi sur les autres',
  mediaSpotifyDevices: 'Autres appareils Spotify : la musique s’y déplace',
  mediaMemberVolume: 'Volume de {name}',
  mediaQueueNow: 'Maintenant',
  mediaQueueNext: 'Ensuite',
  mediaQueueNote: 'Music Assistant indique à Domus le morceau en cours et le suivant. Touchez le suivant pour y passer.',
  mediaQueueEmpty: 'Rien après ce morceau',
  mediaLibraryEmpty: 'Rien à écouter ici',
  mediaLibraryFailed: 'La bibliothèque ne répond pas',
  mediaRetry: 'Réessayer',
  mediaBackTo: 'Retour à {name}',
  mediaPlayItem: 'Lancer {name}',
  mediaEnqueue: 'Ajouter {name} à la file',
  mediaKindPlaylist: 'Playlist',
  mediaKindAlbum: 'Album',
  mediaKindArtist: 'Artiste',
  mediaKindTrack: 'Morceau',
  mediaKindPodcast: 'Podcast',
  mediaKindRadio: 'Radio',
};

const CATALOGS: Record<AppLocale, Record<MediaPartsKey, string>> = { it, en, fr };

export function useMediaPartsWords() {
  const { locale } = useI18n();
  return useMemo(() => {
    const catalog = CATALOGS[locale] ?? it;
    return (key: MediaPartsKey, params?: Record<string, string | number>) => {
      const text = catalog[key];
      return params ? text.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? '')) : text;
    };
  }, [locale]);
}

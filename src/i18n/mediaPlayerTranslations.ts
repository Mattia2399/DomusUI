import { useMemo } from 'react';
import { useI18n, type AppLocale } from './I18nProvider';

/* The words of the player: they load with it, without the words of the panels of each device. */

const it = {
  mediaPausedOn: 'In pausa su',
  mediaChoose: 'Scegli cosa ascoltare da Sorgente',
  mediaOffTitle: 'Il lettore è spento',
  mediaOffNote: 'Tocca l’accensione in alto per riaccenderlo',
  mediaMuteIt: 'Togli l’audio',
  mediaUnmute: 'Riattiva l’audio',
  mediaMuted: 'Muto',
  mediaWhere: 'Dove suona',
  mediaQueue: 'Coda',
  mediaLibrary: 'Libreria',
};

type MediaKey = keyof typeof it;

const en: Record<MediaKey, string> = {
  mediaPausedOn: 'Paused on',
  mediaChoose: 'Choose what to listen to from Source',
  mediaOffTitle: 'The player is off',
  mediaOffNote: 'Tap the power button above to turn it back on',
  mediaMuteIt: 'Mute',
  mediaUnmute: 'Unmute',
  mediaMuted: 'Muted',
  mediaWhere: 'Where it plays',
  mediaQueue: 'Queue',
  mediaLibrary: 'Library',
};

const fr: Record<MediaKey, string> = {
  mediaPausedOn: 'En pause sur',
  mediaChoose: 'Choisissez quoi écouter depuis Source',
  mediaOffTitle: 'Le lecteur est éteint',
  mediaOffNote: 'Touchez le bouton d’alimentation en haut pour le rallumer',
  mediaMuteIt: 'Couper le son',
  mediaUnmute: 'Rétablir le son',
  mediaMuted: 'Muet',
  mediaWhere: 'Où ça joue',
  mediaQueue: 'File d’attente',
  mediaLibrary: 'Bibliothèque',
};

const CATALOGS: Record<AppLocale, Record<MediaKey, string>> = { it, en, fr };

export function useMediaPlayerWords() {
  const { locale } = useI18n();
  return useMemo(() => {
    const catalog = CATALOGS[locale] ?? it;
    return (key: MediaKey, params?: Record<string, string | number>) => {
      const text = catalog[key];
      return params ? text.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? '')) : text;
    };
  }, [locale]);
}

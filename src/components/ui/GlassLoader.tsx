/*
 * Adapted from Uiverse.io by mobinkakei - https://uiverse.io/mobinkakei/pink-deer-76
 * MIT License, Copyright (c) mobinkakei (Mobeen)
 */
import type { CSSProperties } from 'react';
import clsx from 'clsx';
import { useI18n } from '../../i18n/I18nProvider';
import { functionLookOf, type DomusFunctionId } from '../../navigation/functionIcons';
import './glassLoader.css';

export type GlassLoaderFunction = DomusFunctionId;

/** `md` is the loader of a page (86 px); `sm` is the ring inside a button. */
export type GlassLoaderSize = 'md' | 'sm';

export type GlassLoaderProps = {
  /** The function whose page is loading: its colour and its icon in the middle. Without it, the three rings of the app. */
  fn?: GlassLoaderFunction;
  size?: GlassLoaderSize;
  /** After 3 s: the one sentence under the rings (DeferredGlassLoader sets it). */
  slow?: boolean;
  /** The name for the screen reader, when "Caricamento di {funzione}" does not fit. Never shown. */
  label?: string;
  className?: string;
};

const ring = (name: 'outer' | 'middle' | 'inner', box: number, radius: number) => (
  <svg className={`glass-loader-ring is-${name}`} viewBox={`0 0 ${box} ${box}`} aria-hidden="true" focusable="false">
    <circle className="is-back" cx={box / 2} cy={box / 2} r={radius} />
    <circle className="is-front" cx={box / 2} cy={box / 2} r={radius} />
  </svg>
);

/**
 * The one loading indicator of the app (REGOLE-app.md §10, caricamenti.html "Anelli con icona"):
 * two rings that chase each other in the colour of the function, its icon still in the middle;
 * three rings in the colour of the app when no function is given. No text, only a name for the
 * screen reader. The small size is a single ring for buttons, in the colour of their text (or of the
 * function); the button says it is busy.
 */
export function GlassLoader({ fn, size = 'md', slow = false, label, className }: GlassLoaderProps) {
  const { t } = useI18n();
  const small = size === 'sm';
  const look = fn ? functionLookOf(fn) : null;
  const style = look ? ({ '--glass-loader-color': look.color } as CSSProperties) : undefined;

  if (small) {
    return (
      <span className={clsx('glass-loader', className)} data-size="sm" style={style} aria-hidden="true">
        {ring('outer', 18, 7.5)}
      </span>
    );
  }

  const Icon = look?.icon;
  const name = label ?? (look ? t('common.loadingOf', { name: t(look.name) }) : t('common.loading'));
  return (
    <span
      className={clsx('glass-loader', className)}
      data-size="md"
      data-fn={fn}
      style={style}
      role="status"
      aria-label={name}
      aria-live="polite"
    >
      {ring('outer', 86, 40)}
      {ring('middle', 60, 27)}
      {Icon ? (
        <span className="glass-loader-icon" aria-hidden="true">
          <Icon size={26} strokeWidth={2.2} />
        </span>
      ) : (
        ring('inner', 34, 14)
      )}
      {slow ? (
        <span className="glass-loader-slow" data-text={t('common.loadingSlow')}>
          {t('common.loadingSlow')}
        </span>
      ) : null}
    </span>
  );
}

export default GlassLoader;

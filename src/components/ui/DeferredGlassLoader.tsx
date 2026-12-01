import { useEffect, useLayoutEffect, useState } from 'react';
import GlassLoader, { type GlassLoaderFunction } from './GlassLoader';

type DeferredGlassLoaderProps = {
  /** The function whose page is loading (rings with its icon); without it, the three rings of the app. */
  fn?: GlassLoaderFunction;
  /** The name for the screen reader, when "Caricamento di {funzione}" does not fit. Never shown. */
  label?: string;
  delayMs?: number;
  /** From the start: then the one sentence "Ci vuole un po’ più del solito…" comes under the rings. */
  slowAfterMs?: number;
  overlay?: boolean;
};

/*
 * One wait often passes from a loader to the next (the code of a page, then its data): when the same
 * loader comes back within HANDOFF_MS it goes on from where it was, shown at once and with the same
 * 3 s, so the rings do not blink and the sentence does not start again.
 */
const HANDOFF_MS = 250;
let lastWait: { key: string; startedAt: number; endedAt: number } | null = null;
/*
 * The loaders on screen now. The next loader is drawn while the one it replaces is still there (React
 * puts the new tree in place before the old one goes, as when the code of a page arrives), so it takes
 * the wait from here; lastWait covers a loader that came back a moment later.
 */
const liveWaits: Array<{ key: string; startedAt: number }> = [];

function startOf(key: GlassLoaderFunction | undefined) {
  const now = Date.now();
  if (!key) return now;
  const live = liveWaits.find((wait) => wait.key === key);
  if (live) return live.startedAt;
  return lastWait && lastWait.key === key && now - lastWait.endedAt <= HANDOFF_MS ? lastWait.startedAt : now;
}

/**
 * The loader of a page or of a sheet that opens over everything (REGOLE-app.md §10): nothing for the
 * first 200 ms, so a page that arrives at once shows no loader; then the rings, in the middle of where
 * the content will be; after 3 s the sentence under them.
 */
export function DeferredGlassLoader({
  fn,
  label,
  delayMs = 200,
  slowAfterMs = 3000,
  overlay = false,
}: DeferredGlassLoaderProps) {
  const key = fn;
  const [startedAt] = useState(() => startOf(key));
  const elapsed = () => Date.now() - startedAt;
  const [isVisible, setIsVisible] = useState(() => elapsed() >= delayMs);
  const [isSlow, setIsSlow] = useState(() => elapsed() >= slowAfterMs);

  useEffect(() => {
    if (isVisible) return undefined;
    const timer = window.setTimeout(() => setIsVisible(true), Math.max(0, delayMs - elapsed()));
    return () => window.clearTimeout(timer);
  }, [delayMs, isVisible]);

  useEffect(() => {
    if (isSlow) return undefined;
    const timer = window.setTimeout(() => setIsSlow(true), Math.max(0, slowAfterMs - elapsed()));
    return () => window.clearTimeout(timer);
  }, [slowAfterMs, isSlow]);

  // While it is on screen, and when it goes, the next loader of the same function takes over the wait.
  useLayoutEffect(() => {
    if (!key) return undefined;
    const wait = { key, startedAt };
    liveWaits.push(wait);
    return () => {
      liveWaits.splice(liveWaits.indexOf(wait), 1);
      lastWait = { key, startedAt, endedAt: Date.now() };
    };
  }, [key, startedAt]);

  return (
    <div
      data-testid="deferred-glass-loader"
      data-visible={isVisible ? 'true' : 'false'}
      aria-busy="true"
      className={
        overlay
          ? `fixed inset-0 z-[230] flex items-center justify-center transition-[background-color,backdrop-filter] duration-200 motion-reduce:transition-none ${
              isVisible
                ? 'pointer-events-auto bg-[color:var(--ui-scrim)] backdrop-blur-xl'
                : 'pointer-events-auto bg-transparent'
            }`
          : 'flex h-full min-h-0 flex-1 items-center justify-center'
      }
    >
      <div
        className={`transition-opacity duration-200 motion-reduce:transition-none ${
          isVisible ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        aria-hidden={!isVisible}
      >
        {isVisible ? <GlassLoader fn={fn} label={label} slow={isSlow} /> : null}
      </div>
    </div>
  );
}

export default DeferredGlassLoader;

import React, { useEffect, useRef, useState } from 'react';
import type { HaEntityRegistryEntry } from '../../services/haRegistryPresentation';
import type { MockEntityStateMap } from '../../types/ha';
import { domusUpdateView, isDomusUpdateEntity, runningVersionOf, sameVersion } from '../../services/domusUpdate';
import { settleDomusUpdate, useDomusUpdateFlow } from '../../services/domusUpdateFlow';

// The notice itself (glass, icons, words) loads only when there is something to say.
const DomusUpdateNoticeView = React.lazy(() => import('./DomusUpdateNoticeView'));
// The update that runs by itself: loaded before it starts (preloadDomusUpdateProgress), so it never waits
// for files that the download has just replaced.
const loadDomusUpdateProgress = () => import('./DomusUpdateProgress');
const DomusUpdateProgress = React.lazy(loadDomusUpdateProgress);
export const preloadDomusUpdateProgress = () => loadDomusUpdateProgress();

const DISMISSED_KEY = 'domus.updateNotice.dismissed';

function readDismissed() {
  try {
    return window.sessionStorage.getItem(DISMISSED_KEY);
  } catch {
    return null;
  }
}

function writeDismissed(value: string) {
  try {
    window.sessionStorage.setItem(DISMISSED_KEY, value);
  } catch {
    // A browser that keeps nothing hides it only until the next render of the app.
  }
}

/** Where Domus stands on this screen, from the update entity of HACS and the page itself (domusUpdate.ts). */
export function domusUpdateOnScreen(haStates: MockEntityStateMap, entityRegistry: readonly HaEntityRegistryEntry[], search: string | undefined) {
  const platformOf = new Map(entityRegistry.map((entry) => [entry.entityId, entry.platform]));
  const entityId = Object.keys(haStates).find((id) => isDomusUpdateEntity(id, haStates[id]?.rawAttributes, platformOf.get(id)));
  const attributes = entityId ? haStates[entityId]?.rawAttributes : undefined;
  return domusUpdateView({
    frontend: __APP_VERSION__,
    running: runningVersionOf(search),
    entity: entityId ? { entityId, installed: attributes?.installed_version, latest: attributes?.latest_version } : null,
  });
}

export type DomusUpdateNoticeProps = {
  haStates: MockEntityStateMap;
  entityRegistry: readonly HaEntityRegistryEntry[];
  /** Who may restart Home Assistant sees "Serve il riavvio"; the others could do nothing about it. */
  canManageSystem: boolean;
  /** Aggiornamenti e diagnostica, where Home Assistant is restarted. */
  onOpenUpdates: () => void;
};

/**
 * Domus is newer than the page on screen (roadmap 6d): over every page, not only in Aggiornamenti e
 * diagnostica, because a wall panel stays open for days. "Nuova versione pronta · Ricarica" for everyone;
 * "Serve il riavvio · Apri" for who manages the system. Hidden by its X until the next version.
 */
export function DomusUpdateNotice({ haStates, entityRegistry, canManageSystem, onOpenUpdates }: DomusUpdateNoticeProps) {
  const [dismissed, setDismissed] = useState(readDismissed);
  const flow = useDomusUpdateFlow();
  // The new version on screen ends the update, whatever step the page that started it had reached.
  // The steps run on Aggiornamenti e diagnostica (useDomusUpdateDriver): a page that reloaded in the
  // middle opens it again, under the progress screen.
  const reopenedRef = useRef(false);
  // Not when the new version is already on screen: that ends the update just below, on the Home.
  const running = Boolean(flow && flow.step !== 'done' && flow.step !== 'open' && !sameVersion(__APP_VERSION__, flow.target));
  useEffect(() => {
    if (!running || reopenedRef.current) return;
    reopenedRef.current = true;
    onOpenUpdates();
  }, [onOpenUpdates, running]);
  useEffect(() => {
    if (flow) settleDomusUpdate(__APP_VERSION__, runningVersionOf(typeof window === 'undefined' ? undefined : window.location.search));
  }, [flow]);
  const domus = domusUpdateOnScreen(haStates, entityRegistry, typeof window === 'undefined' ? undefined : window.location.search);
  if (flow) {
    return (
      <React.Suspense fallback={null}>
        <DomusUpdateProgress flow={flow} />
      </React.Suspense>
    );
  }
  const kind = domus.needsRestart && canManageSystem ? 'restart' : domus.needsReload ? 'reload' : null;
  if (!kind) return null;
  const key = `${kind}:${domus.installed ?? domus.current ?? ''}`;
  if (dismissed === key) return null;
  const dismiss = () => {
    writeDismissed(key);
    setDismissed(key);
  };
  return (
    <React.Suspense fallback={null}>
      <DomusUpdateNoticeView kind={kind} domus={domus} onOpenUpdates={onOpenUpdates} onDismiss={dismiss} />
    </React.Suspense>
  );
}

export default DomusUpdateNotice;

import React from 'react';
import DeferredGlassLoader from '../components/ui/DeferredGlassLoader';

const IrrigationPage = React.lazy(() => import('./IrrigationPage'));

function navigateTo(path) {
  if (typeof window === 'undefined') return;
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (current === path) return;
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

/**
 * @typedef {Object} IrrigationRouteProps
 * @property {boolean=} canConfigureApps
 * @property {string | null=} currentUserId
 * @property {'real' | 'demo'=} runtimeMode
 * @property {boolean=} suppressBrowserNavigation
 * @property {string=} navigationRoute
 * @property {boolean=} haConnected
 * @property {Record<string, unknown>=} haStates
 * @property {string[]=} haEntityIds
 * @property {string=} haUrl
 * @property {string=} haToken
 * @property {(domain: string, service: string, serviceData?: Record<string, unknown>) => Promise<unknown>} [onCallService]
 * @property {(message: Record<string, unknown>, options?: { reportError?: boolean }) => Promise<unknown>} [onCallApi]
 * @property {(message: Record<string, unknown>, callback: (event: unknown) => void) => Promise<() => void>} [onSubscribeApi]
 * @property {(notification: unknown) => void} [onNotify]
 * @property {(path: string) => void} [onNavigate]
 */

/**
 * Legacy module boundary used by MainBoard. The gallery and its preview apps
 * are gone; this boundary now loads only the Irrigation function.
 * @param {IrrigationRouteProps} [props]
 */
export function IrrigationRoute({
  canConfigureApps = false,
  currentUserId = null,
  runtimeMode = 'real',
  suppressBrowserNavigation = false,
  navigationRoute = '',
  haConnected = false,
  haStates = {},
  haEntityIds = [],
  haUrl = '',
  haToken = '',
  onCallService,
  onCallApi,
  onSubscribeApi,
  onNotify,
  onNavigate,
} = {}) {
  const navigate = (path) => {
    if (onNavigate) onNavigate(path);
    else if (!suppressBrowserNavigation) navigateTo(path);
  };

  return (
    <div className="relative h-full min-h-0 w-full overflow-hidden bg-transparent">
      <React.Suspense fallback={<DeferredGlassLoader fn="irrigation" />}>
        <IrrigationPage
          canConfigureApps={canConfigureApps}
          currentUserId={currentUserId}
          runtimeMode={runtimeMode}
          haConnected={haConnected}
          haStates={haStates}
          haEntityIds={haEntityIds}
          haUrl={haUrl}
          haToken={haToken}
          onCallService={onCallService}
          onCallApi={onCallApi}
          onSubscribeApi={onSubscribeApi}
          onNotify={onNotify}
          navigationRoute={navigationRoute}
          originRoute={null}
          onNavigate={navigate}
        />
      </React.Suspense>
    </div>
  );
}

export default IrrigationRoute;

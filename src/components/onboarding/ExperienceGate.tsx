import React, { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import {
  isDemoRouteAllowed,
  readSetupJourney,
  saveSetupJourney,
  type SetupJourney,
} from '../../services/setupJourney';
import GlassLoader from '../ui/GlassLoader';
import DeferredGlassLoader from '../ui/DeferredGlassLoader';
import { loaderFunctionOfRoute } from '../../navigation/functionRoutes';
import LazyLoadBoundary from '../common/LazyLoadBoundary';
// Only the appearance hook: the setup screens load on their own, with setup.
import { useDeviceAppearance } from './deviceAppearance';
import { ArrowLeft, Languages } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import { IS_SITE_DEMO, siteInstallUrl } from '../../config/siteDemo';

const loadOnboardingExperience = () => import('./OnboardingExperience');
const OnboardingExperience = React.lazy(() =>
  loadOnboardingExperience().then((module) => ({ default: module.OnboardingExperience })),
);
const DemoLockedRoute = React.lazy(() =>
  import('./DemoLockedRoute').then((module) => ({ default: module.DemoLockedRoute })),
);
const DashboardPage = React.lazy(() => import('../../pages/Home'));

export function isSetupRoute(pathname: string) {
  const normalized = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  return normalized === '/setup' || normalized.startsWith('/setup/');
}

export function redirectFormerGalleryRoute(pathname: string): string | null {
  const normalized = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  if (normalized === '/appgallery/irrigation' || normalized.startsWith('/appgallery/irrigation/')) {
    return normalized.replace('/appgallery/irrigation', '/irrigation');
  }
  if (normalized === '/appgallery' || normalized === '/appgalley' || normalized === '/devices'
    || normalized === '/appgallery/technical' || normalized.startsWith('/appgallery/technical/')
    || normalized === '/appgallery/pool' || normalized.startsWith('/appgallery/pool/')) {
    return '/casa';
  }
  return null;
}

export function shouldForceCompletedConfiguration(
  pathname: string,
  phase: SetupJourney['phase'],
  search = '',
) {
  if (!isSetupRoute(pathname) || phase !== 'done') return false;
  return new URLSearchParams(search).get('reconnect') === '1';
}

/**
 * The first run shows the three app rings as soon as its lazy screen starts loading.
 *
 * A page of the app (`pathname`) starts with the loader of that page at once: the rings with the icon
 * of its function (REGOLE-app.md §10, /security → the shield), where the page will show its own. When
 * it goes, the loader of the page takes over the same wait without a gap (DeferredGlassLoader).
 */
function DashboardLoading({ pathname }: { pathname?: string }) {
  const appearance = useDeviceAppearance();
  const page = pathname !== undefined;
  return (
    <div
      data-testid="app-start-loading"
      className={`apple-bg-main flex min-h-[100dvh] items-center justify-center ${page ? 'glass-loader-start-area' : ''} ${
        appearance === 'light' ? 'dashboard-theme-light' : 'dashboard-theme-dark'
      }`}
    >
      {page ? <DeferredGlassLoader fn={loaderFunctionOfRoute(pathname)} delayMs={0} /> : <GlassLoader />}
    </div>
  );
}

export function ExperienceGate() {
  const { locale, t } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();
  const [journey, setJourney] = useState<SetupJourney>(() => {
    return readSetupJourney(window.localStorage, {
      embedded: window.parent !== window,
    });
  });
  const handleJourneyChange = useCallback((next: SetupJourney) => setJourney(next), []);
  const setupRoute = isSetupRoute(location.pathname);
  const [connectingFromDemo, setConnectingFromDemo] = useState(false);
  // From the Demo, connecting the home starts at the address (inside the panel, at the reading).
  const connectFromDemo = useCallback(() => {
    // On the website the Demo cannot connect a home: it shows how to install Domus UI.
    if (IS_SITE_DEMO) {
      window.location.assign(siteInstallUrl(locale));
      return;
    }
    const embedded = window.parent !== window;
    setConnectingFromDemo(true);
    setJourney(saveSetupJourney({
      phase: embedded ? 'scan' : 'connect',
      mode: 'real',
      connectionMethod: embedded ? 'panel' : 'direct',
    }, window.localStorage));
  }, [locale]);
  const demoAsksToConnect = journey.phase === 'done' && journey.mode === 'demo' && setupRoute;
  const forceConfiguration = shouldForceCompletedConfiguration(
    location.pathname,
    journey.phase,
    location.search,
  );
  const formerGalleryDestination = redirectFormerGalleryRoute(location.pathname);

  useEffect(() => {
    if (journey.phase === 'done' && journey.mode === 'demo' && location.pathname === '/') {
      navigate('/home', { replace: true });
    }
  }, [journey.mode, journey.phase, location.pathname, navigate]);

  useEffect(() => {
    if (demoAsksToConnect) connectFromDemo();
  }, [connectFromDemo, demoAsksToConnect]);

  useEffect(() => {
    if (journey.phase === 'done' && formerGalleryDestination) {
      navigate(`${formerGalleryDestination}${location.search}${location.hash}`, { replace: true });
    }
  }, [formerGalleryDestination, journey.phase, location.hash, location.search, navigate]);

  if (demoAsksToConnect) return <DashboardLoading />;

  if (journey.phase !== 'done' || (setupRoute && forceConfiguration)) {
    return (
      <LazyLoadBoundary fallback={<DashboardLoading />}>
        <OnboardingExperience
          journey={journey}
          onJourneyChange={handleJourneyChange}
          forceConfiguration={forceConfiguration}
          offerResume={!connectingFromDemo}
        />
      </LazyLoadBoundary>
    );
  }

  if (formerGalleryDestination) {
    return <DashboardLoading pathname={formerGalleryDestination} />;
  }

  if (journey.mode === 'demo' && !isDemoRouteAllowed(location.pathname)) {
    return (
      <LazyLoadBoundary fallback={<DashboardLoading />}>
        <DemoLockedRoute
          pathname={location.pathname}
          onConnect={() => {
            connectFromDemo();
            navigate('/setup');
          }}
        />
      </LazyLoadBoundary>
    );
  }

  const localizedRoutes = ['/home', '/rooms', '/consumi', '/settings', '/profile', '/support', '/setup', '/irrigation'];
  const normalizedPath = location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
  const routeIsLocalized = normalizedPath === '/' || localizedRoutes.some(
    (path) => normalizedPath === path || normalizedPath.startsWith(`${path}/`),
  );
  if (locale !== 'it' && !routeIsLocalized) {
    return (
      <main className="apple-bg-main flex min-h-[100dvh] items-center justify-center px-5 py-10 text-[color:var(--ui-text-primary)]">
        <section className="liquid-glass-panel w-full max-w-lg rounded-[2rem] border border-[color:var(--ui-border)] p-7 text-center shadow-2xl sm:p-10">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[color:var(--ui-fill-secondary)] text-[color:var(--ui-accent)]"><Languages size={22} /></span>
          <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[color:var(--ui-text-tertiary)]">{t('route.comingSoon.eyebrow')}</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">{t('route.comingSoon.title')}</h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[color:var(--ui-text-secondary)]">{t('route.comingSoon.description')}</p>
          <button type="button" onClick={() => navigate('/home')} className="glass-button mx-auto mt-7 inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold">
            <ArrowLeft size={16} /> {t('route.comingSoon.back')}
          </button>
        </section>
      </main>
    );
  }

  return (
    <LazyLoadBoundary fallback={<DashboardLoading pathname={location.pathname} />}>
      <DashboardPage />
    </LazyLoadBoundary>
  );
}

export default ExperienceGate;

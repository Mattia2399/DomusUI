import React from 'react';
import DashboardSidePanel from '../ui/DashboardSidePanel';
import { GlassSkeleton } from '../ui/GlassSkeleton';
import { useI18n } from '../../i18n/I18nProvider';

/*
 * The notifications panel loads the first time it is opened, not with the Dashboard, so that it
 * stays out of the Dashboard chunk. Once loaded it stays mounted, so closing it animates as before.
 * Used by the bell of the side bar (LeftSidebar) and by the bell of the phone (XsNotificationBell).
 */

const DashboardNotificationsPanel = React.lazy(() => import('./DashboardNotificationsPanel'));

export function LazyDashboardNotificationsPanel({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const [wanted, setWanted] = React.useState(isOpen);
  if (isOpen && !wanted) setWanted(true);
  if (!wanted) return null;
  return (
    <React.Suspense fallback={isOpen ? (
      <DashboardSidePanel isOpen onClose={onClose} title={t('notifications.title')} zIndex={220}>
        <GlassSkeleton shape="rows" />
      </DashboardSidePanel>
    ) : null}>
      <DashboardNotificationsPanel isOpen={isOpen} onClose={onClose} />
    </React.Suspense>
  );
}

export default LazyDashboardNotificationsPanel;

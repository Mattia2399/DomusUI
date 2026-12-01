import React from 'react';
import { Bell } from 'lucide-react';
import { useNotifications } from '../../context/NotificationProvider';
import { LazyDashboardNotificationsPanel } from './LazyDashboardNotificationsPanel';
import { useI18n } from '../../i18n/I18nProvider';
import { PageHeaderButton } from '../ui/PageHeader';

export function XsNotificationBell() {
  const { t } = useI18n();
  const [isNotificationsOpen, setIsNotificationsOpen] = React.useState(false);
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const { unreadCount } = useNotifications();
  const badgeValue = unreadCount > 99 ? '99+' : `${unreadCount}`;

  return (
    <>
      {/* The same round glass button of every page (PageHeader, REGOLE-app.md §2). */}
      <PageHeaderButton
        ref={triggerRef}
        label={t('navigation.notifications.open')}
        icon={<Bell />}
        expanded={isNotificationsOpen}
        onClick={() => setIsNotificationsOpen(true)}
        badge={unreadCount > 0 ? (
          <span className="absolute -right-1 -top-1 min-w-[1.15rem] rounded-full bg-[color:var(--ui-danger)] px-1 text-center text-[10px] font-semibold leading-[1.15rem] text-[color:var(--ui-danger-contrast)] shadow-[0_0_0_2px_var(--ui-bg-elevated)]">
            {badgeValue}
          </span>
        ) : null}
      />

      <LazyDashboardNotificationsPanel
        isOpen={isNotificationsOpen}
        onClose={() => {
          setIsNotificationsOpen(false);
          window.setTimeout(() => triggerRef.current?.focus(), 0);
        }}
      />
    </>
  );
}

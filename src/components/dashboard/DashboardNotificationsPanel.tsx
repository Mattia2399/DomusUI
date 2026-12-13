import React from 'react';
import { Bell, Trash2 } from 'lucide-react';
import { useNotifications } from '../../context/NotificationProvider';
import { GlassSheet } from '../ui/GlassSheet';
import { GlassButton } from '../ui/GlassButton';
import { GlassInvite } from '../ui/GlassInvite';
import { GlassList } from '../ui/GlassList';
import { PageHeaderButton } from '../ui/PageHeader';
import { useResponsiveSheetLayout } from '../ui/useResponsiveSheetLayout';
import GlassSegmented from '../ui/GlassSegmented';
import { NotificationLiquidItem } from './NotificationLiquidItem';
import { useI18n } from '../../i18n/I18nProvider';
import './dashboardNotifications.css';

type NotificationFilter = 'all' | 'unread' | 'alert';

type DashboardNotificationsPanelProps = {
  isOpen: boolean;
  onClose: () => void;
};

export function DashboardNotificationsPanel({
  isOpen,
  onClose,
}: DashboardNotificationsPanelProps) {
  const { t } = useI18n();
  const layout = useResponsiveSheetLayout();
  const notificationFilters: Array<{ value: NotificationFilter; label: string }> = [
    { value: 'all', label: t('notifications.filter.all') },
    { value: 'unread', label: t('notifications.filter.unread') },
    { value: 'alert', label: t('notifications.filter.alerts') },
  ];
  const [filter, setFilter] = React.useState<NotificationFilter>('all');
  const {
    notifications,
    unreadCount,
    removeNotification,
    clearNotifications,
    markNotificationAsRead,
    markAllAsRead,
  } = useNotifications();
  const alertCount = notifications.filter((notification) => notification.type === 'alert').length;
  const visibleNotifications = notifications.filter((notification) => {
    if (filter === 'unread') return !notification.read;
    if (filter === 'alert') return notification.type === 'alert';
    return true;
  });
  const emptyTitle = notifications.length === 0
    ? t('notifications.empty.none')
    : filter === 'unread'
      ? t('notifications.empty.read')
      : filter === 'alert'
        ? t('notifications.empty.alerts')
        : t('notifications.empty.none');
  const emptyDescription = notifications.length === 0
    ? t('notifications.empty.description')
    : t('notifications.empty.filtered');
  const alertsSummary = alertCount > 0
    ? ` · ${alertCount} ${t(alertCount === 1 ? 'notifications.status.alert.one' : 'notifications.status.alert.many')}`
    : '';

  return (
    <GlassSheet
      isOpen={isOpen}
      onClose={onClose}
      title={t('notifications.title')}
      detail={unreadCount > 0
        ? t('notifications.status.summary', {
            unread: unreadCount,
            readLabel: t(unreadCount === 1 ? 'notifications.status.read.one' : 'notifications.status.read.many'),
            alerts: alertsSummary,
          })
        : t('notifications.status.updated')}
      closeLabel={t('notifications.close')}
      layout={layout}
      zIndex={220}
    >
      <div className="notifications-content">
        <GlassSegmented<NotificationFilter>
          ariaLabel={t('notifications.filter.aria')}
          options={notificationFilters}
          value={filter}
          onChange={setFilter}
        />
        {notifications.length > 0 ? (
          <div className="notifications-actions">
            {unreadCount > 0 ? (
              <GlassButton variant="soft" size="compact" onClick={markAllAsRead}>
                {t('notifications.markAllRead')}
              </GlassButton>
            ) : null}
            <PageHeaderButton label={t('notifications.clearAll')} icon={<Trash2 />} onClick={clearNotifications} />
          </div>
        ) : null}
        {visibleNotifications.length === 0 ? (
          <GlassInvite title={emptyTitle} text={emptyDescription} icon={<Bell />} />
        ) : (
          <GlassList ariaLabel={t('notifications.title')}>
            <ul className="notifications-list">
              {visibleNotifications.map((notification) => (
                <NotificationLiquidItem
                  key={notification.id}
                  notification={notification}
                  onRead={markNotificationAsRead}
                  onRemove={removeNotification}
                />
              ))}
            </ul>
          </GlassList>
        )}
      </div>
    </GlassSheet>
  );
}

export default DashboardNotificationsPanel;

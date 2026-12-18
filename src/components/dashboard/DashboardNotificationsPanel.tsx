import React from 'react';
import { Bell, Check, CheckCheck, Trash2 } from 'lucide-react';
import { useNotifications } from '../../context/NotificationProvider';
import { GlassSheet } from '../ui/GlassSheet';
import { GlassButton } from '../ui/GlassButton';
import { GlassList } from '../ui/GlassList';
import { GlassListRow } from '../ui/GlassListRow';
import { useResponsiveSheetLayout } from '../ui/useResponsiveSheetLayout';
import GlassSegmented from '../ui/GlassSegmented';
import { NotificationLiquidItem, type DashboardNotification } from './NotificationLiquidItem';
import { useI18n } from '../../i18n/I18nProvider';
import { useAttentionBridge } from '../homeAttention/attentionBridge';
import { AttentionRow, SEVERITY_ORDER, useItemNote } from '../homeAttention/AttentionRow';
import './dashboardNotifications.css';

type NotificationFilter = 'all' | 'unread';

type DashboardNotificationsPanelProps = {
  isOpen: boolean;
  onClose: () => void;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const startOfDay = (time: number) => {
  const day = new Date(time);
  day.setHours(0, 0, 0, 0);
  return day.getTime();
};

/**
 * The sheet of the bell (centro-notifiche.html, foglio A, 17/12): «Adesso», what in the house needs a look
 * now, above «Notifiche», what happened, newest first and grouped by day.
 */
export function DashboardNotificationsPanel({ isOpen, onClose }: DashboardNotificationsPanelProps) {
  const { t, formatDate } = useI18n();
  const layout = useResponsiveSheetLayout();
  const attention = useAttentionBridge();
  const noteOf = useItemNote();
  const [filter, setFilter] = React.useState<NotificationFilter>('all');
  const { notifications, unreadCount, clearNotifications, markNotificationAsRead, markAllAsRead } = useNotifications();
  const list = notifications as DashboardNotification[];
  const visible = list.filter((notification) => filter === 'all' || !notification.read);

  const now = (
    [...attention.items].sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity))
  );
  const today = startOfDay(Date.now());
  const dayOf = (notification: DashboardNotification) => {
    const created = typeof notification.createdAt === 'number' ? notification.createdAt : Date.now();
    const day = startOfDay(created);
    if (day === today) return t('avvisi.today');
    if (day === today - DAY_MS) return t('avvisi.yesterday');
    return formatDate(created, { day: 'numeric', month: 'long' });
  };
  const days: Array<{ label: string; items: DashboardNotification[] }> = [];
  visible.forEach((notification) => {
    const label = dayOf(notification);
    const last = days[days.length - 1];
    if (last?.label === label) last.items.push(notification);
    else days.push({ label, items: [notification] });
  });

  return (
    <GlassSheet
      isOpen={isOpen}
      onClose={onClose}
      title={t('avvisi.title')}
      closeLabel={t('avvisi.close')}
      layout={layout}
      zIndex={220}
    >
      <div className="notifications-content">
        {attention.live ? (
          <GlassList caption={t('avvisi.now')} ariaLabel={t('avvisi.now')}>
            {now.length === 0 ? (
              <GlassListRow
                title={t('avvisi.now.empty')}
                note={t('avvisi.now.emptyNote')}
                icon={<Check size={17} strokeWidth={2.4} />}
                iconShape="square"
                iconColor="var(--ui-success)"
              />
            ) : (
              now.map((item) => (
                <AttentionRow
                  key={item.id}
                  item={item}
                  note={noteOf(item, attention.now)}
                  onOpen={attention.actions?.open}
                  onSnooze={(target, preset) => attention.actions?.snooze(target, preset)}
                  onIgnore={(target) => attention.actions?.ignore(target)}
                />
              ))
            )}
          </GlassList>
        ) : null}

        <section className="notifications-part" aria-label={t('avvisi.notifications')}>
          <div className="notifications-head">
            <h3>{t('avvisi.notifications')}</h3>
            <GlassSegmented<NotificationFilter>
              ariaLabel={t('notifications.filter.aria')}
              options={[
                { value: 'all', label: t('avvisi.filter.all') },
                { value: 'unread', label: unreadCount ? t('avvisi.filter.newCount', { count: unreadCount }) : t('avvisi.filter.new') },
              ]}
              value={filter}
              onChange={setFilter}
            />
          </div>
          {list.length > 0 ? (
            <div className="notifications-actions">
              {unreadCount > 0 ? (
                <GlassButton variant="soft" size="compact" onClick={markAllAsRead}>
                  <CheckCheck size={15} aria-hidden="true" />
                  {t('avvisi.readAll')}
                </GlassButton>
              ) : null}
              <GlassButton variant="soft" size="compact" className="notifications-clear" onClick={clearNotifications}>
                <Trash2 size={15} aria-hidden="true" />
                {t('avvisi.clear')}
              </GlassButton>
            </div>
          ) : null}
          {days.length === 0 ? (
            <GlassList ariaLabel={t('avvisi.notifications')}>
              <GlassListRow
                title={list.length ? t('avvisi.empty.new') : t('avvisi.empty.none')}
                note={t('avvisi.empty.note')}
                icon={<Bell size={17} strokeWidth={2.2} />}
                iconShape="square"
                tone="tool"
              />
            </GlassList>
          ) : (
            days.map((day) => (
              <GlassList key={day.label} caption={day.label} ariaLabel={day.label}>
                <ul className="notifications-list">
                  {day.items.map((notification) => (
                    <NotificationLiquidItem key={notification.id} notification={notification} onRead={markNotificationAsRead} />
                  ))}
                </ul>
              </GlassList>
            ))
          )}
        </section>
        {attention.demo ? <p className="attention-demo-note">{t('attention.demoNote')}</p> : null}
      </div>
    </GlassSheet>
  );
}

export default DashboardNotificationsPanel;

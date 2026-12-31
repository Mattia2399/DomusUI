import React from 'react';
import clsx from 'clsx';
import { Bell, Check, CheckCheck, Trash2 } from 'lucide-react';
import { useNotifications } from '../../context/NotificationProvider';
import { GlassSheet } from '../ui/GlassSheet';
import { GlassButton } from '../ui/GlassButton';
import { GlassList } from '../ui/GlassList';
import { GlassEmpty } from '../ui/GlassEmpty';
import { useResponsiveSheetLayout } from '../ui/useResponsiveSheetLayout';
import GlassSegmented from '../ui/GlassSegmented';
import { NotificationLiquidItem, type DashboardNotification } from './NotificationLiquidItem';
import { useI18n } from '../../i18n/I18nProvider';
import { useAttentionBridge } from '../homeAttention/attentionBridge';
import { AttentionRow, SEVERITY_ORDER, useItemNote } from '../homeAttention/AttentionRow';
import './dashboardNotifications.css';

type NotificationFilter = 'all' | 'unread';
type NotificationTab = 'now' | 'notifications';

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
 * The sheet of the bell (centro-notifiche.html, foglio B, two tabs): «Adesso», what in the house needs a look
 * now, grouped by severity, and «Notifiche», what happened, newest first and grouped by day. It opens on
 * «Adesso» when there is something to look at, otherwise on «Notifiche».
 */
export function DashboardNotificationsPanel({ isOpen, onClose }: DashboardNotificationsPanelProps) {
  const { t, formatDate } = useI18n();
  const layout = useResponsiveSheetLayout();
  const attention = useAttentionBridge();
  const noteOf = useItemNote();
  const [filter, setFilter] = React.useState<NotificationFilter>('all');
  const [chosenTab, setChosenTab] = React.useState<NotificationTab | null>(null);
  React.useEffect(() => {
    if (!isOpen) setChosenTab(null);
  }, [isOpen]);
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

  // Once «Adesso» has been shown, it stays: fixing the last thing must not move the sheet to the other tab.
  React.useEffect(() => {
    if (isOpen && attention.live && chosenTab === null && now.length > 0) setChosenTab('now');
  }, [isOpen, attention.live, chosenTab, now.length]);
  const urgent = now.some((item) => item.severity === 'critical');
  // Without a source of attention there is only one part: the notifications.
  const tab: NotificationTab = attention.live ? chosenTab ?? (now.length ? 'now' : 'notifications') : 'notifications';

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
          <GlassSegmented<NotificationTab>
            ariaLabel={t('avvisi.title')}
            className="notifications-tabs"
            options={[
              {
                value: 'now',
                ariaLabel: now.length ? `${t('avvisi.now')}, ${now.length}` : t('avvisi.now'),
                label: (
                  <>
                    {t('avvisi.now')}
                    {now.length ? <span className={clsx('notifications-count', urgent && 'is-urgent')}>{now.length}</span> : null}
                  </>
                ),
              },
              {
                value: 'notifications',
                ariaLabel: unreadCount ? `${t('avvisi.notifications')}, ${unreadCount}` : t('avvisi.notifications'),
                label: (
                  <>
                    {t('avvisi.notifications')}
                    {unreadCount ? <span className="notifications-count is-unread">{unreadCount}</span> : null}
                  </>
                ),
              },
            ]}
            value={tab}
            onChange={setChosenTab}
          />
        ) : null}

        {tab === 'now' ? (
          now.length === 0 ? (
            <GlassEmpty
              title={t('avvisi.now.empty')}
              note={t('avvisi.now.emptyNote')}
              icon={<Check size={28} strokeWidth={2.4} />}
              iconColor="var(--ui-success)"
            />
          ) : (
            SEVERITY_ORDER.map((severity) => {
              const items = now.filter((item) => item.severity === severity);
              if (!items.length) return null;
              const label = t(`attention.severity.${severity}` as const);
              return (
                <GlassList
                  key={severity}
                  ariaLabel={label}
                  caption={
                    <span className="notifications-cap">
                      <span>{label}</span>
                      <b>{items.length}</b>
                    </span>
                  }
                >
                  {items.map((item) => (
                    <AttentionRow
                      key={item.id}
                      item={item}
                      note={noteOf(item, attention.now)}
                      onOpen={attention.actions?.open}
                      onSnooze={(target, preset) => attention.actions?.snooze(target, preset)}
                      onIgnore={(target) => attention.actions?.ignore(target)}
                    />
                  ))}
                </GlassList>
              );
            })
          )
        ) : (
          <section className="notifications-part" aria-label={t('avvisi.notifications')}>
            <div className="notifications-head">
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
              <GlassEmpty
                title={list.length ? t('avvisi.empty.new') : t('avvisi.empty.none')}
                note={t('avvisi.empty.note')}
                icon={<Bell size={28} strokeWidth={2.2} />}
                tone="tool"
              />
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
        )}
        {attention.demo ? <p className="attention-demo-note">{t('attention.demoNote')}</p> : null}
      </div>
    </GlassSheet>
  );
}

export default DashboardNotificationsPanel;

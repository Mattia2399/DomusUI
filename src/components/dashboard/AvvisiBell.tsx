import { useEffect, useId } from 'react';
import { useNotifications } from '../../context/NotificationProvider';
import { attentionBridge, useAttentionBridge } from '../homeAttention/attentionBridge';
import { LazyDashboardNotificationsPanel } from './LazyDashboardNotificationsPanel';
import { useI18n } from '../../i18n/I18nProvider';
import './avvisiBell.css';

/**
 * What the bell says (centro-notifiche.html, campanella B, 17/12): the number counts the things to fix now,
 * orange or red with danger; a blue dot says there are new notifications to read.
 */
export function useAvvisiCount() {
  const { items } = useAttentionBridge();
  const { unreadCount } = useNotifications();
  return { now: items.length, urgent: items.some((item) => item.severity === 'critical'), unread: unreadCount as number };
}

export function useAvvisiLabel() {
  const { t } = useI18n();
  const { now, unread } = useAvvisiCount();
  const parts = [t('avvisi.bell')];
  if (now) parts.push(t(now === 1 ? 'avvisi.bell.now.one' : 'avvisi.bell.now.many', { count: now }));
  if (unread) parts.push(t(unread === 1 ? 'avvisi.bell.unread.one' : 'avvisi.bell.unread.many', { count: unread }));
  return parts.join(', ');
}

export function AvvisiBadge() {
  const { now, urgent, unread } = useAvvisiCount();
  return (
    <>
      {now ? <span className="avvisi-count" data-urgent={urgent} aria-hidden="true">{now > 99 ? '99+' : now}</span> : null}
      {unread ? <span className="avvisi-dot" data-with-count={now > 0} aria-hidden="true" /> : null}
    </>
  );
}

/** The one sheet of the bell, drawn by the first bell on the page when the phone and the side bar both have one. */
export function AvvisiSheetHost() {
  const id = useId();
  const { host, open } = useAttentionBridge();
  useEffect(() => {
    attentionBridge.claimHost(id);
    return () => attentionBridge.releaseHost(id);
  }, [id]);
  if (host !== id) return null;
  return <LazyDashboardNotificationsPanel isOpen={open} onClose={attentionBridge.closeSheet} />;
}

import {
  BarChart3,
  Check,
  Home,
  Lightbulb,
  MonitorSmartphone,
  Rocket,
  Settings,
  ShieldCheck,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import type { TranslationKey } from '../../i18n/translations';
import { GlassListRow, type GlassListTone } from '../ui/GlassListRow';
import { PageHeaderButton } from '../ui/PageHeader';

export type DashboardNotification = {
  id: string;
  type?: string;
  message?: string;
  createdAt?: number;
  read?: boolean;
};

type NotificationContextId =
  | 'home-assistant'
  | 'security'
  | 'automation'
  | 'devices'
  | 'energy'
  | 'home'
  | 'system';

type NotificationContextMeta = {
  labelKey: TranslationKey | null;
  Icon: LucideIcon;
  tone: GlassListTone;
};

const CONTEXT_META: Record<NotificationContextId, NotificationContextMeta> = {
  'home-assistant': {
    labelKey: null,
    Icon: MonitorSmartphone,
    tone: 'app',
  },
  security: {
    labelKey: 'notifications.context.security',
    Icon: ShieldCheck,
    tone: 'security',
  },
  automation: {
    labelKey: 'notifications.context.automation',
    Icon: Rocket,
    tone: 'tool',
  },
  devices: {
    labelKey: 'notifications.context.devices',
    Icon: Lightbulb,
    tone: 'energy',
  },
  energy: {
    labelKey: 'notifications.context.energy',
    Icon: BarChart3,
    tone: 'energy',
  },
  home: {
    labelKey: 'notifications.context.home',
    Icon: Home,
    tone: 'casa',
  },
  system: {
    labelKey: 'notifications.context.system',
    Icon: Settings,
    tone: 'tool',
  },
};

export function resolveNotificationContext(notification: DashboardNotification): NotificationContextId {
  const message = notification.message?.toLowerCase() ?? '';

  if (/home assistant|riconnession|riconness|connetti|connession|conness/.test(message)) {
    return 'home-assistant';
  }
  if (/allarme|serratur|biometric|autenticaz|passkey|pin|codice|sicurezz|auth/.test(message)) {
    return 'security';
  }
  if (/scena|scene|script|automaz|payload|json/.test(message)) {
    return 'automation';
  }
  if (/consum|energia|corrente|kwh|watt|clima|temperatur/.test(message)) {
    return 'energy';
  }
  if (/luce|luci|switch|interrutt|sensore|camera|dispositivo|entit|entity|shelly/.test(message)) {
    return 'devices';
  }
  if (/casa|stanza|room|area/.test(message)) {
    return 'home';
  }
  return 'system';
}

type NotificationLiquidItemProps = {
  notification: DashboardNotification;
  onRead?: (id: string) => void;
  onRemove?: (id: string) => void;
};

export function NotificationLiquidItem({
  notification,
  onRead,
  onRemove,
}: NotificationLiquidItemProps) {
  const { t, formatDate } = useI18n();
  const notificationId = String(notification.id);
  const context = resolveNotificationContext(notification);
  const meta = CONTEXT_META[context] ?? CONTEXT_META.system;
  const Icon = meta.Icon;
  const message = notification.message?.trim() || t('notifications.item.default');
  const timeLabel = typeof notification.createdAt === 'number' && Number.isFinite(notification.createdAt)
    ? formatDate(notification.createdAt, { hour: '2-digit', minute: '2-digit' })
    : '';
  const isRead = notification.read === true;
  // A thing of «Adesso» that stopped being true: green, with the thing it was (centro-notifiche.html).
  const resolved = notification.type === 'resolved';

  return (
    <li className="notification-row" data-read={isRead}>
      <GlassListRow
        className="notification-row-main"
        title={<span className="notification-row-title">
          {resolved ? t('notifications.context.resolved') : meta.labelKey ? t(meta.labelKey) : 'Home Assistant'}
          {notification.type === 'alert' ? <span className="notification-alert">{t('notifications.item.alert')}</span> : null}
        </span>}
        note={message}
        icon={resolved ? <Check size={17} strokeWidth={2.4} /> : <Icon size={17} strokeWidth={2.2} />}
        iconShape="square"
        tone={notification.type === 'alert' ? 'danger' : meta.tone}
        iconColor={resolved ? 'var(--ui-success)' : undefined}
        value={timeLabel || undefined}
        trailing={!isRead ? <span className="notification-unread" aria-hidden="true" /> : undefined}
        ariaLabel={`${isRead ? t('notifications.item.open') : t('notifications.item.markRead')}: ${message}`}
        onPress={onRead ? () => onRead(notificationId) : undefined}
      />
      {onRemove ? (
        <PageHeaderButton label={t('notifications.item.remove')} icon={<X />} onClick={() => onRemove(notificationId)} />
      ) : null}
    </li>
  );
}

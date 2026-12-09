import { useState, type CSSProperties } from 'react';
import { AlertTriangle, MoreHorizontal, Pencil, Trash2, type LucideIcon } from 'lucide-react';
import { useI18n } from '../../../i18n/I18nProvider';
import {
  DEVICE_STATUS_LABEL,
  TARGET_STATUS_LABEL,
  type PersonalDeviceRow,
} from '../../../services/profileDevicesModel';
import { GlassList } from '../../ui/GlassList';
import { GlassListRow } from '../../ui/GlassListRow';
import { GlassSheet } from '../../ui/GlassSheet';
import GlassSwitch from '../../ui/GlassSwitch';
import NotYourDeviceHelp from './NotYourDeviceHelp';
import {
  DEVICE_KIND_ICON,
  DEVICE_KIND_LABEL,
  DEVICE_STATUS_VISUAL,
  TONE_CLASS,
  type StatusTone,
} from './deviceVisuals';

type PersonalDeviceItemProps = {
  row: PersonalDeviceRow;
  generalEnabled: boolean;
  /** No command can be sent: offline, or another change to this device is running. */
  locked: boolean;
  pending: boolean;
  onToggleNotifications: (value: boolean) => void;
  onRename: () => void;
  onRemove: () => void;
};

/**
 * One compact row per device: what it is, the one thing worth knowing about it
 * right now, and its notification switch. Rename and remove sit behind "⋯".
 */
export function PersonalDeviceItem({
  row,
  generalEnabled,
  locked,
  pending,
  onToggleNotifications,
  onRename,
  onRemove,
}: PersonalDeviceItemProps) {
  const { t } = useI18n();
  const [actionsOpen, setActionsOpen] = useState(false);
  const { device, live, status } = row;
  const kind = live?.kind ?? 'other';
  const KindIcon = DEVICE_KIND_ICON[kind];
  const title = row.title ?? t('profile.devices.unnamed');
  const canNotify = live?.capabilities.notifications === true;

  // A problem first; otherwise a pause, otherwise just which device this is.
  let line: { text: string; tone: StatusTone; icon?: LucideIcon };
  if (status !== 'active') {
    const visual = DEVICE_STATUS_VISUAL[status];
    line = { text: t(DEVICE_STATUS_LABEL[status]), tone: visual.tone, icon: visual.icon };
  } else if (!canNotify) {
    line = { text: t(TARGET_STATUS_LABEL[live?.notificationTargetStatus ?? 'unsupported']), tone: 'warning', icon: AlertTriangle };
  } else if (!generalEnabled && device.notificationsEnabled) {
    // The device keeps its own choice while the general switch is off.
    line = { text: t('profile.devices.notificationsPaused'), tone: 'muted' };
  } else {
    line = { text: row.subtitle ?? t(DEVICE_KIND_LABEL[kind]), tone: 'muted' };
  }
  const LineIcon = line.icon;

  const run = (action: () => void) => {
    setActionsOpen(false);
    action();
  };

  // A row of the list of the Profile (impostazioni.html): the device, its switch and "⋯".
  return (
    <div
      data-testid="personal-device"
      data-device-status={status}
      role="group"
      aria-label={title}
      className="glass-list-row profile-device-row"
    >
      <span className="glass-list-row-icon is-square" data-tone="tool" style={{ '--row-tone': 'var(--fn-tool)' } as CSSProperties} aria-hidden="true">
        <KindIcon size={17} />
      </span>
      <span className="glass-list-row-text">
        <b>{title}</b>
        <span className={`profile-device-line ${TONE_CLASS[line.tone]}`}>
          {LineIcon ? <LineIcon size={13} aria-hidden="true" /> : null}
          <span>{line.text}</span>
        </span>
      </span>
      <GlassSwitch
        checked={device.notificationsEnabled}
        onChange={onToggleNotifications}
        label={t('profile.devices.notificationsAria', { name: title })}
        disabled={locked || !canNotify}
        busy={pending}
        size="compact"
      />
      <button
        type="button"
        onClick={() => setActionsOpen(true)}
        disabled={locked}
        aria-label={t('profile.devices.actions', { name: title })}
        className="profile-device-more"
      >
        <MoreHorizontal size={18} aria-hidden="true" />
      </button>
      <GlassSheet layout="auto" isOpen={actionsOpen} onClose={() => setActionsOpen(false)} title={title}>
        <GlassList ariaLabel={title} footer={<NotYourDeviceHelp />}>
          <GlassListRow
            title={t('profile.devices.rename')}
            icon={<Pencil size={17} />}
            iconShape="square"
            tone="tool"
            ariaLabel={`${t('profile.devices.rename')} ${title}`}
            disabled={locked}
            onPress={() => run(onRename)}
          />
          <GlassListRow
            title={<span className="text-[color:var(--ui-danger)]">{t('profile.devices.remove')}</span>}
            icon={<Trash2 size={17} />}
            iconShape="square"
            tone="danger"
            ariaLabel={`${t('profile.devices.remove')} ${title}`}
            disabled={locked}
            onPress={() => run(onRemove)}
          />
        </GlassList>
      </GlassSheet>
    </div>
  );
}

export default PersonalDeviceItem;

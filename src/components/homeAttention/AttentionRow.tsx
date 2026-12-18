import { Fragment, useState, type CSSProperties } from 'react';
import { Menu, MenuButton, MenuItem, MenuItems, Transition } from '@headlessui/react';
import {
  BatteryLow,
  ChevronRight,
  Clock3,
  DoorOpen,
  Droplets,
  MoreHorizontal,
  EyeOff,
  LockOpen,
  ShieldAlert,
  WifiOff,
  Wrench,
  type LucideIcon,
  Gauge,
} from 'lucide-react';
import type { GlassListTone } from '../ui/GlassListRow';
import {
  formatHomeAttentionDuration,
  type HomeAttentionCategory,
  type HomeAttentionItem,
  type HomeAttentionSeverity,
} from './homeAttentionEngine';
import type { HomeAttentionSnoozePreset } from './homeAttentionSuppressions';
import { useI18n } from '../../i18n/I18nProvider';
import { functionLookOf } from '../../navigation/functionIcons';
import { useCan } from '../../security/AccessControlProvider';
import './homeAttention.css';

/** One thing to look at in the house: the row of «Adesso» in the sheet of the bell (centro-notifiche.html). */
/* Red for danger, orange for what to check, grey for the upkeep (centro-attenzione.html). */
export const SEVERITY_TONE: Record<HomeAttentionSeverity, GlassListTone> = {
  critical: 'danger',
  warning: 'warning',
  info: 'tool',
};
const TONE_COLOR: Partial<Record<GlassListTone, string>> = {
  danger: 'var(--ui-danger)',
  warning: 'var(--ui-warning)',
};

const CATEGORY_ICON: Record<HomeAttentionCategory, LucideIcon> = {
  safety: ShieldAlert,
  security: LockOpen,
  opening: DoorOpen,
  availability: WifiOff,
  battery: BatteryLow,
  configuration: Wrench,
  energy: Gauge,
  irrigation: Droplets,
};

export const SEVERITY_ORDER: HomeAttentionSeverity[] = ['critical', 'warning', 'info'];
const SNOOZE_OPTIONS: HomeAttentionSnoozePreset[] = ['hour', 'evening', 'tomorrow'];

export function AttentionIcon({ item }: { item: HomeAttentionItem }) {
  const Icon = item.feature ? functionLookOf(item.feature).icon : CATEGORY_ICON[item.category] ?? ShieldAlert;
  return <Icon size={17} strokeWidth={2.2} />;
}

/** "Studio · da 18 min", "Soggiorno · 12%": where it is and since when, in one short line. */
export function useItemNote() {
  const { t } = useI18n();
  return (item: HomeAttentionItem, now: number) => {
    const where = item.areaName || item.deviceName;
    if (item.feature) return [where, item.description].filter(Boolean).join(' · ');
    const duration = formatHomeAttentionDuration(item.activeSince, now);
    const detail = item.category === 'battery' && typeof item.value === 'number'
      ? `${Math.round(item.value)}%`
      : duration
        ? t('attention.since', { duration })
        : undefined;
    const parts = [where, detail].filter(Boolean);
    return parts.length ? parts.join(' · ') : item.description;
  };
}

function AttentionMoreMenu({
  item,
  canOpen,
  onOpen,
  onSnooze,
  onIgnore,
}: {
  item: HomeAttentionItem;
  canOpen: boolean;
  onOpen: () => void;
  onSnooze: (preset: HomeAttentionSnoozePreset) => void;
  onIgnore: () => void;
}) {
  const { t } = useI18n();
  const [, refreshMenu] = useState(0);
  const menuNow = Date.now();
  const snoozeLabels: Record<HomeAttentionSnoozePreset, string> = {
    hour: t('attention.snooze.hour'),
    evening: t(new Date(menuNow).getHours() >= 20 ? 'attention.snooze.nextEvening' : 'attention.snooze.evening'),
    tomorrow: t('attention.snooze.tomorrow'),
  };
  return (
    <Menu>
      <MenuButton className="attention-more" onClick={() => refreshMenu((count) => count + 1)} aria-label={t('attention.more.aria', { title: item.title })}>
        <MoreHorizontal size={18} strokeWidth={2.2} aria-hidden="true" />
      </MenuButton>
      <Transition
        as={Fragment}
        enter="transition ease-out duration-150"
        enterFrom="opacity-0 scale-[0.97]"
        enterTo="opacity-100 scale-100"
        leave="transition ease-in duration-100"
        leaveFrom="opacity-100 scale-100"
        leaveTo="opacity-0 scale-[0.97]"
      >
        <MenuItems
          anchor={{ to: 'bottom end', gap: 4, padding: 12 }}
          portal
          className="attention-menu liquid-glass-navigation"
        >
          {canOpen ? (
            <>
              <MenuItem>
                <button type="button" className="attention-menu-item" onClick={onOpen}>
                  <ChevronRight size={18} aria-hidden="true" />
                  {t('attention.open')}
                </button>
              </MenuItem>
              <div className="attention-menu-separator" role="separator" />
            </>
          ) : null}
          {SNOOZE_OPTIONS.map((option) => (
            <MenuItem key={option}>
              <button type="button" className="attention-menu-item" onClick={() => onSnooze(option)}>
                <Clock3 size={18} aria-hidden="true" />
                {snoozeLabels[option]}
              </button>
            </MenuItem>
          ))}
          <div className="attention-menu-separator" role="separator" />
          <MenuItem>
            <button type="button" className="attention-menu-item is-danger" onClick={onIgnore}>
              <EyeOff size={18} aria-hidden="true" />
              {t('attention.ignore.menu')}
            </button>
          </MenuItem>
        </MenuItems>
      </Transition>
    </Menu>
  );
}

export function AttentionRow({
  item,
  note,
  onOpen,
  onSnooze,
  onIgnore,
}: {
  item: HomeAttentionItem;
  note: string;
  onOpen?: (item: HomeAttentionItem) => void;
  onSnooze: (item: HomeAttentionItem, preset: HomeAttentionSnoozePreset) => void;
  onIgnore: (item: HomeAttentionItem) => void;
}) {
  const { t } = useI18n();
  const tone = SEVERITY_TONE[item.severity];
  const canInspectMower = useCan('system.manage');
  const canOpen = Boolean(onOpen && (item.route || item.entityId || item.deviceId))
    && (item.feature !== 'mower' || canInspectMower);
  // Danger is never snoozed nor hidden: it stays until it passes.
  const canSuppress = item.severity !== 'critical';
  const body = (
    <>
      <span
        className="glass-list-row-icon is-square"
        data-tone={tone}
        style={{ '--row-tone': TONE_COLOR[tone] ?? `var(--fn-${tone})` } as CSSProperties}
        aria-hidden="true"
      >
        <AttentionIcon item={item} />
      </span>
      <span className="glass-list-row-text">
        <b>{item.title}</b>
        <span>{note}</span>
      </span>
    </>
  );
  return (
    <div className="glass-list-row attention-row">
      {canOpen ? (
        <button
          type="button"
          className="attention-row-open"
          aria-label={t('attention.check.aria', { title: item.title })}
          onClick={() => onOpen?.(item)}
        >
          {body}
        </button>
      ) : (
        <div className="attention-row-open">{body}</div>
      )}
      {canSuppress ? (
        <AttentionMoreMenu
          item={item}
          canOpen={canOpen}
          onOpen={() => onOpen?.(item)}
          onSnooze={(preset) => onSnooze(item, preset)}
          onIgnore={() => onIgnore(item)}
        />
      ) : null}
    </div>
  );
}


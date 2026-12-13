import { Fragment, useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Menu, MenuButton, MenuItem, MenuItems, Transition } from '@headlessui/react';
import {
  BatteryLow,
  Check,
  ChevronRight,
  Clock3,
  DoorOpen,
  MoreHorizontal,
  EyeOff,
  LockOpen,
  ShieldAlert,
  WifiOff,
  Wrench,
  type LucideIcon,
  Gauge,
} from 'lucide-react';
import { GlassNotice } from '../ui/GlassNotice';
import { GlassList } from '../ui/GlassList';
import { GlassSheet } from '../ui/GlassSheet';
import { useResponsiveSheetLayout } from '../ui/useResponsiveSheetLayout';
import type { GlassListTone } from '../ui/GlassListRow';
import type { HaDeviceRegistryEntry, HaEntityRegistryEntry } from '../../services/haRegistryPresentation';
import type { MockEntityStateMap } from '../../types/ha';
import type { Widget } from '../../types/dashboardModels';
import type { DashboardHouseContext } from '../../services/dashboardHouseContext';
import {
  formatHomeAttentionDuration,
  type HomeAttentionArea,
  type HomeAttentionCategory,
  type HomeAttentionItem,
  type HomeAttentionSeverity,
} from './homeAttentionEngine';
import {
  resolveHomeAttentionSnoozeUntil,
  type HomeAttentionSnoozePreset,
} from './homeAttentionSuppressions';
import { useHomeAttentionItems } from './useHomeAttentionItems';
import { useEnergyAttentionItem, type EnergyAttentionContext } from './energyAttention';
import { useI18n } from '../../i18n/I18nProvider';
import './homeAttention.css';
import { useIrrigationAttention, type IrrigationAttentionConnection } from './useIrrigationAttention';
import { functionLookOf } from '../../navigation/functionIcons';
import { useCan } from '../../security/AccessControlProvider';

type HomeAttentionCenterProps = IrrigationAttentionConnection & {
  runtimeMode: 'real' | 'demo';
  connected: boolean;
  states: MockEntityStateMap;
  entityRegistry?: HaEntityRegistryEntry[];
  deviceRegistry?: HaDeviceRegistryEntry[];
  areas?: HomeAttentionArea[];
  houseContext?: DashboardHouseContext | null;
  widgets?: Widget[];
  onOpenItem?: (item: HomeAttentionItem) => void;
  /** The Energy of the home, for the warning of the meter; absent in the Demo. */
  energy?: EnergyAttentionContext;
};

/* Red for danger, orange for what to check, grey for the upkeep (centro-attenzione.html). */
const SEVERITY_TONE: Record<HomeAttentionSeverity, GlassListTone> = {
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
};

const SEVERITY_ORDER: HomeAttentionSeverity[] = ['critical', 'warning', 'info'];
const SNOOZE_OPTIONS: HomeAttentionSnoozePreset[] = ['hour', 'evening', 'tomorrow'];
const TOAST_MS = 4000;

function AttentionIcon({ item }: { item: HomeAttentionItem }) {
  const Icon = item.feature ? functionLookOf(item.feature).icon : CATEGORY_ICON[item.category] ?? ShieldAlert;
  return <Icon size={17} strokeWidth={2.2} />;
}

/** "Studio · da 18 min", "Soggiorno · 12%": where it is and since when, in one short line. */
function useItemNote() {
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

function AttentionRow({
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

type AttentionToast = { key: number; text: string; itemId: string };

export function HomeAttentionCenter({
  runtimeMode,
  connected,
  states,
  entityRegistry = [],
  deviceRegistry = [],
  areas = [],
  houseContext,
  widgets = [],
  onOpenItem,
  onCallApi,
  onSubscribeApi,
  energy,
}: HomeAttentionCenterProps) {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const [toast, setToast] = useState<AttentionToast | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const layout = useResponsiveSheetLayout();
  const noteOf = useItemNote();
  const irrigation = useIrrigationAttention({ runtimeMode, connected, onCallApi, onSubscribeApi });
  const energyItem = useEnergyAttentionItem(energy);
  const { candidateItems, items, now, suppressItem, restoreItem, pruneSuppressions } = useHomeAttentionItems({
    extraItems: energyItem,
    runtimeMode,
    connected,
    states,
    entityRegistry,
    deviceRegistry,
    areas,
    houseContext,
    widgets,
    irrigation,
  });

  useEffect(() => {
    pruneSuppressions(candidateItems, now);
  }, [candidateItems, now, pruneSuppressions]);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const showToast = (text: string, itemId: string) => {
    window.clearTimeout(toastTimer.current);
    setToast({ key: Date.now(), text, itemId });
    toastTimer.current = window.setTimeout(() => setToast(null), TOAST_MS);
  };

  const toastLayer = toast && typeof document !== 'undefined'
    ? createPortal(
        <div key={toast.key} className="attention-toast page-glass" role="status">
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => {
              restoreItem(toast.itemId);
              window.clearTimeout(toastTimer.current);
              setToast(null);
            }}
          >
            {t('attention.undo')}
          </button>
        </div>,
        document.body,
      )
    : null;

  if (items.length === 0 && !isOpen) {
    return toastLayer;
  }

  const groups = SEVERITY_ORDER
    .map((severity) => ({ severity, items: items.filter((item) => item.severity === severity) }))
    .filter((group) => group.items.length > 0);
  const severityLabels: Record<HomeAttentionSeverity, string> = {
    critical: t('attention.severity.critical'),
    warning: t('attention.severity.warning'),
    info: t('attention.severity.info'),
  };
  const countLabel = items.length === 1
    ? t('attention.count.one')
    : t('attention.count.many', { count: items.length });

  const handleOpenItem = (item: HomeAttentionItem) => {
    setIsOpen(false);
    onOpenItem?.(item);
  };
  const handleSnooze = (item: HomeAttentionItem, preset: HomeAttentionSnoozePreset) => {
    suppressItem(item, 'snooze', resolveHomeAttentionSnoozeUntil(preset));
    showToast(t('attention.toast.snoozed'), item.id);
  };
  const handleIgnore = (item: HomeAttentionItem) => {
    suppressItem(item, 'until_change');
    showToast(t('attention.toast.hidden'), item.id);
  };

  const first = items[0];
  const banner = first ? (
    <GlassNotice
      // At the top of the Dashboard, in its flow, danger too: fixed over the page it covered the buttons above it.
      placement="inline"
      // The glass of the navigation bar of the phone: a command at the top of the Dashboard (10/12/2026).
      surface="bar"
      icon={<AttentionIcon item={first} />}
      tone={SEVERITY_TONE[first.severity]}
      title={first.title}
      note={`${noteOf(first, now)}${items.length > 1 ? ` · +${items.length - 1}` : ''}`}
      action={{ label: t('attention.view'), onPress: () => setIsOpen(true) }}
      onPress={() => setIsOpen(true)}
      pressLabel={t('attention.open.aria', { count: countLabel })}
    />
  ) : null;

  return (
    <div className="attention-banner">
      {banner}
      <GlassSheet
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={t('attention.sheetTitle')}
        closeLabel={t('attention.close')}
        layout={layout}
      >
        <div className="attention-sheet">
          {groups.length === 0 ? (
            <div className="attention-empty">
              <span className="attention-empty-icon" aria-hidden="true">
                <Check size={28} strokeWidth={2.4} />
              </span>
              <b>{t('attention.empty.title')}</b>
              <span>{t('attention.empty.note')}</span>
            </div>
          ) : (
            groups.map((group) => (
              <GlassList key={group.severity} caption={severityLabels[group.severity]} ariaLabel={severityLabels[group.severity]}>
                {group.items.map((item) => (
                  <AttentionRow
                    key={item.id}
                    item={item}
                    note={noteOf(item, now)}
                    onOpen={onOpenItem ? handleOpenItem : undefined}
                    onSnooze={handleSnooze}
                    onIgnore={handleIgnore}
                  />
                ))}
              </GlassList>
            ))
          )}
          {runtimeMode === 'demo' && groups.length > 0 ? (
            <p className="attention-demo-note">{t('attention.demoNote')}</p>
          ) : null}
        </div>
      </GlassSheet>
      {toastLayer}
    </div>
  );
}

export default HomeAttentionCenter;

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GlassNotice } from '../ui/GlassNotice';
import type { HaDeviceRegistryEntry, HaEntityRegistryEntry } from '../../services/haRegistryPresentation';
import type { MockEntityStateMap } from '../../types/ha';
import type { Widget } from '../../types/dashboardModels';
import type { DashboardHouseContext } from '../../services/dashboardHouseContext';
import type { HomeAttentionArea, HomeAttentionItem } from './homeAttentionEngine';
import {
  resolveHomeAttentionSnoozeUntil,
  type HomeAttentionSnoozePreset,
} from './homeAttentionSuppressions';
import { useHomeAttentionItems } from './useHomeAttentionItems';
import { useEnergyAttentionItem, type EnergyAttentionContext } from './energyAttention';
import { useI18n } from '../../i18n/I18nProvider';
import { useNotifications } from '../../context/NotificationProvider';
import './homeAttention.css';
import { useIrrigationAttention, type IrrigationAttentionConnection } from './useIrrigationAttention';
import { AttentionIcon, SEVERITY_TONE, useItemNote } from './AttentionRow';
import { attentionBridge, useAttentionBridge } from './attentionBridge';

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
  /**
   * Whether this instance also draws the banner. MainBoard keeps the centre running on every page with
   * banner={false} and puts <HomeAttentionBanner /> at the top of the Dashboard.
   */
  banner?: boolean;
};

const TOAST_MS = 4000;

type SeenItem = { item: HomeAttentionItem; state: string | undefined };

const stateOf = (states: MockEntityStateMap, entityId: string | undefined) =>
  entityId ? (states[entityId] ?? states[entityId.toLowerCase()])?.state : undefined;

/**
 * An alert also leaves the list when the registries, the cards or the profile arrive or change. It is solved
 * only when its own entity now says something else, and answers.
 */
function isSolved({ item, state }: SeenItem, states: MockEntityStateMap, irrigationKnown: boolean) {
  if (item.category === 'irrigation') return irrigationKnown;
  if (!item.entityId) return true;
  const now = stateOf(states, item.entityId);
  return now !== undefined && now !== state && now !== 'unavailable' && now !== 'unknown';
}

type AttentionToast = { key: number; text: string; itemId: string };

/**
 * Works out what in the house needs a look and shows the most important one as a banner at the top of the
 * Dashboard. The list lives in the sheet of the bell, «Adesso» above the notifications (centro-notifiche.html).
 */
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
  banner = true,
}: HomeAttentionCenterProps) {
  const { t } = useI18n();
  const { addNotification } = useNotifications();
  const [toast, setToast] = useState<AttentionToast | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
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

  // A thing that stops being true leaves «Adesso» and is kept among the notifications, green.
  // Without the states of Home Assistant (start, reconnection) nothing can be said to be solved.
  const canCompare = connected && (runtimeMode === 'demo' || Object.keys(states).length > 0);
  const seen = useRef<Map<string, SeenItem> | null>(null);
  useEffect(() => {
    if (!canCompare) {
      seen.current = null;
      return;
    }
    const current = new Map(candidateItems.map((item) => [item.id, { item, state: stateOf(states, item.entityId) }]));
    const before = seen.current;
    seen.current = current;
    if (!before) return;
    before.forEach((old, id) => {
      if (!current.has(id) && isSolved(old, states, irrigation !== null)) addNotification('resolved', old.item.title);
    });
  }, [addNotification, canCompare, candidateItems, irrigation, states]);

  const showToast = (text: string, itemId: string) => {
    window.clearTimeout(toastTimer.current);
    setToast({ key: Date.now(), text, itemId });
    toastTimer.current = window.setTimeout(() => setToast(null), TOAST_MS);
  };

  const actions = useRef({ onOpenItem, suppressItem, showToast, t });
  actions.current = { onOpenItem, suppressItem, showToast, t };
  useEffect(() => {
    attentionBridge.publish(items, now, runtimeMode === 'demo', {
      open: onOpenItem
        ? (item: HomeAttentionItem) => {
            attentionBridge.closeSheet();
            actions.current.onOpenItem?.(item);
          }
        : undefined,
      snooze: (item: HomeAttentionItem, preset: HomeAttentionSnoozePreset) => {
        actions.current.suppressItem(item, 'snooze', resolveHomeAttentionSnoozeUntil(preset));
        actions.current.showToast(actions.current.t('attention.toast.snoozed'), item.id);
      },
      ignore: (item: HomeAttentionItem) => {
        actions.current.suppressItem(item, 'until_change');
        actions.current.showToast(actions.current.t('attention.toast.hidden'), item.id);
      },
    });
  }, [items, now, runtimeMode, onOpenItem]);
  useEffect(() => () => attentionBridge.unpublish(), []);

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

  if (!banner) return toastLayer;
  return (
    <>
      <HomeAttentionBanner />
      {toastLayer}
    </>
  );
}

/** The banner at the top of the Dashboard: the most important thing of the centre, from the bridge. */
export function HomeAttentionBanner() {
  const { t } = useI18n();
  const noteOf = useItemNote();
  const { live, items, now } = useAttentionBridge();
  const first = items[0];
  if (!live || !first) return null;

  const countLabel = items.length === 1
    ? t('attention.count.one')
    : t('attention.count.many', { count: items.length });

  return (
    <div className="attention-banner">
      <GlassNotice
        // At the top of the Dashboard, in its flow, danger too: fixed over the page it covered the buttons above it.
        placement="inline"
        // The glass of the navigation bar of the phone: a command at the top of the Dashboard (10/12/2026).
        surface="bar"
        icon={<AttentionIcon item={first} />}
        tone={SEVERITY_TONE[first.severity]}
        title={first.title}
        note={`${noteOf(first, now)}${items.length > 1 ? ` · +${items.length - 1}` : ''}`}
        action={{ label: t('attention.view'), onPress: attentionBridge.openSheet }}
        onPress={attentionBridge.openSheet}
        pressLabel={t('attention.open.aria', { count: countLabel })}
      />
    </div>
  );
}

export default HomeAttentionCenter;

import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '../../i18n/I18nProvider';
import type { HaDeviceRegistryEntry, HaEntityRegistryEntry } from '../../services/haRegistryPresentation';
import type { Widget } from '../../types/dashboardModels';
import type { MockEntityStateMap } from '../../types/ha';
import type { DashboardHouseContext } from '../../services/dashboardHouseContext';
import { buildHomeAttentionItems, type HomeAttentionArea, type HomeAttentionItem } from './homeAttentionEngine';
import { useHomeAttentionPreferences } from './homeAttentionPreferences';
import { isHomeAttentionItemSuppressed, useHomeAttentionSuppressions } from './homeAttentionSuppressions';
import type { IrrigationAttentionSnapshot } from './irrigationAttention';

export type UseHomeAttentionItemsOptions = {
  runtimeMode: 'real' | 'demo';
  connected: boolean;
  states: MockEntityStateMap;
  entityRegistry?: HaEntityRegistryEntry[];
  deviceRegistry?: HaDeviceRegistryEntry[];
  areas?: HomeAttentionArea[];
  houseContext?: DashboardHouseContext | null;
  widgets?: Widget[];
  irrigation?: IrrigationAttentionSnapshot | null;
  /** Skip the work while nothing shows the items. */
  enabled?: boolean;
  /** Items the functions add (the meter of Energia), filtered like the others. */
  extraItems?: HomeAttentionItem[];
};

const EMPTY: HomeAttentionItem[] = [];

/**
 * The attention items as the Home shows them: the shared preferences and
 * categories, without the ones snoozed or hidden on this device.
 */
export function useHomeAttentionItems({
  runtimeMode,
  connected,
  states,
  entityRegistry = [],
  deviceRegistry = [],
  areas = [],
  houseContext,
  widgets = [],
  irrigation,
  enabled = true,
  extraItems = EMPTY,
}: UseHomeAttentionItemsOptions) {
  const { locale } = useI18n();
  const [now, setNow] = useState(() => Date.now());
  const { preferences } = useHomeAttentionPreferences(runtimeMode);
  const suppressionState = useHomeAttentionSuppressions(runtimeMode);
  const { suppressions } = suppressionState;
  const nextExpiry = suppressions.reduce((earliest, entry) =>
    entry.mode === 'snooze' && entry.until ? Math.min(earliest, entry.until) : earliest,
  Number.POSITIVE_INFINITY);

  useEffect(() => {
    if (!enabled) return undefined;
    const refresh = () => setNow(Date.now());
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    let minuteTimer: number;
    const tick = () => {
      refresh();
      minuteTimer = window.setTimeout(tick, 60_000 - (Date.now() % 60_000));
    };
    tick();
    // Resume exactly at a snooze deadline, including between minute ticks.
    const deadline = Number.isFinite(nextExpiry)
      ? window.setTimeout(refresh, Math.max(0, Math.min(nextExpiry - Date.now(), 2_147_483_647)))
      : undefined;
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(minuteTimer);
      window.clearTimeout(deadline);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, nextExpiry]);

  const candidateItems = useMemo(
    () =>
      enabled && preferences.enabled
        ? [...buildHomeAttentionItems({
            runtimeMode,
            connected,
            states,
            entityRegistry,
            deviceRegistry,
            areas,
            houseContext,
            widgets,
            now,
            batteryWarningThreshold: preferences.batteryWarningThreshold,
            openingWarningMinutes: preferences.openingWarningMinutes,
            locale,
            irrigation,
          }), ...extraItems].filter((item) => preferences.categories[item.category])
        : EMPTY,
    [areas, connected, deviceRegistry, enabled, entityRegistry, extraItems, houseContext, irrigation, locale, now, preferences, runtimeMode, states, widgets],
  );

  const items = useMemo(
    () => candidateItems.filter((item) => !isHomeAttentionItemSuppressed(item, suppressions, now)),
    [candidateItems, now, suppressions],
  );

  return { candidateItems, items, now, ...suppressionState };
}

import { irrigationFaultOf, irrigationFaultText, type TodayZoneInput } from '../apps/irrigation/irrigationTodayModel';
import { isIrrigationCoreDocument, isIrrigationCoreState, type IrrigationCoreDocument, type IrrigationCoreState } from '../../services/irrigationCoreClient';
import { translateForLocale, type AppLocale } from '../../i18n/I18nProvider';
import type { TranslationKey } from '../../i18n/translations';
import type { MockEntityStateMap } from '../../types/ha';
import type { HomeAttentionItem } from './homeAttentionEngine';

export type IrrigationAttentionSnapshot = { config: IrrigationCoreDocument; state: IrrigationCoreState };
const record = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** Only coherent, server-owned documents can produce irrigation alerts. */
export function irrigationAttentionSnapshot(config: unknown, state: unknown): IrrigationAttentionSnapshot | null {
  if (!isIrrigationCoreDocument(config) || !isIrrigationCoreState(state)
    || config.revision !== state.revision || !Array.isArray(state.history)
    || !config.zones.every((zone) => record(zone) && typeof zone.id === 'string'
      && typeof zone.name === 'string' && typeof zone.entityId === 'string')
    || !state.history.every(record)) return null;
  return { config, state };
}

const timestamp = (value: unknown) => {
  const parsed = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isFinite(parsed) ? parsed : undefined;
};

export function buildIrrigationAttention(snapshot: IrrigationAttentionSnapshot | null | undefined, states: MockEntityStateMap, locale: AppLocale): HomeAttentionItem[] {
  // Without zones nothing can be watered or checked: a latched fault left from a
  // removed configuration must not keep alerting on Home.
  if (!snapshot || snapshot.config.zones.length === 0) return [];
  const { config, state } = snapshot;
  const t = (key: string, values?: Record<string, string | number>) => translateForLocale(locale, key as TranslationKey, values);
  const zones: TodayZoneInput[] = config.zones.map((zone) => {
    const current = states[zone.entityId]?.state?.toLowerCase();
    const valve = ['on', 'open'].includes(current ?? '') ? 'open'
      : ['off', 'closed'].includes(current ?? '') ? 'closed'
        : ['unknown', 'unavailable'].includes(current ?? '') ? 'unavailable' : 'unknown';
    return { id: zone.id, name: zone.name, hasValve: Boolean(zone.entityId), valve };
  });
  const knownZones = new Set(zones.map((zone) => zone.id));
  const history = state.history.filter((entry) => !entry.zoneId || knownZones.has(entry.zoneId));
  const items: HomeAttentionItem[] = [];
  const emit = (fault: ReturnType<typeof irrigationFaultOf>) => {
    const zone = config.zones.find((entry) => entry.id === fault.zoneId);
    const event = [...history].reverse().find((entry) => entry.state === 'failed' && entry.zoneId === fault.zoneId);
    const attributes = zone ? states[zone.entityId]?.rawAttributes : undefined;
    items.push({
      id: `irrigation:${zone?.id ?? 'core'}`, source: 'ha', feature: 'irrigation', route: '/irrigation',
      severity: 'warning', category: 'irrigation',
      ...irrigationFaultText(fault, t), entityId: zone?.entityId || undefined,
      activeSince: timestamp(event?.at) ?? timestamp(attributes?.__last_changed) ?? timestamp(attributes?.last_changed),
    });
  };
  if (state.mode === 'fault') emit(irrigationFaultOf({ zones, history }));
  for (const zone of zones) {
    // Missing entities while a snapshot loads are not evidence of a fault.
    if (zone.hasValve && zone.valve === 'unavailable'
      && !items.some((item) => item.entityId === config.zones.find((entry) => entry.id === zone.id)?.entityId)) {
      emit({ zoneId: zone.id, zoneName: zone.name, reason: 'valveUnavailable', valve: zone.valve });
    }
  }
  return items;
}

import type { MockEntityState } from '../../../types/ha';

/* When an entity last changed, and how long ago in words: the only rules every panel loads. */

export function entityChangedAt(entity: MockEntityState | undefined, key: '__last_changed' | '__last_updated' = '__last_changed') {
  const value = entity?.rawAttributes?.[key];
  const time = typeof value === 'string' ? Date.parse(value) : Number.NaN;
  return Number.isFinite(time) ? time : null;
}

export function formatPanelSpan(ms: number, words: { min: string; hour: string; day: string }) {
  const minutes = Math.max(1, Math.round(ms / 60000));
  if (minutes < 60) return words.min.replace('{n}', String(minutes));
  const hours = Math.round(minutes / 60);
  if (hours < 48) return words.hour.replace('{n}', String(hours));
  return words.day.replace('{n}', String(Math.round(hours / 24)));
}

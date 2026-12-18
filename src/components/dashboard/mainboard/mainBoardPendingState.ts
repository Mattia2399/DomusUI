import type React from 'react';

export const clearTimeoutRegistry = (timeoutRef: React.MutableRefObject<Record<string, number>>) => {
    const timers = timeoutRef.current;
    Object.values(timers).forEach((timeoutId) => window.clearTimeout(timeoutId));
    timeoutRef.current = {};
  };

export const clearTimeoutForEntity = (
    timeoutRef: React.MutableRefObject<Record<string, number>>,
    entityId: string,
  ) => {
    const timeoutId = timeoutRef.current[entityId];
    if (timeoutId === undefined) {
      return;
    }
    window.clearTimeout(timeoutId);
    delete timeoutRef.current[entityId];
  };

export const removePendingEntities = <TPendingEntry,>(
    setPendingByEntity: React.Dispatch<React.SetStateAction<Record<string, TPendingEntry>>>,
    entityIds: string[],
  ) => {
    if (entityIds.length === 0) {
      return;
    }
    setPendingByEntity((current) => {
      let changed = false;
      const next = { ...current };
      entityIds.forEach((entityId) => {
        if (!(entityId in next)) {
          return;
        }
        changed = true;
        delete next[entityId];
      });
      return changed ? next : current;
    });
  };

export const setEntityPendingWithExpiry = <TPendingEntry,>(
    entityId: string,
    entry: TPendingEntry,
    ttlMs: number,
    timeoutRef: React.MutableRefObject<Record<string, number>>,
    setPendingByEntity: React.Dispatch<React.SetStateAction<Record<string, TPendingEntry>>>,
  ) => {
    clearTimeoutForEntity(timeoutRef, entityId);
    setPendingByEntity((current) => ({
      ...current,
      [entityId]: entry,
    }));
    timeoutRef.current[entityId] = window.setTimeout(() => {
      setPendingByEntity((current) => {
        if (!(entityId in current)) {
          return current;
        }
        const next = { ...current };
        delete next[entityId];
        return next;
      });
      delete timeoutRef.current[entityId];
    }, ttlMs);
  };

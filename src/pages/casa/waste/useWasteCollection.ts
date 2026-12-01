import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getWasteCollectionConfig,
  getWasteCollectionPreview,
  saveWasteCollectionConfig,
  testWasteCollectionNotification,
  type WasteCollectionCallApi,
  type WasteCollectionDocument,
  type WasteCollectionPreview,
  type WasteNotificationResult,
} from '../../../services/wasteCollectionClient';
import { foldMappingsIntoAliases, WASTE_PREVIEW_DAYS } from './wasteModel';

export type WasteSaveOutcome = 'saved' | 'conflict' | 'failed';

function errorCode(error: unknown) {
  return error && typeof error === 'object' && 'code' in error ? String((error as { code: unknown }).code) : '';
}

/**
 * The document of the waste collection (Core `domusos/waste_collection`) and its next days. Every change
 * of the page is saved at once with the revision in use ("Le modifiche si salvano da sole", casa.html);
 * while it is saved it is already shown. A change made elsewhere meanwhile is not overwritten: the newer
 * document comes back and the page says so.
 */
export function useWasteCollection(callApi: WasteCollectionCallApi | undefined, connected: boolean) {
  const [saved, setSaved] = useState<WasteCollectionDocument | null>(null);
  const [sending, setSending] = useState<WasteCollectionDocument | null>(null);
  const [preview, setPreview] = useState<WasteCollectionPreview | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const refreshPreview = useCallback(async () => {
    if (!callApi) return;
    try {
      const next = await getWasteCollectionPreview(callApi, WASTE_PREVIEW_DAYS);
      if (live.current) setPreview(next);
    } catch {
      if (live.current) setPreview(null);
    }
  }, [callApi]);

  const load = useCallback(async () => {
    if (!callApi || !connected) return;
    setStatus('loading');
    try {
      const document = await getWasteCollectionConfig(callApi);
      if (!live.current) return;
      setSaved(foldMappingsIntoAliases(document));
      setStatus('ready');
      await refreshPreview();
    } catch {
      if (live.current) setStatus('error');
    }
  }, [callApi, connected, refreshPreview]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = useCallback(
    async (next: WasteCollectionDocument): Promise<WasteSaveOutcome> => {
      if (!callApi) return 'failed';
      setSending(next);
      try {
        const result = await saveWasteCollectionConfig(callApi, next);
        if (live.current) setSaved(foldMappingsIntoAliases(result));
        void refreshPreview();
        return 'saved';
      } catch (error) {
        if (errorCode(error) === 'revision_conflict') {
          await load();
          return 'conflict';
        }
        return 'failed';
      } finally {
        if (live.current) setSending(null);
      }
    },
    [callApi, load, refreshPreview],
  );

  const test = useCallback(async (): Promise<WasteNotificationResult | null> => {
    if (!callApi) return null;
    try {
      return await testWasteCollectionNotification(callApi);
    } catch {
      return null;
    }
  }, [callApi]);

  return { document: sending ?? saved, saved, preview, status, saving: sending !== null, load, save, test };
}

export type WasteCollectionState = ReturnType<typeof useWasteCollection>;

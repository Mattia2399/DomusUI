import { useEffect, useState } from 'react';
import IrrigationSetupWizard from './IrrigationSetupWizard';
import {
  IRRIGATION_CORE_TYPES, callIrrigationCoreCommand, getIrrigationCoreConfig, getIrrigationCoreState, isIrrigationCoreDocument,
  previewIrrigationLegacyMigration, saveIrrigationCoreConfig, type IrrigationCallApi, type IrrigationCoreDocument,
} from '../../../../services/irrigationCoreClient';
import type { IrrigationConfigurationModel, IrrigationEntityState } from '../irrigationConfigurationModel';
import { markIrrigationSetupStarted } from './irrigationSetupHandoff';

/**
 * «Configura» of the Irrigation in Casa: the guided setup opens over Casa, with no page under it. Closed,
 * Casa stays as it was; after «Avvia l'Irrigazione» the page of the Irrigation opens (DESIGN.md §5).
 */
export default function IrrigationSetupFromCasa({ callApi, states, onClose, onStarted }: {
  callApi: IrrigationCallApi;
  states: Record<string, IrrigationEntityState>;
  onClose: () => void;
  onStarted: () => void;
}) {
  const [garden, setGarden] = useState<{ document: IrrigationCoreDocument; legacyAutomations: string[]; legacyRequired?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const document = await getIrrigationCoreConfig(callApi);
        const state = await getIrrigationCoreState(callApi).catch(() => null);
        // Only those still active matter: the ones Domus already switched off are listed too.
        const required = state ? state.legacyMigrationRequired === true : (document.legacyAutomations?.length ?? 0) > 0;
        const listed = required ? (state?.legacyAutomations ?? document.legacyAutomations ?? []) : [];
        if (!cancelled) setGarden({ document, legacyAutomations: Array.isArray(listed) ? listed : [], legacyRequired: required });
      } catch {
        // Domus Core did not answer: Casa says so with «Riprova».
        if (!cancelled) onClose();
      }
    })();
    return () => {
      cancelled = true;
    };
    // Once, when the guide opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callApi]);

  const save = async (config: IrrigationConfigurationModel, legacyOff: boolean) => {
    if (!garden) return false;
    setBusy(true);
    try {
      if (legacyOff) {
        // The old automations are switched off together with the save: Domus Core does both, or neither.
        const preview = await previewIrrigationLegacyMigration(callApi, config, garden.document.revision);
        const document = await callIrrigationCoreCommand(callApi, IRRIGATION_CORE_TYPES.confirmLegacyMigration, { token: preview.token, confirmed: true });
        if (!isIrrigationCoreDocument(document)) throw new Error('migration');
      } else {
        await saveIrrigationCoreConfig(callApi, config, garden.document.revision);
      }
      // Started: the first program runs on its day. With old automations still on, Domus Core stays stopped.
      await callIrrigationCoreCommand(callApi, IRRIGATION_CORE_TYPES.resume).catch(() => null);
      return true;
    } catch (error) {
      console.warn('[Domus Irrigation] Guided setup not saved', error);
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (!garden) return null;
  return (
    <IrrigationSetupWizard
      garden={{ ...garden, states }}
      busy={busy}
      onSave={save}
      onClose={(started) => {
        if (!started) {
          onClose();
          return;
        }
        markIrrigationSetupStarted();
        onStarted();
      }}
    />
  );
}

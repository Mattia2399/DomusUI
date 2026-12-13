import { useEffect, useState } from 'react';
import EnergySetupWizard from './EnergySetupWizard';
import { discoverEnergy, getEnergyProfile, profileRevision, saveEnergyPlant, type EnergyCallApi, type EnergyContract, type EnergyPlant, type EnergyTariff } from '../../../../services/energyCoreClient';
import type { MockEntityStateMap } from '../../../../types/ha';
import { discoveryV2 } from '../energyDiscoveryModel';
import type { EnergySetupHome } from './energySetupModel';
import { markEnergySetupStarted } from './energySetupHandoff';

/**
 * «Configura» of Energia in Casa: the guided setup opens over Casa, with no page under it. Closed, Casa stays
 * as it was; after «Avvia l'Energia» the page of Energia opens (DESIGN.md §5).
 */
export default function EnergySetupFromCasa({ callApi, states, onClose, onStarted }: {
  callApi: EnergyCallApi;
  states: MockEntityStateMap;
  onClose: () => void;
  onStarted: () => void;
}) {
  const [home, setHome] = useState<EnergySetupHome | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const profile = await getEnergyProfile(callApi);
        // Without the discovery the guide still works: every sensor is chosen by hand.
        const discovery = await discoverEnergy(callApi).catch(() => null);
        const suggestion = discoveryV2(discovery)?.suggested_plant ?? null;
        if (cancelled) return;
        setHome({
          states,
          suggestion,
          revision: profileRevision(profile),
          retired: profile.profile_v2?.retired_device_ids ?? [],
          tariff: profile.profile_v2?.tariff ?? profile.profile?.tariff ?? null,
          contract: profile.profile_v2?.contract ?? null,
        });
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

  const save = async (profile: { plant: EnergyPlant; tariff: EnergyTariff; contract: EnergyContract }) => {
    if (!home) return false;
    setBusy(true);
    try {
      await saveEnergyPlant(callApi, profile.plant, home.revision, profile.tariff, profile.contract);
      return true;
    } catch (error) {
      console.warn('[Domus Energy] Guided setup not saved', error);
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (!home) return null;
  return (
    <EnergySetupWizard
      home={home}
      busy={busy}
      onSave={save}
      onClose={(started) => {
        if (!started) {
          onClose();
          return;
        }
        markEnergySetupStarted();
        onStarted();
      }}
    />
  );
}

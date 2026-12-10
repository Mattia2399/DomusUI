import { useEffect, useState } from 'react';
import ClimateSetupWizard from './ClimateSetupWizard';
import { useClimateRuntime } from '../useClimateRuntime';
import { markClimateSetupStarted } from './climateSetupHandoff';
import { parseHaDeviceRegistry, parseHaEntityRegistry } from '../../../services/haRegistryPresentation';
import type { ClimateCallApi } from '../../../services/climateConfigClient';
import type { MockEntityStateMap } from '../../../types/ha';
import type { SetupHouse } from './climateSetupModel';

type Registries = Omit<SetupHouse, 'states'>;

async function readRegistries(callApi: ClimateCallApi): Promise<Registries> {
  const ask = (type: string) => callApi<unknown>({ type }, { reportError: false }).catch(() => null);
  const [entities, devices, areas] = await Promise.all([
    ask('config/entity_registry/list').then((payload) => payload ?? ask('config/entity_registry/list_for_display')),
    ask('config/device_registry/list').then((payload) => payload ?? ask('config/device_registry/list_for_display')),
    ask('config/area_registry/list'),
  ]);
  return {
    registry: parseHaEntityRegistry(entities),
    devices: parseHaDeviceRegistry(devices),
    areas: Array.isArray(areas) ? (areas as SetupHouse['areas']) : [],
  };
}

/**
 * «Configura» of the Climate in Casa: the guided setup opens over Casa, with no page under it. Closed, Casa
 * stays as it was; after «Avvia il Clima» the page of the Climate opens (DESIGN.md §5).
 */
export default function ClimateSetupFromCasa({ callApi, connected, states, onClose, onStarted }: {
  callApi: ClimateCallApi;
  connected: boolean;
  states: MockEntityStateMap;
  onClose: () => void;
  onStarted: () => void;
}) {
  const runtime = useClimateRuntime({ callApi, connected, states });
  const [house, setHouse] = useState<Registries | null>(null);

  useEffect(() => {
    let cancelled = false;
    void readRegistries(callApi).then((read) => {
      if (!cancelled) setHouse(read);
    });
    return () => {
      cancelled = true;
    };
  }, [callApi]);

  if (!house || !runtime.config) return null;
  return (
    <ClimateSetupWizard
      house={{ ...house, states }}
      busy={runtime.busy}
      onSave={runtime.save}
      onClose={(started) => {
        if (!started) {
          onClose();
          return;
        }
        markClimateSetupStarted();
        onStarted();
      }}
    />
  );
}

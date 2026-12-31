import { useState } from 'react';
import { useI18n } from '../../i18n/I18nProvider';
import type { AccessCapability } from '../../security/accessControl';
import { readSecurityCenterAlarm } from '../../services/securityCenterSelection';
import type { MockEntityStateMap } from '../../types/ha';
import {
  CASA_FUNCTIONS,
  canSetUp,
  climateStatus,
  energyStatus,
  irrigationStatus,
  isSoon,
  resolveAlarmEntityId,
  securityStatus,
  wasteStatus,
  type CasaFunctionDefinition,
  type CasaFunctionId,
  type CasaFunctionStatus,
} from './casaModel';
import { useCasaData, type CasaCallApi } from './useCasaData';
import { useWasteCollection } from './waste/useWasteCollection';

const UNKNOWN: CasaFunctionStatus = { kind: 'unknown' };
const ERROR: CasaFunctionStatus = { kind: 'error' };

/**
 * The functions of the house for Impostazioni › Funzioni: the same answers as Casa (casaModel), for those
 * the account may set up. What is still being read is in no list; what does not answer is always said.
 */
export function useHouseFunctions(callApi: CasaCallApi | undefined, connected: boolean, states: MockEntityStateMap, can: (capability: AccessCapability) => boolean) {
  const { t, locale } = useI18n();
  const manages = (id: CasaFunctionId) => can(`${id}.manage` as AccessCapability);
  const reads = (id: CasaFunctionId) => manages(id) && !isSoon(id);
  const asks = connected && Boolean(callApi);
  const core = useCasaData(callApi ?? noApi, asks, { climate: reads('climate'), energy: reads('energy'), irrigation: reads('irrigation') });
  const waste = useWasteCollection(manages('waste') ? callApi : undefined, asks);
  const [chosenAlarm] = useState(readSecurityCenterAlarm);
  const [now] = useState(() => new Date());

  const statuses: Record<CasaFunctionId, CasaFunctionStatus> = {
    security: reads('security') && connected ? securityStatus(states, resolveAlarmEntityId(states, chosenAlarm), t) : UNKNOWN,
    climate: reads('climate') ? climateStatus(core.climate, t) : UNKNOWN,
    energy: !reads('energy') ? UNKNOWN : core.energy === null ? ERROR : energyStatus(core.energy, t, locale),
    irrigation: reads('irrigation') ? irrigationStatus(core.irrigationConfig, core.irrigationState, t) : UNKNOWN,
    waste: !manages('waste') ? UNKNOWN : waste.status === 'error' ? ERROR : wasteStatus(waste.saved, waste.preview, t, locale, now),
  };
  const of = (kind: CasaFunctionStatus['kind']): CasaFunctionDefinition[] => CASA_FUNCTIONS.filter((fn) => statuses[fn.id].kind === kind);
  const absent = of('absent');
  return {
    statuses,
    ready: of('ready'),
    toSetUp: absent.filter((fn) => canSetUp(fn.id, states)),
    /** Not set up, and without the devices to do it. */
    needDevices: absent.filter((fn) => !canSetUp(fn.id, states)),
    unreadable: of('error'),
    retry: () => {
      core.retry();
      if (waste.status === 'error') void waste.load();
    },
  };
}

export type HouseFunctions = ReturnType<typeof useHouseFunctions>;

const noApi: CasaCallApi = async () => null;

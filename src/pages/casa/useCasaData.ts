import { useEffect, useState } from 'react';
import type { ClimateConfigResponse } from '../../services/climateConfigClient';
import type { EnergyState } from '../../services/energyCoreClient';
import type { IrrigationCoreDocument, IrrigationCoreState } from '../../services/irrigationCoreClient';

/*
 * The clients of Domus Core load only when Casa asks them something, each for the functions the
 * account may open: they are not part of the page. One that cannot load counts as one that cannot be
 * read (`settle`): its function stays unknown.
 */
const climateClient = () => import('../../services/climateConfigClient');
const energyClient = () => import('../../services/energyCoreClient');
const irrigationClient = () => import('../../services/irrigationCoreClient');

export type CasaCallApi = <T = unknown>(
  message: Record<string, unknown>,
  options?: { reportError?: boolean; throwOnError?: boolean },
) => Promise<T | null>;

/** What Domus Core says of each function; `undefined` while it is asked, `null` when it cannot be read. */
export type CasaCoreData = {
  climate?: ClimateConfigResponse | null;
  energy?: EnergyState | null;
  irrigationConfig?: IrrigationCoreDocument | null;
  irrigationState?: IrrigationCoreState | null;
};

export type CasaDataAccess = {
  climate: boolean;
  energy: boolean;
  irrigation: boolean;
};

const settle = async <T,>(read: () => Promise<T | null>): Promise<T | null> => {
  try {
    return (await read()) ?? null;
  } catch {
    return null;
  }
};

/**
 * Reads, once when Casa opens, the functions of Domus Core that the account may open. Rifiuti is read by
 * its own hook (waste/useWasteCollection), because its sheet and its page change it. Nothing is
 * asked without a connection; what cannot be read stays unknown, and is neither shown nor offered.
 */
export function useCasaData(callApi: CasaCallApi, connected: boolean, access: CasaDataAccess): CasaCoreData {
  const [data, setData] = useState<CasaCoreData>({});
  const { climate, energy, irrigation } = access;

  useEffect(() => {
    if (!connected) {
      setData({ climate: null, energy: null, irrigationConfig: null, irrigationState: null });
      return undefined;
    }
    let alive = true;
    const put = (patch: CasaCoreData) => {
      if (alive) setData((current) => ({ ...current, ...patch }));
    };
    setData({});
    if (climate) void settle(async () => (await climateClient()).getClimateConfig(callApi)).then((value) => put({ climate: value }));
    else put({ climate: null });
    if (energy) void settle(async () => (await energyClient()).getEnergyState(callApi)).then((value) => put({ energy: value }));
    else put({ energy: null });
    if (irrigation) {
      void settle(async () => (await irrigationClient()).getIrrigationCoreConfig(callApi)).then((value) => put({ irrigationConfig: value }));
      void settle(async () => (await irrigationClient()).getIrrigationCoreState(callApi)).then((value) => put({ irrigationState: value }));
    } else put({ irrigationConfig: null, irrigationState: null });
    return () => {
      alive = false;
    };
    // The access is read through its three flags: a new object with the same answers asks nothing again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callApi, connected, climate, energy, irrigation]);

  return data;
}

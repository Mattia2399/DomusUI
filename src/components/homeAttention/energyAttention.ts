import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '../../i18n/I18nProvider';
import type { EnergyCallApi, EnergyState } from '../../services/energyCoreClient';
import type { HomeAttentionItem } from './homeAttentionEngine';

/*
 * The warning of the meter (the contract power of Energia) in the Centro
 * Attenzione. Light on purpose: the client of Energia loads only once Home
 * Assistant is connected, and the code of its page only when the page opens.
 */

type Translate = ReturnType<typeof useI18n>['t'];

export type EnergyAttentionContext = {
  callApi: EnergyCallApi;
  mode: 'real' | 'demo';
  connected: boolean;
};

const NONE: HomeAttentionItem[] = [];
/** With the warning on, the power is read again often; otherwise now and then, to notice a new setting. */
const WATCH_MS = 30_000;
const IDLE_MS = 5 * 60_000;

export function energyAttentionItems(state: EnergyState | null, t: Translate, locale: string): HomeAttentionItem[] {
  const contract = state?.configured ? state.contract : null;
  if (!contract?.warn || (contract.level !== 'near' && contract.level !== 'over') || contract.grid_power_w === null) return NONE;
  const kw = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return [{
    id: 'energy:contract',
    severity: contract.level === 'over' ? 'critical' : 'warning',
    category: 'energy',
    source: 'ha',
    title: t(contract.level === 'over' ? 'attention.energy.overTitle' : 'attention.energy.nearTitle'),
    description: t('attention.energy.description', { kw: kw.format(contract.grid_power_w / 1000), limit: kw.format(contract.power_kw) }),
    areaName: t('attention.energy.place'),
    route: '/consumi/energia',
  }];
}

/** Reads the state of Energia while the Centro Attenzione is on screen; nothing in the Demo. */
export function useEnergyAttentionItem(context: EnergyAttentionContext | undefined): HomeAttentionItem[] {
  const { t, locale } = useI18n();
  const live = context?.mode === 'real' && context.connected;
  const callApi = context?.callApi;
  const [state, setState] = useState<EnergyState | null>(null);

  useEffect(() => {
    if (!live || !callApi) {
      setState(null);
      return undefined;
    }
    let active = true;
    let timer: number | undefined;
    const read = () => {
      import('../../services/energyCoreClient').then(({ getEnergyState }) => getEnergyState(callApi)).then(
        (next) => {
          if (!active) return;
          setState(next);
          timer = window.setTimeout(read, next.configured && next.contract?.warn ? WATCH_MS : IDLE_MS);
        },
        () => {
          // Energia not installed or not answering: no warning, try again later.
          if (!active) return;
          setState(null);
          timer = window.setTimeout(read, IDLE_MS);
        },
      );
    };
    read();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [live, callApi]);

  return useMemo(() => energyAttentionItems(state, t, locale), [state, t, locale]);
}

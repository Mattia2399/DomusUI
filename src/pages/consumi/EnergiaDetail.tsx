import React from 'react';
import { LazyLoadBoundary } from '../../components/common/LazyLoadBoundary';
import DeferredGlassLoader from '../../components/ui/DeferredGlassLoader';
import { SubPage } from '../../components/ui/SubPage';
import { EnergyPage } from './energy/EnergyPage';
import { useEnergyCore, type EnergyCoreResource, type EnergyPageContext } from './energy/useEnergyCore';
import { useEnergyPageData } from './energy/useEnergyPageData';
import { useEnergyPageCopy } from './energy/energyPageCopy';
import { takeEnergySetupStarted } from './energy/setup/energySetupHandoff';
import { getEnergyAppliances, type EnergyModuleId } from '../../services/energyCoreClient';
import { sensorName } from './energy/energyGuide';
import type { EnergyAppliancesSource } from './energy/EnergyAppliancesSheet';
import { useConsumptionCopy } from '../../i18n/consumptionCopy';

const EnergySetupWizard = React.lazy(() => import('./energy/EnergySetupWizard'));
const EnergySettings = React.lazy(() => import('./energy/EnergySettings'));

type EnergiaDetailViewProps = {
  onBack: () => void;
  /** Configura: the guided setup opens over Casa (DESIGN.md §5, «Configurazione guidata delle funzioni»). */
  onConfigure: () => void;
  /** After «Ricomincia da zero» in the settings: Domus goes back to Casa. */
  onReset?: () => void;
  energy?: EnergyPageContext;
  energyCore: EnergyCoreResource;
  /** Says what has just happened, once ("Energia avviata" after the guided setup). */
  notice?: string | null;
  now?: Date;
};

/**
 * The page of Energia: the flows of now, today and the history (EnergyPage). Its settings open as a subpage
 * with the gear; from there the detection of the old guided setup stays available until the settings are
 * redone.
 */
export function EnergiaDetailView({ onBack, onConfigure, onReset, energy, energyCore, notice: given = null, now }: EnergiaDetailViewProps) {
  const p = useEnergyPageCopy();
  const { c } = useConsumptionCopy();
  const { state, error, loading, live, reload } = energyCore;
  const [settings, setSettings] = React.useState(false);
  const [settingsModule, setSettingsModule] = React.useState<EnergyModuleId | null>(null);
  const [rediscover, setRediscover] = React.useState(false);
  // After «Avvia l'Energia» in Casa the page says it started, once.
  const [notice, setNotice] = React.useState<string | null>(() => given ?? (takeEnergySetupStarted() ? p('started') : null));
  const canManage = live && Boolean(energy?.canManage);
  const configured = Boolean(state?.configured);
  const data = useEnergyPageData(energy?.callApi, { enabled: live && configured, revision: state?.profile_revision ?? null });

  const callApi = energy?.callApi;
  // The names follow Home Assistant without reloading the history at every state change.
  const haStates = React.useRef(energy?.haStates);
  haStates.current = energy?.haStates;
  const appliances = React.useMemo<EnergyAppliancesSource | undefined>(
    () => (callApi && live && configured
      ? { load: (days) => getEnergyAppliances(callApi, days), nameOf: (id) => sensorName(haStates.current ?? {}, null, id) }
      : undefined),
    [callApi, live, configured],
  );

  const closeSettings = () => {
    setSettings(false);
    setSettingsModule(null);
  };

  const subPage = settings && energy && canManage ? (
    rediscover ? (
      <LazyLoadBoundary mode="section" fallback={<DeferredGlassLoader fn="energy" />}>
        <EnergySetupWizard
          mode="rediscover"
          callApi={energy.callApi}
          haStates={energy.haStates}
          onClose={() => setRediscover(false)}
          onSaved={() => {
            setRediscover(false);
            void reload();
          }}
        />
      </LazyLoadBoundary>
    ) : (
      <SubPage title={p('settings')} onClose={closeSettings} backLabel={p('title')}>
        <LazyLoadBoundary mode="section" fallback={<DeferredGlassLoader fn="energy" />}>
          <EnergySettings
            callApi={energy.callApi}
            haStates={energy.haStates}
            onRediscover={() => setRediscover(true)}
            onSaved={() => void reload()}
            initialModule={settingsModule}
            onReset={onReset ? () => { closeSettings(); onReset(); } : undefined}
          />
        </LazyLoadBoundary>
      </SubPage>
    )
  ) : null;

  return (
    <EnergyPage
      state={state}
      data={data}
      live={live}
      failed={Boolean(error)}
      loading={loading}
      canManage={canManage}
      onBack={onBack}
      onRetry={() => {
        void reload();
        data.retry();
      }}
      onConfigure={onConfigure}
      onOpenSettings={canManage ? () => setSettings(true) : undefined}
      appliances={appliances}
      onEditModule={canManage ? (id) => { setSettingsModule(id); setSettings(true); } : undefined}
      subPage={subPage}
      notice={notice ?? (error && state ? c('Aggiornamento non riuscito: i valori potrebbero non essere attuali. {error}', { error: error.message }) : null)}
      onDismissNotice={() => setNotice(null)}
      now={now}
    />
  );
}

export function EnergiaDetail({ onBack, onConfigure, onReset, energy, notice, now }: Omit<EnergiaDetailViewProps, 'energyCore'>) {
  const energyCore = useEnergyCore(energy);
  return <EnergiaDetailView onBack={onBack} onConfigure={onConfigure} onReset={onReset} energy={energy} energyCore={energyCore} notice={notice} now={now} />;
}

export default EnergiaDetail;

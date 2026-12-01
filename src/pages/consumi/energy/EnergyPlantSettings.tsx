import React from 'react';
import { Search } from 'lucide-react';
import { GlassLoader } from '../../../components/ui/GlassLoader';
import type { MockEntityStateMap } from '../../../types/ha';
import {
  ENERGY_MODULES,
  profileRevision,
  saveEnergyPlant,
  toEnergyCoreError,
  type EnergyCallApi,
  type EnergyDiscovery,
  type EnergyModuleId,
  type EnergyProfileResult,
} from '../../../services/energyCoreClient';
import { PlantModuleSection } from './EnergyGuidedDevice';
import { ERROR_TEXT } from './EnergyModuleEditor';
import { ROW } from './EnergyTariffFields';
import { MODULE_META, UI } from './energyModel';
import {
  deviceLabel,
  plantChanged,
  plantDraftFromProfile,
  plantFromDraft,
  plantReferences,
  removedDevices,
  takenSensors,
  validatePlantDraft,
  type PlantDraft,
} from './energyPlantDraft';
import { recommendedSensor } from './energyGuide';
import { referenceCheck } from './energySensorCatalog';
import { useConsumptionCopy } from '../../../i18n/consumptionCopy';

/*
 * Settings of an Energy Profile v2 plant: each device at a glance, opening on
 * its guided detail and, on request, the advanced editor. Configured devices
 * and totals are saved as a whole plant; new devices come from the guided
 * setup, which stays the recommended way to add them.
 */

type Status = { saving?: boolean; message?: string; error?: boolean };

export function EnergyPlantSettings({
  result,
  callApi,
  haStates,
  discovery,
  initialModule = null,
  onSaved,
  onRediscover,
}: {
  result: EnergyProfileResult & { profile_v2: NonNullable<EnergyProfileResult['profile_v2']> };
  callApi: EnergyCallApi;
  haStates: MockEntityStateMap;
  discovery: EnergyDiscovery | null;
  initialModule?: EnergyModuleId | null;
  onSaved: (result: EnergyProfileResult) => void;
  /** Opens the setup wizard on this plant: new devices, meters, totals, re-detection. */
  onRediscover?: () => void;
}) {
  const { c, cl, locale } = useConsumptionCopy();
  const stored = result.profile_v2.plant;
  const [draft, setDraft] = React.useState<PlantDraft>(() => plantDraftFromProfile(stored));
  const [open, setOpen] = React.useState<string | null>(() => {
    const devices = initialModule ? stored[initialModule]?.devices ?? [] : [];
    return devices.length === 1 ? devices[0].id : null;
  });
  const [confirming, setConfirming] = React.useState(false);
  const [status, setStatus] = React.useState<Status>({});
  // Only when the stored plant changes: on the first render it would wipe a touch that came first.
  const draftOf = React.useRef(stored);
  React.useEffect(() => {
    if (draftOf.current === stored) return;
    draftOf.current = stored;
    setDraft(plantDraftFromProfile(stored));
  }, [stored]);

  const meters = result.energy_meters?.meters ?? {};
  const known = React.useMemo(() => plantReferences(stored), [stored]);
  const issues = validatePlantDraft(draft, referenceCheck(haStates, meters, known), locale);
  const changed = plantChanged(draft, stored);
  const removals = removedDevices(draft);
  const taken = takenSensors(draft, locale);
  const incomplete = result.energy_meters && (result.energy_meters.recorder === 'unavailable' || result.energy_meters.verification === 'incomplete');
  const shared = { haStates, discovery, meters };
  // A picker only blocks sensors held by another device or total.
  const takenBy = (holder: string) => Object.fromEntries(Object.entries(taken).filter(([, by]) => by !== holder));

  const save = async () => {
    setConfirming(false);
    setStatus({ saving: true });
    try {
      // The whole plant, every untouched device included; the tariff is kept.
      const next = await saveEnergyPlant(callApi, plantFromDraft(draft), profileRevision(result));
      setOpen(null);
      setStatus({ message: c('Impianto salvato.') });
      onSaved(next);
    } catch (failure) {
      setStatus({ error: true, message: c('{message} Le modifiche restano qui.', { message: cl(toEnergyCoreError(failure).message) }) });
    }
  };

  return (
    <>
      {incomplete ? (
        <p role="status" className={`${ROW} ${UI.muted}`}>
          {result.energy_meters?.recorder === 'unavailable'
            ? c('Verifica dei contatori incompleta: il Recorder di Home Assistant non è attivo. I contatori restano configurati; riapri le impostazioni più tardi per verificarli.')
            : c('Verifica dei contatori incompleta: Home Assistant si sta ancora avviando. I contatori restano configurati; riapri le impostazioni più tardi per verificarli.')}
        </p>
      ) : null}
      {ENERGY_MODULES.map((id) => (
        <PlantModuleSection
          key={id}
          {...shared}
          module={id}
          draft={draft}
          issues={issues.filter((issue) => issue.module === id)}
          open={open}
          onOpen={setOpen}
          onDraft={setDraft}
          offline={result.module_status[id] === 'offline'}
          takenFor={takenBy}
          recommend={(module, role) => recommendedSensor(module, role, discovery, null, haStates, taken)}
        />
      ))}
      {onRediscover ? (
        <div className={ROW}>
          <button type="button" onClick={onRediscover} className={UI.button}>
            <Search className="h-4 w-4" aria-hidden="true" /> {c('Aggiungi dispositivi o nuovo rilevamento')}
          </button>
          <p className={`w-full ${UI.muted}`}>{c('La configurazione guidata trova nuovi inverter, batterie, wallbox e contatori: nulla cambia senza la tua conferma.')}</p>
        </div>
      ) : null}
      {confirming ? (
        <div role="alertdialog" aria-labelledby="energy-remove-title" aria-describedby="energy-remove-text" className={`${ROW} bg-[color:var(--ui-fill-tertiary)]`}>
          <div className="w-full">
            <p id="energy-remove-title" className={UI.title}>{removals.length === 1 ? c('Rimuovere un dispositivo?') : c('Rimuovere {count} dispositivi?', { count: removals.length })}</p>
            <p id="energy-remove-text" className={UI.body}>
              {c('{names}: i loro sensori e contatori non verranno più letti e i loro identificativi non potranno essere riutilizzati.', { names: removals.map(({ module, device }) => deviceLabel(module, device, draft[module]!.devices.indexOf(device), locale)).join(', ') })}
            </p>
          </div>
          <div className="flex w-full justify-end gap-2">
            <button type="button" onClick={() => setConfirming(false)} className={UI.button} autoFocus>{c('Annulla')}</button>
            <button type="button" onClick={() => void save()} className={UI.primary}>{c('Rimuovi e salva')}</button>
          </div>
        </div>
      ) : null}
      <div className={`${ROW} justify-end`}>
        {changed ? (
          <button type="button" onClick={() => { setDraft(plantDraftFromProfile(stored)); setOpen(null); setConfirming(false); }} className={UI.button}>{c('Annulla')}</button>
        ) : null}
        <button
          type="button"
          disabled={!changed || issues.length > 0 || status.saving || confirming}
          onClick={() => (removals.length ? setConfirming(true) : void save())}
          className={UI.primary}
        >
          {c('Salva impianto')}
        </button>
        <div className="w-full text-right">
          {status.saving ? (
            <p role="status" className={`inline-flex items-center gap-2 ${UI.muted}`}><GlassLoader size="sm" /> {c('Salvataggio…')}</p>
          ) : status.message ? (
            <p role={status.error ? 'alert' : 'status'} className={status.error ? ERROR_TEXT : 'text-xs text-[color:var(--ui-success)]'}>{status.message}</p>
          ) : null}
        </div>
      </div>
    </>
  );
}

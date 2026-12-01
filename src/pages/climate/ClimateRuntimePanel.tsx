import { useEffect, useState } from 'react';
import { Flame, Snowflake, Thermometer, TriangleAlert } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider';
import type { MockEntityStateMap } from '../../types/ha';
import type { ClimateHouseConfig, ClimateOperatingMode, ClimateControlMode, ClimateZoneMode } from './climateModel';
import { clearZoneOverride, climateObservedKey, executeClimatePlan, getClimateState, setHouseIntent, setZoneIntent, setZoneOverride, type ClimateAutoResolution, type ClimateExecutionPlan, type ClimateExecutionPreview, type ClimateExecutionResult, type ClimateExecutionRuntime, type ClimateOverrideExpiryMode, type ClimateStateResponse, type ClimateZoneState } from '../../services/climateStateClient';
import type { ClimateCallApi } from '../../services/climateConfigClient';
import { MUTED, PANEL } from './ClimatePrimitives';
import '../../components/devices/theme/devices.css';

const words = {
  it: { executeResult: 'Risultato comando', title: 'Intent e stato Climate', detail: 'Stato osservato e decisione prevista. I comandi reali richiedono Esegui piano.', mode: 'Modalità casa', zoneMode: 'Modalità zona', control: 'Controllo', manual: 'Manuale', auto: 'Automatico', heating: 'Riscaldamento', cooling: 'Raffrescamento', off: 'Spento', follow: 'Segue la casa', target: 'Target ambiente', current: 'Temperatura attuale', save: 'Applica', reload: 'Ricarica', unavailable: 'Stato Climate non disponibile.', pending: 'Automatico non configurato', unknown: 'Sensore o target non disponibile', satisfied: 'Temperatura soddisfatta', needs_heating: 'Richiede riscaldamento', needs_cooling: 'Richiede raffrescamento', candidates: 'Percorsi compatibili', noCandidates: 'Nessun terminale compatibile disponibile', constraint: 'Vincolo umidità presente; sicurezza raffrescamento non valutata', mismatch: 'Target dispositivo diverso; causa sconosciuta', conflict: 'La configurazione è cambiata. Ricarica prima di riprovare.', active: 'Profilo attivo', next: 'Prossimo cambio', scheduled: 'Da programma', noTarget: 'Nessun target nel profilo', sensorMissing: 'Sensore temperatura non disponibile', timezoneMissing: 'Timezone della casa non disponibile', scheduleInvalid: 'Programma non valido', temporary: 'Temporaneo', plannedTarget: 'Target programmato', program: 'Programma', untilNext: 'Fino al prossimo cambio', for30: 'Per 30 minuti', for60: 'Per 1 ora', for120: 'Per 2 ore', untilTime: 'Fino alle…', until: 'Fino alle', clearOverride: 'Annulla modifica temporanea', applyOverride: 'Applica temporaneamente', expiry: 'Scadenza', invalidTarget: 'Inserisci un target tra 5° e 40°' },
  en: { executeResult: 'Command result', title: 'Climate intent and state', detail: 'Observed state and decision preview. Real commands require Execute plan.', mode: 'House mode', zoneMode: 'Zone mode', control: 'Control', manual: 'Manual', auto: 'Automatic', heating: 'Heating', cooling: 'Cooling', off: 'Off', follow: 'Follow house', target: 'Room target', current: 'Current temperature', save: 'Apply', reload: 'Reload', unavailable: 'Climate state unavailable.', pending: 'Automatic schedule not configured', unknown: 'Sensor or target unavailable', satisfied: 'Temperature satisfied', needs_heating: 'Needs heating', needs_cooling: 'Needs cooling', candidates: 'Compatible paths', noCandidates: 'No compatible terminal available', constraint: 'Humidity constraint present; cooling safety not evaluated', mismatch: 'Device target differs; cause unknown', conflict: 'State changed. Reload before retrying.', active: 'Active profile', next: 'Next change', scheduled: 'From schedule', noTarget: 'No target in profile', sensorMissing: 'Temperature sensor unavailable', timezoneMissing: 'House timezone unavailable', scheduleInvalid: 'Invalid schedule', temporary: 'Temporary', plannedTarget: 'Scheduled target', program: 'Schedule', untilNext: 'Until next change', for30: 'For 30 minutes', for60: 'For 1 hour', for120: 'For 2 hours', untilTime: 'Until…', until: 'Until', clearOverride: 'Cancel temporary change', applyOverride: 'Apply temporarily', expiry: 'Expiry', invalidTarget: 'Enter a target from 5° to 40°' },
  fr: { executeResult: 'Résultat de la commande', title: 'Intention et état Climat', detail: 'État observé et aperçu de décision. Aucune commande envoyée aux appareils.', mode: 'Mode maison', zoneMode: 'Mode de zone', control: 'Contrôle', manual: 'Manuel', auto: 'Automatique', heating: 'Chauffage', cooling: 'Rafraîchissement', off: 'Arrêt', follow: 'Suit la maison', target: 'Consigne pièce', current: 'Température actuelle', save: 'Appliquer', reload: 'Recharger', unavailable: 'État Climat indisponible.', pending: 'Programme automatique non configuré', unknown: 'Capteur ou consigne indisponible', satisfied: 'Température atteinte', needs_heating: 'Chauffage requis', needs_cooling: 'Rafraîchissement requis', candidates: 'Parcours compatibles', noCandidates: 'Aucun terminal compatible disponible', constraint: 'Contrainte humidité présente ; sécurité non évaluée', mismatch: 'Consigne appareil différente ; cause inconnue', conflict: 'État modifié. Rechargez avant de réessayer.', active: 'Profil actif', next: 'Prochain changement', scheduled: 'Selon le programme', noTarget: 'Aucune consigne dans le profil', sensorMissing: 'Capteur de température indisponible', timezoneMissing: 'Fuseau horaire de la maison indisponible', scheduleInvalid: 'Programme invalide', temporary: 'Temporaire', plannedTarget: 'Consigne programmée', program: 'Programme', untilNext: 'Jusqu’au prochain changement', for30: 'Pendant 30 minutes', for60: 'Pendant 1 heure', for120: 'Pendant 2 heures', untilTime: 'Jusqu’à…', until: 'Jusqu’à', clearOverride: 'Annuler la modification temporaire', applyOverride: 'Appliquer temporairement', expiry: 'Expiration', invalidTarget: 'Saisissez une consigne de 5° à 40°' },
} as const;

/** The words of the supervisory preview, in the three languages of the app (it had no French before). */

const PREVIEW_WORDS = {
  it: {
    title: 'Anteprima controllo supervisore',
    manualNote: 'Esecuzione manuale di test: la preview non invia comandi. Il controllo fisico è ',
    armed: 'attivato.',
    disabled: 'disattivato.',
    autoUnavailable: 'Controllo automatico non disponibile',
    alreadyAligned: 'Stato già allineato',
    symbolicPlan: 'Piano simbolico disponibile',
    desired: 'Desiderato',
    observed: 'Osservato',
    plannedActions: 'Azioni previste',
    plan: 'Piano',
    valid: 'valido',
    unavailable: 'non disponibile',
    requirements: 'Requisiti di esecuzione',
    noActionRequired: 'nessuna azione richiesta',
    met: 'soddisfatti',
    unmet: 'non soddisfatti',
    readyForAdapter: 'Pronto per adapter supervisore. Nessun comando inviato.',
    planReadyValidation: 'Piano supervisore pronto. Validazione Home Assistant richiesta.',
    technicalDetails: 'Dettagli tecnici',
    command: 'Comando',
    confirmReal: 'Conferma comando reale',
    willSend: 'Domus invierà un comando reale a',
    mode: 'Modalità',
    target: 'Target',
    actions: 'Azioni',
    cancel: 'Annulla',
    sendCommand: 'Esegui comando',
    executePlan: 'Esegui piano',
  },
  en: {
    title: 'Supervisory control preview',
    manualNote: 'Manual test execution: the preview sends no commands. Physical control is ',
    armed: 'armed.',
    disabled: 'disabled.',
    autoUnavailable: 'Automatic control unavailable',
    alreadyAligned: 'Already aligned',
    symbolicPlan: 'Symbolic plan available',
    desired: 'Desired',
    observed: 'Observed',
    plannedActions: 'Planned actions',
    plan: 'Plan',
    valid: 'valid',
    unavailable: 'unavailable',
    requirements: 'Execution requirements',
    noActionRequired: 'no action required',
    met: 'met',
    unmet: 'unmet',
    readyForAdapter: 'Ready for a supervisory adapter. No command has been sent.',
    planReadyValidation: 'Supervisory plan ready. Home Assistant validation required.',
    technicalDetails: 'Technical details',
    command: 'Command',
    confirmReal: 'Confirm real command',
    willSend: 'Domus will send a real command to',
    mode: 'Mode',
    target: 'Target',
    actions: 'Actions',
    cancel: 'Cancel',
    sendCommand: 'Send command',
    executePlan: 'Execute plan',
  },
  fr: {
    title: 'Aperçu du contrôle superviseur',
    manualNote: 'Exécution manuelle de test : l’aperçu n’envoie aucune commande. La commande physique est ',
    armed: 'activée.',
    disabled: 'désactivée.',
    autoUnavailable: 'Contrôle automatique indisponible',
    alreadyAligned: 'Déjà aligné',
    symbolicPlan: 'Plan symbolique disponible',
    desired: 'Souhaité',
    observed: 'Observé',
    plannedActions: 'Actions prévues',
    plan: 'Plan',
    valid: 'valide',
    unavailable: 'indisponible',
    requirements: 'Conditions d’exécution',
    noActionRequired: 'aucune action requise',
    met: 'remplies',
    unmet: 'non remplies',
    readyForAdapter: 'Prêt pour un adaptateur superviseur. Aucune commande envoyée.',
    planReadyValidation: 'Plan superviseur prêt. Validation de Home Assistant requise.',
    technicalDetails: 'Détails techniques',
    command: 'Commande',
    confirmReal: 'Confirmer la commande réelle',
    willSend: 'Domus enverra une commande réelle à',
    mode: 'Mode',
    target: 'Consigne',
    actions: 'Actions',
    cancel: 'Annuler',
    sendCommand: 'Envoyer la commande',
    executePlan: 'Exécuter le plan',
  },
} as const;

const REASON_LABELS = {
  it: {
    delivery_strategy_required: 'Più sistemi compatibili per questa zona.',
    no_compatible_terminal: 'Nessun sistema compatibile per questa zona.',
    no_target: 'Manca un target ambiente.',
    sensor_invalid: 'Temperatura ambiente non disponibile.',
    sensor_unit_unknown: 'Unità del sensore non riconosciuta.',
    endpoint_unavailable: 'Dispositivo non disponibile.',
    house_off: 'Clima della casa spento.',
    zone_off: 'Zona spenta.',
  },
  en: {
    delivery_strategy_required: 'Multiple compatible systems for this zone.',
    no_compatible_terminal: 'No compatible system for this zone.',
    no_target: 'Room target is missing.',
    sensor_invalid: 'Room temperature unavailable.',
    sensor_unit_unknown: 'Sensor unit is unknown.',
    endpoint_unavailable: 'Device unavailable.',
    house_off: 'House climate is off.',
    zone_off: 'Zone is off.',
  },
  fr: {
    delivery_strategy_required: 'Plusieurs systèmes compatibles pour cette zone.',
    no_compatible_terminal: 'Aucun système compatible pour cette zone.',
    no_target: 'La consigne de la pièce manque.',
    sensor_invalid: 'Température de la pièce indisponible.',
    sensor_unit_unknown: 'Unité du capteur inconnue.',
    endpoint_unavailable: 'Appareil indisponible.',
    house_off: 'Le climat de la maison est éteint.',
    zone_off: 'Zone éteinte.',
  },
} as const;

const PHYSICAL_LABELS = {
  it: {
    linux_ha_validation_required: 'Validazione Home Assistant su Linux richiesta.',
    endpoint_not_owned: 'Dispositivo configurato per il solo monitoraggio.',
    sensor_freshness_unknown: 'Freschezza del sensore non verificata.',
    sensor_stale: 'Campione del sensore oltre l’età massima configurata.',
    hydronic_dependency_unmanaged: 'Dipendenza idronica non gestita.',
    unsupported_direct_actuator: 'Controllo diretto dell’attuatore non supportato.',
    composite_execution_not_supported: 'Dispositivo composito non supportato.',
    condensation_safety_not_implemented: 'Sicurezza anticondensa non disponibile.',
    shared_equipment_coordination_required: 'Coordinamento del sistema condiviso non disponibile.',
    delivery_strategy_required: 'Strategia di distribuzione necessaria.',
    no_command_required: 'Il dispositivo è già allineato.',
    plan_stale: 'Il piano non è più attuale.',
    unsupported_hvac_mode: 'La modalità richiesta non è supportata dal dispositivo.',
    target_outside_endpoint_range: 'Il target è fuori dal range del dispositivo.',
    sensor_outside_plausible_range: 'Temperatura ambiente fuori dal range plausibile.',
    execution_disabled: 'Controllo fisico disattivato.',
  },
  en: {
    linux_ha_validation_required: 'Linux Home Assistant validation required.',
    endpoint_not_owned: 'Device is configured for monitoring only.',
    sensor_freshness_unknown: 'Sensor freshness is unverified.',
    sensor_stale: 'Sensor sample exceeds the configured maximum age.',
    hydronic_dependency_unmanaged: 'Hydronic dependency is unmanaged.',
    unsupported_direct_actuator: 'Direct actuator control is unsupported.',
    composite_execution_not_supported: 'Composite device control is unsupported.',
    condensation_safety_not_implemented: 'Condensation protection is unavailable.',
    shared_equipment_coordination_required: 'Shared equipment coordination is unavailable.',
    delivery_strategy_required: 'A delivery strategy is required.',
    no_command_required: 'The device is already aligned.',
    plan_stale: 'The plan is no longer current.',
    unsupported_hvac_mode: 'The requested mode is unsupported by the device.',
    target_outside_endpoint_range: 'The target is outside the device range.',
    sensor_outside_plausible_range: 'Room temperature is outside the plausible range.',
    execution_disabled: 'Physical control is disabled.',
  },
  fr: {
    linux_ha_validation_required: 'Validation de Home Assistant sous Linux requise.',
    endpoint_not_owned: 'Appareil configuré pour la seule surveillance.',
    sensor_freshness_unknown: 'Fraîcheur du capteur non vérifiée.',
    sensor_stale: 'Mesure du capteur plus ancienne que l’âge maximal configuré.',
    hydronic_dependency_unmanaged: 'Dépendance hydraulique non gérée.',
    unsupported_direct_actuator: 'Commande directe de l’actionneur non prise en charge.',
    composite_execution_not_supported: 'Appareil composite non pris en charge.',
    condensation_safety_not_implemented: 'Protection anticondensation indisponible.',
    shared_equipment_coordination_required: 'Coordination de l’équipement partagé indisponible.',
    delivery_strategy_required: 'Stratégie de distribution nécessaire.',
    no_command_required: 'L’appareil est déjà aligné.',
    plan_stale: 'Le plan n’est plus à jour.',
    unsupported_hvac_mode: 'Le mode demandé n’est pas pris en charge par l’appareil.',
    target_outside_endpoint_range: 'La consigne est hors de la plage de l’appareil.',
    sensor_outside_plausible_range: 'Température de la pièce hors de la plage plausible.',
    execution_disabled: 'Commande physique désactivée.',
  },
} as const;

type OverrideChoice = 'next_schedule_event' | 'duration_30' | 'duration_60' | 'duration_120' | 'until_time';

function ExecutionPreview({ value, config, runtime, canControl, busy, onExecute }: { value: ClimateExecutionPreview; config: ClimateHouseConfig; runtime: ClimateExecutionRuntime | undefined; canControl: boolean; busy: boolean; onExecute: (plan: ClimateExecutionPlan) => void }) {
  const { locale } = useI18n();
  const lang = locale === 'it' || locale === 'fr' ? locale : 'en';
  const p = PREVIEW_WORDS[lang];
  const [confirm, setConfirm] = useState<string | null>(null);
  useEffect(() => setConfirm(null), [value]);
  const reasonLabels: Record<string, string> = REASON_LABELS[lang];
  const physicalLabels: Record<string, string> = PHYSICAL_LABELS[lang];
  return <section className={`${PANEL} p-4 sm:p-5`} data-climate-execution-preview="true">
    <h3 className="text-base font-semibold">{p.title}</h3>
    <p className={`mt-1 text-xs ${MUTED}`}>{p.manualNote}{runtime?.armed ? (p.armed) : (p.disabled)}</p>
    <div className="mt-4 grid gap-3 sm:grid-cols-2">{value.plans.map((plan) => <article key={plan.zoneId} className="rounded-2xl border border-[color:var(--ui-border)] p-3 text-sm">
      <strong>{config.zones.find((zone) => zone.id === plan.zoneId)?.name ?? plan.zoneId}</strong>
      <p className={`mt-1 text-xs ${MUTED}`}>{plan.status === 'blocked' || plan.status === 'unresolved' ? (p.autoUnavailable) : plan.status === 'noop' ? (p.alreadyAligned) : (p.symbolicPlan)}</p>
      {plan.reasons[0] && reasonLabels[plan.reasons[0]] && <p className="mt-1 text-xs">{reasonLabels[plan.reasons[0]]}</p>}
      {plan.desired && <p className="mt-2">{p.desired}: {plan.desired.hvacMode} · {plan.desired.targetTemperature} {plan.desired.temperatureUnit}</p>}
      {plan.observed && <p>{p.observed}: {plan.observed.hvacMode} · {plan.observed.targetTemperature ?? '—'} {plan.observed.temperatureUnit}</p>}
      {plan.actions.length > 0 && <p className="mt-2 text-xs">{p.plannedActions}: {plan.actions.map((action) => `${action.kind} ${action.value}`).join(' → ')}</p>}
      <div className="mt-3 border-t border-current/10 pt-2 text-xs"><p className="font-semibold">{p.plan}: {plan.status === 'eligible' || plan.status === 'noop' ? (p.valid) : (p.unavailable)}</p><p className="mt-1 font-semibold">{p.requirements}: {plan.status === 'noop' ? (p.noActionRequired) : plan.physicalExecutionAllowed ? (p.met) : (p.unmet)}</p>{plan.physicalExecutionAllowed && <p className="mt-1">{p.readyForAdapter}</p>}{plan.status === 'eligible' && plan.physicalBlockers.length === 1 && plan.physicalBlockers[0] === 'linux_ha_validation_required' && <p className="mt-1">{p.planReadyValidation}</p>}{plan.physicalBlockers.length > 0 && <ul className="mt-1 list-disc space-y-1 pl-4">{plan.physicalBlockers.map((blocker) => <li key={blocker}>{physicalLabels[blocker] ?? reasonLabels[blocker] ?? blocker}</li>)}</ul>}</div>
      <details className="mt-2 text-xs"><summary>{p.technicalDetails}</summary><p>endpoint: {plan.endpointId ?? '—'} · status: {plan.status}</p><p>reason: {plan.reasons.join(', ') || '—'}</p><p>physical: {plan.physicalExecutionAllowed ? 'allowed' : 'blocked'}</p></details>
      {runtime?.zones[plan.zoneId]?.currentCorrelation && <p className="mt-2 text-xs" data-climate-command-status={runtime.zones[plan.zoneId].currentCorrelation?.status}>{p.command}: {runtime.zones[plan.zoneId].currentCorrelation?.status}{runtime.zones[plan.zoneId].currentCorrelation?.failureReason ? ` · ${runtime.zones[plan.zoneId].currentCorrelation?.failureReason}` : ''}</p>}
      {canControl && runtime?.armed && plan.physicalExecutionAllowed && plan.actions.length > 0 && <div className="mt-3">
        {confirm === plan.zoneId ? <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs" role="group" aria-label={p.confirmReal}>
          <p className="font-semibold">{p.willSend} {config.endpoints.find((endpoint) => endpoint.id === plan.endpointId)?.name ?? plan.entityId}.</p>
          <p>{p.mode}: {plan.desired?.hvacMode} · {p.target}: {plan.desired?.targetTemperature} {plan.desired?.temperatureUnit}</p>
          <p>{p.actions}: {plan.actions.map((action) => `${action.kind} ${action.value}`).join(' → ')}</p>
          <div className="mt-2 flex gap-2"><button type="button" className="liquid-glass-control min-h-10 rounded-xl px-3" onClick={() => setConfirm(null)}>{p.cancel}</button><button type="button" disabled={busy} className="liquid-glass-control min-h-10 rounded-xl px-3 font-semibold" onClick={() => { setConfirm(null); onExecute(plan); }}>{p.sendCommand}</button></div>
        </div> : <button type="button" disabled={busy} onClick={() => setConfirm(plan.zoneId)} className="liquid-glass-control min-h-10 rounded-xl px-3 text-xs font-semibold">{p.executePlan}</button>}
      </div>}
    </article>)}</div>
  </section>;
}

function OverrideControls({ state, resolution, canControl, busy, onCreate, onClear }: {
  state: ClimateZoneState; resolution: ClimateAutoResolution | null | undefined; canControl: boolean; busy: boolean;
  onCreate: (target: number, mode: ClimateOverrideExpiryMode, options: { durationMinutes?: number; untilTime?: string }) => void;
  onClear: () => void;
}) {
  const { locale } = useI18n();
  const t = words[locale];
  const nextAvailable = Boolean(resolution?.nextEvent);
  const [target, setTarget] = useState(state.derived.effectiveTarget?.toString() ?? '');
  const [choice, setChoice] = useState<OverrideChoice>(nextAvailable ? 'next_schedule_event' : 'duration_60');
  const [untilTime, setUntilTime] = useState('');
  useEffect(() => setTarget(state.derived.effectiveTarget?.toString() ?? ''), [state.derived.effectiveTarget]);
  useEffect(() => { if (!nextAvailable && choice === 'next_schedule_event') setChoice('duration_60'); }, [nextAvailable, choice]);
  const validTarget = target !== '' && Number.isFinite(Number(target)) && Number(target) >= 5 && Number(target) <= 40;
  const activeOverride = state.override;
  const expiryLabel = activeOverride?.expiresAtLocalTime ? `${activeOverride.expiresAtLocalTime}${activeOverride.expiresAtLocalDate ? ` · ${activeOverride.expiresAtLocalDate}` : ''}` : activeOverride?.expiresAt ?? '';
  const submit = () => {
    if (!validTarget) return;
    if (choice === 'next_schedule_event') onCreate(Number(target), 'next_schedule_event', {});
    else if (choice === 'until_time') onCreate(Number(target), 'until_time', { untilTime });
    else onCreate(Number(target), 'duration', { durationMinutes: Number(choice.split('_')[1]) });
  };
  return <div className="mt-3 space-y-3 border-t border-current/10 pt-3 text-xs">
    <p>{t.plannedTarget}: {state.derived.scheduledTarget === null || state.derived.scheduledTarget === undefined ? '—' : `${state.derived.scheduledTarget.toFixed(1)}°`}</p>
    {activeOverride && <div className="space-y-1"><p className="font-semibold">{t.temporary} · {activeOverride.targetTemperature.toFixed(1)}°</p><p>{activeOverride.expiryMode === 'next_schedule_event' ? `${t.untilNext} · ${expiryLabel}` : `${t.until} ${expiryLabel}`}</p>{state.derived.scheduledTarget !== null && state.derived.scheduledTarget !== undefined && <p>{t.program}: {resolution?.activeProfileName ?? ''} · {state.derived.scheduledTarget.toFixed(1)}°</p>}{canControl && <button type="button" disabled={busy} onClick={onClear} className="liquid-glass-control min-h-11 rounded-xl px-3 text-xs font-semibold">{t.clearOverride}</button>}</div>}
    {canControl && <div className="flex flex-wrap items-end gap-2"><label>{t.target}<input type="number" min="5" max="40" step="0.5" value={target} disabled={busy} onChange={(event) => setTarget(event.target.value)} className="liquid-glass-control mt-1 block min-h-11 w-24 rounded-xl px-2 text-sm" /></label><label>{t.expiry}<select value={choice} disabled={busy} onChange={(event) => setChoice(event.target.value as OverrideChoice)} className="liquid-glass-control mt-1 block min-h-11 rounded-xl px-2 text-sm">{nextAvailable && <option value="next_schedule_event">{t.untilNext}</option>}<option value="duration_30">{t.for30}</option><option value="duration_60">{t.for60}</option><option value="duration_120">{t.for120}</option><option value="until_time">{t.untilTime}</option></select></label>{choice === 'until_time' && <label>{t.untilTime}<input type="time" value={untilTime} disabled={busy} onChange={(event) => setUntilTime(event.target.value)} className="liquid-glass-control mt-1 block min-h-11 rounded-xl px-2 text-sm" /></label>}<button type="button" disabled={busy || !validTarget || (choice === 'until_time' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(untilTime))} onClick={submit} className="liquid-glass-control min-h-11 rounded-xl px-3 text-xs font-semibold">{t.applyOverride}</button></div>}
    {canControl && target !== '' && !validTarget && <p role="alert">{t.invalidTarget}</p>}
  </div>;
}

function ZoneCard({ zone, config, state, controlMode, activeProfileName, autoResolution, canControl, busy, onWrite, onCreateOverride, onClearOverride }: { zone: ClimateHouseConfig['zones'][number]; config: ClimateHouseConfig; state: ClimateZoneState; controlMode: ClimateControlMode; activeProfileName: string | null; autoResolution: ClimateAutoResolution | null | undefined; canControl: boolean; busy: boolean; onWrite: (mode: ClimateZoneMode, target: number | null) => void; onCreateOverride: (target: number, mode: ClimateOverrideExpiryMode, options: { durationMinutes?: number; untilTime?: string }) => void; onClearOverride: () => void }) {
  const { locale } = useI18n();
  const t = words[locale];
  const [draftTarget, setDraftTarget] = useState(state.intent.targetTemperature?.toString() ?? '');
  useEffect(() => setDraftTarget(state.intent.targetTemperature?.toString() ?? ''), [state.intent.targetTemperature]);
  const status = state.derived.thermalStatus;
  const active = status === 'needs_heating' || status === 'needs_cooling';
  const tone = status === 'needs_cooling' ? 'cool' : status === 'needs_heating' ? 'heat' : 'auto';
  const Icon = status === 'unknown' ? TriangleAlert : status === 'needs_cooling' ? Snowflake : status === 'needs_heating' ? Flame : Thermometer;
  const label = status === 'off' ? t.off : status === 'unknown' ? state.derived.thermalReason === 'no_target' ? `${t.noTarget} ${activeProfileName ?? ''}` : state.derived.thermalReason === 'sensor_unavailable' ? t.sensorMissing : t.unknown : status === 'satisfied' ? t.satisfied : t[status];
  return <article className={`dv-tile dv-climate dv-cl-${tone} ${active ? 'is-lit-climate' : status === 'unknown' ? 'is-unavailable' : 'is-on'} !h-full min-h-[208px] w-full p-4 text-left`}>
    <div className="dv-climate-top flex w-full items-center gap-3"><span className="dv-icon-button" aria-hidden="true"><Icon size={21} /></span><div><strong className="block text-[15px] font-semibold">{zone.name}</strong><span className="text-[13px]">{label}</span></div></div>
    <div className="dv-climate-mid mt-4 flex w-full justify-between gap-3"><div><span className="block text-xs">{t.current}</span><strong className="text-4xl tabular-nums">{state.observed.temperature === null ? '—' : `${state.observed.temperature.toFixed(1)}°`}</strong></div><div className="dv-climate-room"><b>{state.derived.effectiveTarget === null ? '—' : `${state.derived.effectiveTarget.toFixed(1)}°`}</b><span>{t.target}</span></div></div>
    {state.derived.targetSource === 'schedule' && <p className="mt-3 text-xs">{t.scheduled}</p>}
    {state.derived.autoPendingConfiguration && state.derived.targetReason === 'no_schedule' && <p className="mt-3 text-xs">{t.pending}</p>}
    <div className="dv-climate-foot mt-3 w-full border-t border-current/10 pt-2 text-xs"><span>{t.candidates}: {state.derived.compatiblePaths.length ? state.derived.compatiblePaths.map((path) => config.endpoints.find((item) => item.id === path.terminalId)?.name ?? path.terminalId).join(', ') : t.noCandidates}</span></div>
    {state.derived.compatiblePaths.some((path) => path.humidityConstraintPresent) && <p className="mt-2 text-xs">{t.constraint}</p>}
    {state.derived.terminals.some((terminal) => terminal.targetMismatch) && <p className="mt-2 text-xs">{t.mismatch}</p>}
    {controlMode === 'auto' && <OverrideControls state={state} resolution={autoResolution} canControl={canControl} busy={busy} onCreate={onCreateOverride} onClear={onClearOverride} />}
    {canControl && <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-current/10 pt-3"><label className="text-xs">{t.zoneMode}<select value={state.intent.mode} disabled={busy} onChange={(event) => onWrite(event.target.value as ClimateZoneMode, state.intent.targetTemperature)} className="liquid-glass-control mt-1 block min-h-10 rounded-xl px-2 text-sm"><option value="follow_house">{t.follow}</option><option value="off">{t.off}</option></select></label>{controlMode === 'manual' && <><label className="text-xs">{t.target}<input type="number" min="5" max="40" step="0.5" value={draftTarget} disabled={busy} onChange={(event) => setDraftTarget(event.target.value)} className="liquid-glass-control mt-1 block min-h-10 w-24 rounded-xl px-2 text-sm" /></label><button type="button" disabled={busy || (draftTarget !== '' && (!Number.isFinite(Number(draftTarget)) || Number(draftTarget) < 5 || Number(draftTarget) > 40))} onClick={() => onWrite(state.intent.mode, draftTarget === '' ? null : Number(draftTarget))} className="liquid-glass-control min-h-10 rounded-xl px-3 text-xs font-semibold">{t.save}</button></>}</div>}
  </article>;
}

export function ClimateRuntimePanel({ config, callApi, states, canControl }: { config: ClimateHouseConfig; callApi: ClimateCallApi; states: MockEntityStateMap; canControl: boolean }) {
  const { locale } = useI18n();
  const t = words[locale];
  const [response, setResponse] = useState<ClimateStateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [executionResult, setExecutionResult] = useState<ClimateExecutionResult | null>(null);
  const [reload, setReload] = useState(0);
  const observedKey = climateObservedKey(config, states);
  useEffect(() => {
    let active = true;
    getClimateState(callApi).then((value) => { if (active) { setResponse(value); setError(null); } }).catch(() => { if (active) setError(t.unavailable); });
    return () => { active = false; };
  }, [callApi, observedKey, reload, t.unavailable]);
  const write = async (request: (revision: number) => Promise<ClimateStateResponse>) => {
    if (!response || busy || !canControl || !['absent', 'ready'].includes(response.state)) return;
    setBusy(true);
    try { setResponse(await request(response.revision)); setError(null); }
    catch { setError(t.conflict); }
    finally { setBusy(false); }
  };
  const execute = async (plan: ClimateExecutionPlan) => {
    if (busy || !canControl || !response?.executionRuntime?.armed || !plan.physicalExecutionAllowed || !plan.actions.length) return;
    setBusy(true);
    setExecutionResult(null);
    try {
      const result = await executeClimatePlan(callApi, plan);
      setExecutionResult(result);
      setResponse(await getClimateState(callApi));
      setError(null);
    } catch { setError(t.conflict); }
    finally { setBusy(false); }
  };
  const preview = response?.preview;
  return <section className="space-y-4" data-climate-runtime="true"><div className={`${PANEL} flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5`}><div><h3 className="text-lg font-semibold">{t.title}</h3><p className={`mt-1 text-xs ${MUTED}`}>{t.detail}</p></div><button type="button" onClick={() => setReload((count) => count + 1)} className="liquid-glass-control min-h-10 rounded-full px-4 text-xs">{t.reload}</button></div>
    {error && <p role="alert" className="rounded-xl bg-amber-500/10 p-3 text-sm">{error}</p>}
    {preview ? <><div className={`${PANEL} flex flex-wrap gap-4 p-4`}><label className="text-xs font-semibold">{t.mode}<select value={preview.house.operatingMode} disabled={!canControl || busy || !['absent', 'ready'].includes(response?.state ?? '')} onChange={(event) => write((revision) => setHouseIntent(callApi, event.target.value as ClimateOperatingMode, preview.house.controlMode, revision))} className="liquid-glass-control mt-1 block min-h-11 rounded-xl px-3 text-sm"><option value="off">{t.off}</option><option value="heating">{t.heating}</option><option value="cooling">{t.cooling}</option></select></label><label className="text-xs font-semibold">{t.control}<select value={preview.house.controlMode} disabled={!canControl || busy || !['absent', 'ready'].includes(response?.state ?? '')} onChange={(event) => write((revision) => setHouseIntent(callApi, preview.house.operatingMode, event.target.value as ClimateControlMode, revision))} className="liquid-glass-control mt-1 block min-h-11 rounded-xl px-3 text-sm"><option value="manual">{t.manual}</option><option value="auto">{t.auto}</option></select></label></div>
      {preview.house.controlMode === 'auto' && preview.autoResolution?.status === 'resolved' && <div className={`${PANEL} flex flex-wrap items-center gap-x-6 gap-y-2 p-4 text-sm`}><span>{t.active}: <strong>{preview.autoResolution.activeProfileName}</strong></span>{preview.autoResolution.nextEvent && <span>{t.next}: <strong>{preview.autoResolution.nextEvent.time} · {preview.autoResolution.nextEvent.profileName ?? preview.autoResolution.nextEvent.profileId}</strong></span>}</div>}
      {preview.house.controlMode === 'auto' && preview.autoResolution?.status !== 'resolved' && <p className={`${PANEL} p-4 text-sm`}>{preview.autoResolution?.status === 'timezone_unavailable' ? t.timezoneMissing : preview.autoResolution?.status === 'no_schedule' || !preview.autoResolution ? t.pending : t.scheduleInvalid}</p>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{preview.zones.map((zoneState) => { const zone = config.zones.find((item) => item.id === zoneState.zoneId); return zone ? <ZoneCard key={zone.id} zone={zone} config={config} state={zoneState} controlMode={preview.house.controlMode} activeProfileName={preview.autoResolution?.activeProfileName ?? null} autoResolution={preview.autoResolution} canControl={canControl && ['absent', 'ready'].includes(response?.state ?? '')} busy={busy} onWrite={(mode, target) => write((revision) => setZoneIntent(callApi, zone.id, mode, target, revision))} onCreateOverride={(target, mode, options) => write((revision) => setZoneOverride(callApi, zone.id, target, mode, revision, options))} onClearOverride={() => write((revision) => clearZoneOverride(callApi, zone.id, revision))} /> : null; })}</div></> : !error && <p className={`${PANEL} p-4 text-sm`}>{t.unavailable}</p>}
    {executionResult && <p role="status" className={`${PANEL} p-3 text-sm`}>{t.executeResult}: {executionResult.status}{executionResult.failureReason ? ` · ${executionResult.failureReason}` : ''}{executionResult.blockers.length > 0 ? ` · ${executionResult.blockers.join(', ')}` : ''}</p>}
    {response?.executionPreview && <ExecutionPreview value={response.executionPreview} config={config} runtime={response.executionRuntime} canControl={canControl} busy={busy} onExecute={execute} />}
  </section>;
}

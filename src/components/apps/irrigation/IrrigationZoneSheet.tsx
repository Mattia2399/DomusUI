import type { CSSProperties } from 'react';
import { Clock3, ExternalLink, Pencil, Play, Square, TriangleAlert } from 'lucide-react';
import { GlassSheet } from '../../ui/GlassSheet';
import { GlassButton } from '../../ui/GlassButton';
import { GlassChips } from '../../ui/GlassChips';
import { GlassCountdown } from '../../ui/GlassCountdown';
import GlassVerticalSlider from '../../ui/GlassVerticalSlider';
import { GlassList } from '../../ui/GlassList';
import { GlassListRow } from '../../ui/GlassListRow';
import { useI18n } from '../../../i18n/I18nProvider';
import { useCan } from '../../../security/AccessControlProvider';
import type { IrrigationZoneCardModel } from './IrrigationDashboardCards';
import type { TodayZoneLine } from './irrigationTodayModel';
import './irrigationToday.css';

/*
 * The panel of a zone, opened from its tile in Oggi. docs/design/irrigazione/irrigazione-prototipo.html
 * (sheetZone): the name and the line of the tile; then, by its state,
 * - watering by hand: the ring of the time left and "Ferma";
 * - to check: what to do and, when the valve answers, "Prova un minuto";
 * - ready: the minutes (slider and chips) and "Annaffia N minuti"; with rain the command waits.
 * Under it, the programs it is in and "Modifica la zona". The litres of the prototype are not here:
 * the Core does not know the flow of a zone.
 */

const CHIP_MINUTES = [5, 10, 15, 20, 30] as const;

type Props = {
  zone: IrrigationZoneCardModel | null;
  /** The line of its tile in Oggi, from the Core (Prossima, In corso, Ferma per pioggia…). */
  line?: TodayZoneLine | null;
  duration: number;
  onDurationChange: (duration: number) => void;
  onClose: () => void;
  onStart: (minutes?: number) => void;
  onStop: () => void;
  commandAvailable: boolean;
  rainBlocked: boolean;
  rainBlockMessage: string;
  /** The names of the programs that water this zone. */
  programs?: string[];
  onOpenPrograms?: () => void;
  /** Only for who may change the zones. */
  onEditZone?: () => void;
  /** "Vedi cosa fare" of a fault: what to do, from the real reason, and the Repairs of Home Assistant. */
  attention?: { text: string; repairsUrl: string } | null;
};

export function IrrigationZoneSheet({
  zone,
  line = null,
  duration,
  onDurationChange,
  onClose,
  onStart,
  onStop,
  commandAvailable,
  rainBlocked,
  rainBlockMessage,
  programs = [],
  onOpenPrograms,
  onEditZone,
  attention = null,
}: Props) {
  const { t } = useI18n();
  const canControl = useCan('irrigation.control');
  const manual = Boolean(zone?.isManualActive);
  const valveDown = zone?.status === 'alert';
  const toCheck = Boolean(attention) || valveDown || line?.kind === 'alert';
  // Watering from a program: its commands are in the photo of Oggi, not here.
  const programRunning = !manual && (line?.kind === 'on' || line?.kind === 'paused');
  const pending = Boolean(zone?.isCommandPending);
  const maxDuration = zone?.maximumManualDurationMin ?? 30;
  const canStart = canControl && commandAvailable && Boolean(zone?.entityId) && !valveDown && !pending;
  const minutes = Math.min(duration, maxDuration);

  // The command sits under the minutes or the ring, before the rows, as in the prototype.
  let command = null;
  if (zone && canControl) {
    if (manual) {
      command = (
        <GlassButton variant="pill" on className="page-sheet-action" disabled={!commandAvailable || pending} onClick={onStop}>
          <Square size={15} fill="currentColor" aria-hidden="true" />
          {t('irrigation.today.zone.stop')}
        </GlassButton>
      );
    } else if (toCheck) {
      // A short try, only when the valve answers: it says whether water passes.
      if (canStart) {
        command = (
          <GlassButton variant="pill" on className="page-sheet-action" onClick={() => onStart(1)}>
            {t('irrigation.today.zone.tryMinute')}
          </GlassButton>
        );
      }
    } else if (!programRunning) {
      command = (
        <>
          <GlassButton variant="pill" className="page-sheet-action" disabled={!canStart || rainBlocked} onClick={() => onStart(minutes)}>
            <Play size={14} fill="currentColor" aria-hidden="true" />
            {t('irrigation.today.zone.waterFor', { minutes })}
          </GlassButton>
          {rainBlocked ? <p className="page-sheet-note">{rainBlockMessage}</p> : null}
        </>
      );
    }
  }

  const remaining = zone?.manualRemainingSeconds ?? 0;
  const total = Math.max(remaining, zone?.manualTotalSeconds ?? 0);

  return (
    <GlassSheet isOpen={Boolean(zone)} onClose={onClose} title={zone?.name ?? ''} detail={line?.text ?? zone?.detail}>
      {zone ? (
        <div className="irrigation-zone-sheet">
          {toCheck && !manual ? (
            <div role="note" className="irrigation-zone-sheet-note">
              <TriangleAlert size={20} aria-hidden="true" />
              <span>
                {attention?.text ?? t(valveDown ? 'irrigation.today.fix.valveUnavailable' : 'irrigation.today.fix.unknown', { name: zone.name })}
                {attention ? (
                  <a href={attention.repairsUrl} target="_blank" rel="noopener noreferrer">
                    {t('irrigation.today.fix.repairs')}
                    <ExternalLink size={15} aria-hidden="true" />
                  </a>
                ) : null}
              </span>
            </div>
          ) : null}

          {/* Running, the time comes from the deadline; paused, it is frozen. Without either it is not known. */}
          {manual && remaining > 0 ? (
            <div className="irrigation-zone-sheet-ring" style={{ '--device-accent': 'var(--fn-accent)' } as CSSProperties}>
              <GlassCountdown remaining={remaining} total={total} label={t('irrigation.today.remaining')} note={t('irrigation.today.zone.left')} />
            </div>
          ) : null}

          {!manual && !toCheck && !programRunning && canControl ? (
            <div className="irrigation-zone-sheet-minutes">
              <GlassVerticalSlider
                value={minutes}
                min={1}
                max={maxDuration}
                step={1}
                onValueChange={onDurationChange}
                label={t('irrigation.today.zoneDuration')}
                valueText={`${minutes} ${t('irrigation.today.minutes')}`}
                display={`${minutes} min`}
                fillStyle={{ background: 'var(--fn-accent)' }}
                disabled={!canStart}
              />
              <GlassChips
                ariaLabel={t('irrigation.today.zoneDuration')}
                value={minutes}
                onChange={onDurationChange}
                disabled={!canStart}
                options={CHIP_MINUTES.filter((value) => value <= maxDuration).map((value) => ({ value, label: `${value} min` }))}
                className="irrigation-zone-sheet-chips"
              />
            </div>
          ) : null}

          {command}

          {programs.length > 0 || onEditZone ? (
            <GlassList>
              {programs.length > 0 ? (
                <GlassListRow
                  title={t('irrigation.today.zone.inPrograms')}
                  note={programs.join(', ')}
                  icon={<Clock3 size={17} />}
                  iconShape="square"
                  tone="irrigation"
                  opens={Boolean(onOpenPrograms)}
                  onPress={onOpenPrograms}
                />
              ) : null}
              {onEditZone ? (
                <GlassListRow
                  title={t('irrigation.today.zone.edit')}
                  note={t('irrigation.today.zone.editDetail')}
                  icon={<Pencil size={16} />}
                  iconShape="square"
                  opens
                  onPress={onEditZone}
                />
              ) : null}
            </GlassList>
          ) : null}
        </div>
      ) : null}
    </GlassSheet>
  );
}

export default IrrigationZoneSheet;

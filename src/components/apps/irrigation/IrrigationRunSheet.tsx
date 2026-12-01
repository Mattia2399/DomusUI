import { useEffect, useState } from 'react';
import { Clock3, Play } from 'lucide-react';
import { GlassSheet } from '../../ui/GlassSheet';
import { GlassChoiceRows } from '../../ui/GlassListRow';
import { useI18n } from '../../../i18n/I18nProvider';
import type { IrrigationProgram } from './irrigationConfigurationModel';
import { irrigationEffectiveMinutes } from './irrigationTodayModel';

/*
 * "Annaffia ora": which program to start now, the zones one after the other. The sheet is the short
 * confirmation: nothing starts before "Inizia". docs/design/irrigazione/irrigazione-prototipo.html
 * (sheetRun). "Tutto il giardino" of the prototype is not here: the Core starts programs, not the garden.
 */
type Props = {
  isOpen: boolean;
  programs: IrrigationProgram[];
  seasonalPercent: number;
  maximumMinutes: number;
  onClose: () => void;
  onStart: (programId: string) => Promise<void>;
};

export function IrrigationRunSheet({ isOpen, programs, seasonalPercent, maximumMinutes, onClose, onStart }: Props) {
  const { t } = useI18n();
  const [chosen, setChosen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (isOpen) setChosen((current) => (current && programs.some((program) => program.id === current) ? current : programs[0]?.id ?? null));
  }, [isOpen, programs]);
  const minutes = (program: IrrigationProgram) =>
    program.zones.reduce((sum, step) => sum + irrigationEffectiveMinutes(step.minutes, seasonalPercent, maximumMinutes), 0);
  return (
    <GlassSheet
      isOpen={isOpen}
      onClose={() => { if (!busy) onClose(); }}
      title={t('irrigation.today.runSheet.title')}
      detail={t('irrigation.today.runSheet.detail')}
      note={t('irrigation.today.runSheet.note')}
      action={{
        label: t('irrigation.today.runSheet.start'),
        icon: <Play size={16} fill="currentColor" />,
        disabled: !chosen || busy,
        onPress: () => {
          if (!chosen) return;
          setBusy(true);
          void onStart(chosen).finally(() => setBusy(false));
        },
      }}
    >
      <GlassChoiceRows
        ariaLabel={t('irrigation.today.runSheet.title')}
        value={chosen}
        onChange={setChosen}
        disabled={busy}
        options={programs.map((program) => ({
          value: program.id,
          label: program.name,
          note: t(program.zones.length === 1 ? 'irrigation.today.runSheet.oneZone' : 'irrigation.today.runSheet.zones', { count: program.zones.length, minutes: minutes(program) }),
          icon: <Clock3 size={16} strokeWidth={2} aria-hidden="true" />,
        }))}
      />
    </GlassSheet>
  );
}

export default IrrigationRunSheet;

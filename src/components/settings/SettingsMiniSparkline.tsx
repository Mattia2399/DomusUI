import { GlassChartPlot } from '../ui/GlassChartPlot';
import { useI18n } from '../../i18n/I18nProvider';

/** The CPU trend of Settings › System: the last 24 readings, as the shared glass line with its area. */
export function MiniSparkline({ data }: { id?: string; data: number[] }) {
  const { t } = useI18n();
  return (
    <GlassChartPlot
      points={data.slice(-24)}
      area
      className="h-full"
      emptyLabel={<span className="text-[11px] font-medium text-[color:var(--ui-text-secondary)]">{t('settings.system.insufficientData')}</span>}
    />
  );
}

export default MiniSparkline;

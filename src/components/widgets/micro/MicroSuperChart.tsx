import React from 'react';
import { GlassChartPlot } from '../../ui/GlassChartPlot';
import type { MicroWidget } from '../../../types/dashboardModels';
import type { MockEntityState } from '../../../types/ha';
import { useI18n } from '../../../i18n/I18nProvider';

type MicroSuperChartProps = {
  widget: MicroWidget;
  state?: MockEntityState;
  history?: number[];
};

function parseNumber(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string') {
    const parsed = Number.parseFloat(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return undefined;
}

function resolveCurrentValue(state: MockEntityState | undefined) {
  const rawAttributes = state?.rawAttributes;
  return (
    parseNumber(state?.numericValue) ??
    parseNumber(state?.state) ??
    parseNumber(rawAttributes?.value) ??
    parseNumber(rawAttributes?.current_value) ??
    parseNumber(rawAttributes?.temperature)
  );
}

function resolveChartType(widget: MicroWidget): 'line' | 'area' | 'bar' {
  if (widget.superChartType === 'area' || widget.superChartType === 'bar') {
    return widget.superChartType;
  }
  return 'line';
}

function buildSeries(history: number[] | undefined, fallbackValue: number | undefined) {
  const finiteHistory = (history ?? []).filter((value) => Number.isFinite(value));
  return finiteHistory.length >= 2
    ? finiteHistory.slice(-18)
    : fallbackValue !== undefined
      ? [fallbackValue, fallbackValue]
      : [];
}

/** Bars from the lowest value up, as the bar chart did. */
function MicroBars({ values }: { values: number[] }) {
  const low = Math.min(0, ...values);
  const high = Math.max(...values);
  const span = high - low || 1;
  return (
    <div className="flex h-full w-full items-end gap-[2px]" aria-hidden="true">
      {values.map((value, index) => (
        <span
          key={index}
          className="max-w-2 flex-1 rounded-t-[3px] bg-[color:var(--ui-accent)] opacity-80"
          style={{ height: `${Math.max(4, ((value - low) / span) * 100)}%` }}
        />
      ))}
    </div>
  );
}

export function MicroSuperChart({ widget, state, history }: MicroSuperChartProps) {
  const { t } = useI18n();
  const label = widget.label?.trim() || state?.rawAttributes?.friendly_name?.toString() || widget.entity;
  const unit =
    (state?.unit ?? state?.rawAttributes?.unit_of_measurement ?? state?.rawAttributes?.native_unit_of_measurement)?.toString() ??
    '';
  const chartType = resolveChartType(widget);
  const currentValue = resolveCurrentValue(state);
  const formattedValue = currentValue !== undefined ? `${Math.round(currentValue * 10) / 10}${unit ? ` ${unit}` : ''}` : '--';
  const series = buildSeries(history, currentValue);

  return (
    <div className="min-h-[4.25rem] rounded-2xl border border-[color:var(--ui-border)] bg-[color:var(--ui-fill-tertiary)] px-3 py-2.5 text-[color:var(--ui-text-primary)] transition-all duration-200 ease-out hover:-translate-y-[1px] hover:border-[color:var(--ui-border-strong)] hover:bg-[color:var(--ui-fill-secondary)] hover:shadow-[0_8px_24px_var(--ui-shadow-soft)]">
      <div className="flex h-full min-w-0 flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate text-sm font-medium leading-tight text-[color:var(--ui-text-primary)]">{label}</p>
          <p className="shrink-0 text-[11px] font-semibold leading-tight text-[color:var(--ui-text-secondary)]">{formattedValue}</p>
        </div>
        <div className="h-10 w-full">
          {series.length >= 2 ? (
            chartType === 'bar' ? <MicroBars values={series} /> : <GlassChartPlot points={series} area={chartType === 'area'} className="h-full" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[11px] text-[color:var(--ui-text-tertiary)]">{t('card.noData')}</div>
          )}
        </div>
      </div>
    </div>
  );
}

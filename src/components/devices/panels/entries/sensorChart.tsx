import React, { useState } from 'react';
import type { SeriesPoint } from '../../model/sensor';
import { windRose, windSector, type SensorChart } from '../../model/sensorPanel';

/*
 * The charts of the panel of a sensor (roadmap point 48): the line and what
 * grows from it (area, steps, quality bands, gusts, points), the wind rose and
 * the bars. They draw what the panel gives them; the words come from the panel.
 */

type LineChartProps = {
  points: SeriesPoint[];
  chart: SensorChart;
  value: number | null;
  /** The gusts of the wind, from a sensor of the same station. */
  gusts?: SeriesPoint[];
  title: string;
  /** The name written on the band, as "ideale 20–23°". */
  bandName?: string;
  /** What the finger reads on a point: its time and its value. */
  touchLabel: (point: SeriesPoint) => string;
  withUnit: (value: number) => string;
  words: { limit: string; low: string; gusts: (value: string) => string };
};

const pct = (value: number) => value.toFixed(2);

/** The scale of a line: its points, what the chart adds to them, and a little room. */
function scaleOf(values: number[], chart: SensorChart) {
  if (chart.domain) return { y0: chart.domain[0], y1: chart.domain[1] };
  let low = Math.min(...values);
  let high = Math.max(...values);
  if (chart.band) {
    const width = chart.band[1] - chart.band[0];
    low = Math.min(low, chart.band[0] - width * 0.25);
    high = Math.max(high, chart.band[1] + width * 0.25);
  }
  if (chart.nominal) {
    low = Math.min(low, chart.nominal.value);
    high = Math.max(high, chart.nominal.value);
  }
  if (chart.limit !== undefined && high > chart.limit * 0.5) high = Math.max(high, chart.limit);
  if (chart.zero) {
    const reach = Math.max(Math.abs(low), Math.abs(high)) || 1;
    low = -reach;
    high = reach;
  }
  if (chart.minSpan && high - low < chart.minSpan) {
    const middle = (low + high) / 2;
    low = middle - chart.minSpan / 2;
    high = middle + chart.minSpan / 2;
  }
  const pad = (high - low) * 0.12 || 1;
  // What cannot be negative is not drawn below zero; an area stands on zero.
  const y0 = chart.shape === 'area' && low >= 0 ? 0 : low >= 0 ? Math.max(0, low - pad) : low - pad;
  return { y0, y1: high + pad };
}

export function SensorLineChart({ points, chart, value, gusts = [], title, bandName, touchLabel, withUnit, words }: LineChartProps) {
  const [touched, setTouched] = useState<number | null>(null);
  const { y0, y1 } = scaleOf([...points.map((point) => point.v), ...gusts.map((point) => point.v), ...(value !== null ? [value] : [])], chart);
  const yOf = (v: number) => (1 - (v - y0) / (y1 - y0 || 1)) * 100;
  const t0 = points[0]?.t ?? 0;
  const timeSpan = (points[points.length - 1]?.t ?? 1) - t0 || 1;
  const xOf = (t: number) => ((t - t0) / timeSpan) * 100;
  const steps = chart.shape === 'steps';
  const coordinates = points.flatMap((point, index) => {
    const here = `${pct(xOf(point.t))},${pct(yOf(point.v))}`;
    // A step keeps its value until the next one: across first, then up or down.
    return steps && index > 0 ? [`${pct(xOf(point.t))},${pct(yOf(points[index - 1].v))}`, here] : [here];
  });
  const inBox = (v: number) => Math.min(100, Math.max(0, yOf(v)));
  const extremeOf = (pick: (a: number, b: number) => boolean) => points.reduce<SeriesPoint | null>((best, point) => (best === null || pick(point.v, best.v) ? point : best), null);
  const highest = extremeOf((a, b) => a > b);
  const lowest = extremeOf((a, b) => a < b);
  const labelX = (point: SeriesPoint) => Math.min(76, Math.max(0, xOf(point.t) - 6));
  const touchedPoint = touched !== null ? points[touched] ?? null : null;
  const ink = chart.shape === 'zones';
  const gustTop = gusts.length > 0 ? Math.max(...gusts.map((point) => point.v)) : null;

  return (
    <div
      className="dv-chart"
      role="img"
      aria-label={title}
      data-testid="sensor-panel-line"
      data-shape={chart.shape}
      onPointerMove={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        const at = t0 + Math.min(1, Math.max(0, (event.clientX - box.left) / (box.width || 1))) * timeSpan;
        let nearest = 0;
        points.forEach((point, index) => { if (Math.abs(point.t - at) < Math.abs(points[nearest].t - at)) nearest = index; });
        setTouched(nearest);
      }}
      onPointerLeave={() => setTouched(null)}
      onPointerUp={(event) => { if (event.pointerType !== 'mouse') setTouched(null); }}
      onPointerCancel={() => setTouched(null)}
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {chart.zones?.map((zone, index) => {
          const from = index === 0 ? y0 : chart.zones![index - 1].to;
          const top = inBox(Math.min(zone.to, y1));
          const bottom = inBox(Math.max(from, y0));
          return bottom > top ? <rect key={index} x="0" y={pct(top)} width="100" height={pct(bottom - top)} className="dv-chart-zone" style={{ fill: zone.color }} /> : null;
        })}
        {chart.band ? <rect x="0" y={pct(inBox(chart.band[1]))} width="100" height={pct(Math.max(0, inBox(chart.band[0]) - inBox(chart.band[1])))} className="dv-chart-band" /> : null}
        {chart.nominal ? (
          <>
            <rect x="0" y={pct(inBox(chart.nominal.hi))} width="100" height={pct(Math.max(0, inBox(chart.nominal.lo) - inBox(chart.nominal.hi)))} className="dv-chart-band" />
            <line x1="0" x2="100" y1={pct(yOf(chart.nominal.value))} y2={pct(yOf(chart.nominal.value))} className="dv-chart-rule is-good" />
          </>
        ) : null}
        {chart.zero ? <line x1="0" x2="100" y1={pct(yOf(0))} y2={pct(yOf(0))} className="dv-chart-rule is-zero" /> : null}
        {chart.limit !== undefined && chart.limit <= y1 ? <line x1="0" x2="100" y1={pct(yOf(chart.limit))} y2={pct(yOf(chart.limit))} className="dv-chart-rule is-limit" /> : null}
        {chart.low !== undefined ? <line x1="0" x2="100" y1={pct(yOf(chart.low))} y2={pct(yOf(chart.low))} className="dv-chart-rule is-low" /> : null}
        {gusts.length > 1 ? (
          <polygon
            className="dv-chart-gust"
            points={[...gusts.map((point) => `${pct(xOf(point.t))},${pct(yOf(point.v))}`), ...[...points].reverse().map((point) => `${pct(xOf(point.t))},${pct(yOf(point.v))}`)].join(' ')}
          />
        ) : null}
        {chart.shape !== 'points' && chart.shape !== 'zones' && !chart.zero && !chart.nominal ? (
          <polygon points={`${pct(xOf(t0))},100 ${coordinates.join(' ')} 100,100`} className={chart.shape === 'area' || steps ? 'dv-chart-area is-strong' : 'dv-chart-area'} />
        ) : null}
        <polyline points={coordinates.join(' ')} className={chart.shape === 'points' ? 'dv-chart-line is-thin' : ink ? 'dv-chart-line is-ink' : 'dv-chart-line'} />
      </svg>
      {chart.limit !== undefined && chart.limit <= y1 ? <span className="dv-chart-rule-name is-limit" style={{ top: `${pct(yOf(chart.limit))}%` }}>{words.limit} {withUnit(chart.limit)}</span> : null}
      {chart.low !== undefined ? <span className="dv-chart-rule-name is-low" style={{ top: `${pct(yOf(chart.low))}%` }}>{words.low}</span> : null}
      {chart.band && bandName && yOf(chart.band[1]) >= 0 ? <span className="dv-chart-band-name" style={{ top: `${pct(yOf(chart.band[1]))}%` }}>{bandName}</span> : null}
      {chart.nominal ? <span className="dv-chart-band-name" style={{ top: `${pct(inBox(chart.nominal.hi))}%` }}>{withUnit(chart.nominal.value)}</span> : null}
      {gustTop !== null && !touchedPoint ? <span className="dv-chart-rule-name is-gust" style={{ top: `${pct(yOf(gustTop))}%` }}>{words.gusts(withUnit(gustTop))}</span> : null}
      {chart.shape === 'points'
        ? points.map((point) => <span key={point.t} className="dv-chart-dot is-point" style={{ top: `${pct(yOf(point.v))}%`, left: `${pct(xOf(point.t))}%` }} />)
        : null}
      {touchedPoint ? (
        <>
          <i className="dv-chart-scrub" style={{ left: `${pct(xOf(touchedPoint.t))}%` }} />
          <span className="dv-chart-dot is-touched" style={{ top: `${pct(yOf(touchedPoint.v))}%`, left: `${pct(xOf(touchedPoint.t))}%` }} />
          <span className="dv-chart-tip" style={{ left: `clamp(48px, ${pct(xOf(touchedPoint.t))}%, calc(100% - 48px))` }}>{touchLabel(touchedPoint)}</span>
        </>
      ) : null}
      {!touchedPoint && highest && lowest && highest.v !== lowest.v && chart.shape !== 'points' ? (
        <>
          <span className="dv-chart-y is-high" style={{ top: `max(0px, calc(${pct(yOf(highest.v))}% - 18px))`, left: `${pct(labelX(highest))}%` }}>{withUnit(highest.v)}</span>
          <span className="dv-chart-y is-low" style={{ top: `min(calc(100% - 14px), calc(${pct(yOf(lowest.v))}% + 5px))`, left: `${pct(labelX(lowest))}%` }}>{withUnit(lowest.v)}</span>
        </>
      ) : null}
      {value !== null && !touchedPoint && chart.shape !== 'points' ? <span className={ink ? 'dv-chart-dot is-ink' : 'dv-chart-dot'} style={{ top: `${pct(yOf(value))}%` }} /> : null}
    </div>
  );
}

type RoseProps = {
  degrees: number[];
  value: number | null;
  /** The 16 directions, from north going east. */
  compass: string[];
  title: string;
};

/** Where the wind blew from in the period, with the arrow of now pointing where it goes. */
export function SensorWindRose({ degrees, value, compass, title }: RoseProps) {
  const counts = windRose(degrees);
  const most = Math.max(...counts) || 1;
  const radius = 78;
  const at = (angle: number, reach: number) => [100 + Math.sin(angle) * reach, 100 - Math.cos(angle) * reach];
  return (
    <div className="dv-chart-rose" role="img" aria-label={title} data-testid="sensor-panel-rose">
      <svg viewBox="0 0 200 200" aria-hidden="true">
        {[0.34, 0.67, 1].map((ring) => <circle key={ring} cx="100" cy="100" r={radius * ring} className="dv-chart-rose-ring" />)}
        {counts.map((count, index) => {
          if (count === 0) return null;
          const reach = (radius * count) / most;
          const [x0, y0] = at(((index * 22.5 - 9) * Math.PI) / 180, reach);
          const [x1, y1] = at(((index * 22.5 + 9) * Math.PI) / 180, reach);
          return <path key={index} d={`M100,100L${x0.toFixed(1)},${y0.toFixed(1)}A${reach.toFixed(1)},${reach.toFixed(1)} 0 0 1 ${x1.toFixed(1)},${y1.toFixed(1)}Z`} className="dv-chart-rose-petal" style={{ opacity: 0.35 + (0.6 * count) / most }} />;
        })}
        {[0, 4, 8, 12].map((sector) => {
          const [x, y] = at((sector * 22.5 * Math.PI) / 180, radius + 12);
          return <text key={sector} x={x.toFixed(1)} y={(y + 4).toFixed(1)} textAnchor="middle" className="dv-chart-rose-name">{compass[sector]}</text>;
        })}
        {value !== null ? (
          <g transform={`translate(100 100) rotate(${(value + 180) % 360})`} className="dv-chart-rose-now">
            <line x1="0" y1="0" x2="0" y2={-radius * 0.78} />
            <path d={`M0,${-radius * 0.78 - 9} L6,${-radius * 0.78 + 2} L-6,${-radius * 0.78 + 2} Z`} />
          </g>
        ) : null}
        <circle cx="100" cy="100" r="4" className="dv-chart-rose-hub" />
      </svg>
    </div>
  );
}

/** The direction most often seen, and the direction of now, as words of the compass. */
export function windWords(degrees: number[], value: number | null, compass: string[]) {
  const counts = windRose(degrees);
  const most = counts.some((count) => count > 0) ? compass[counts.indexOf(Math.max(...counts))] : null;
  return { most, now: value !== null ? compass[windSector(value)] : null };
}

type BarsProps = {
  values: number[];
  /** A colour for each bar: the hours of a price. */
  colors?: string[];
  title: string;
  /** The bar of now: the ones before it are past and paler (the hours of a price). */
  current?: number;
  /** The hour or the day of a bar, and its value, under the finger. */
  touchLabel: (index: number) => string;
};

export function SensorBars({ values, colors, current, title, touchLabel }: BarsProps) {
  const [touched, setTouched] = useState<number | null>(null);
  const top = Math.max(0, ...values) || 1;
  return (
    <div
      className="dv-pn-bars"
      role="img"
      aria-label={title}
      data-testid="sensor-panel-bars"
      onPointerMove={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        setTouched(Math.min(values.length - 1, Math.max(0, Math.floor(((event.clientX - box.left) / (box.width || 1)) * values.length))));
      }}
      onPointerLeave={() => setTouched(null)}
      onPointerUp={(event) => { if (event.pointerType !== 'mouse') setTouched(null); }}
      onPointerCancel={() => setTouched(null)}
    >
      {values.map((value, index) => (
        <i
          key={index}
          className={[touched === index ? 'is-touched' : '', current !== undefined && index < current ? 'is-past' : '', index === current ? 'is-now' : ''].filter(Boolean).join(' ') || undefined}
          style={{ height: `${(value / top) * 100}%`, ...(colors?.[index] ? { background: colors[index] } : null) }}
        />
      ))}
      {touched !== null ? (
        <span className="dv-chart-tip" style={{ left: `clamp(48px, ${pct(((touched + 0.5) / values.length) * 100)}%, calc(100% - 48px))` }}>{touchLabel(touched)}</span>
      ) : null}
    </div>
  );
}

export type ChartLegendItem = { key: string; label: string; color: string };

/** The words of the colours: the bands of the air, the hours of a price, the words of a state. */
export function SensorChartLegend({ items }: { items: ChartLegendItem[] }) {
  if (items.length === 0) return null;
  return (
    <div className="dv-pn-legend" aria-hidden="true">
      {items.map((item) => (
        <span key={item.key}><i style={{ background: item.color }} />{item.label}</span>
      ))}
    </div>
  );
}

export default SensorLineChart;

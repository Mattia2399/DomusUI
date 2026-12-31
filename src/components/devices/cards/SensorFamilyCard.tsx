import React from 'react';
import { clsx } from 'clsx';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BatteryLow,
  BatteryMedium,
  CircleCheck,
  Clock,
  CloudRain,
  DoorClosed,
  DoorOpen,
  Fence,
  Droplet,
  Droplets,
  Euro,
  Flame,
  Footprints,
  Gauge,
  Grid2x2,
  Leaf,
  ListOrdered,
  Moon,
  Navigation2,
  Plug,
  Router,
  ShieldCheck,
  Siren,
  Sun,
  Thermometer,
  Volume2,
  Warehouse,
  Wifi,
  WifiOff,
  Wind,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useSensorFamilyTranslations, type SensorFamilyTranslator as DevicesTranslator, type SensorFamilyWordKey as DevicesTranslationKey } from '../../../i18n/sensorFamilyTranslations';
import { useI18n } from '../../../i18n/I18nProvider';
import type { MockEntityState } from '../../../types/ha';
import { entityChangedAt, seriesStats, sparkline, type SeriesPoint } from '../model/sensor';
import { classOfKind, humidityBand, isQuietBattery, resolveSensorKind, sensorKindsOf, type SensorKind } from '../model/sensorKind';
import { kindLimitsOf, TEMPERATURE_KIND_SPECS, type TemperatureKind } from '../model/temperatureKind';
import { useChosenSensorKind } from './sensorKindStore';
import type { StateChange } from '../model/security';
import {
  airBand,
  batteryBand,
  isMeteredPower,
  lightSteps,
  resolveSensorAlert,
  resolveSensorFamily,
  signalBars,
  SENSOR_ALERT_THRESHOLDS as T,
  toCelsius,
  toKmh,
  toKw,
  type SensorAlert,
  type SensorFamily,
} from '../model/sensorFamily';
import {
  changeOver,
  cheapestRun,
  compassPoint,
  dayPrices,
  energySince,
  HOUR,
  hourlyIncrease,
  hourlyMeans,
  hourlyYes,
  increaseSince,
  startOfDay,
  valueAt,
  yesSpans,
} from '../model/sensorFigures';
import { CardFrame, CardHead } from './CardFrame';
import { TailStatus } from './TailStatus';
import { deviceCardRows, deviceCardSize, type DeviceCardFormat } from './DeviceCardShell';
import {
  houseBatteries,
  houseConnections,
  houseDetectors,
  housePowers,
  sensorPeers,
  useSensorHouse,
  type SensorHouse,
  type SensorHouseRow,
} from './sensorHouse';
import '../theme/sensorFamilies.css';

/*
 * The sensor card of the Home in the 17 families of the board
 * (docs/design-reference/sensori/SensorCards.dc.html): Mini U×2, Standard
 * U×4 and Expanded W×4, each in its normal state and in the one of
 * resolveSensorAlert. The family comes from resolveSensorFamily; what a card
 * cannot know (the history of a yes/no, the other sensors of the house)
 * leaves its place to what it does know.
 *
 * U×3 and W×3, the 128 px a sensor gets in the Home, follow
 * docs/design/sensori/card-sensori-misure.html (08/12/2026): the name with its
 * sign, the value, the drawing as one line and the word; the wide one keeps the
 * value on the left and the day or the list on the right. In an alarm the whole
 * card takes the colour, as the Mini.
 */

export type FamilySensorModel = {
  entityId: string;
  name: string;
  family: SensorFamily;
  deviceClass: string;
  unit: string;
  value: number | null;
  /** The state as Home Assistant gives it (on/off, the word of an enum, a date). */
  state: string;
  available: boolean;
  changedAt: number | null;
  attributes: Record<string, unknown>;
  battery: number | null;
};

export function toFamilySensorModel(
  entityId: string,
  entity: MockEntityState | undefined,
  options: { name?: string; battery?: number | null; fallbackFamily?: SensorFamily } = {},
): FamilySensorModel | null {
  const attributes = (entity?.rawAttributes ?? {}) as Record<string, unknown>;
  const deviceClass = `${attributes.device_class ?? ''}`.trim().toLowerCase();
  const unit = `${attributes.unit_of_measurement ?? ''}`.trim();
  const state = `${entity?.state ?? ''}`.trim();
  const family = resolveSensorFamily({ entityId, deviceClass, unit, state }) ?? options.fallbackFamily;
  if (!family) return null;
  const lower = state.toLowerCase();
  const number = Number(state.replace(',', '.'));
  const friendly = attributes.friendly_name;
  return {
    entityId,
    name: options.name ?? (typeof friendly === 'string' && friendly.trim() ? friendly.trim() : entityId.split('.')[1] ?? entityId),
    family,
    deviceClass,
    unit,
    value: state !== '' && Number.isFinite(number) ? number : null,
    state,
    available: Boolean(entity) && lower !== '' && lower !== 'unavailable' && lower !== 'unknown',
    changedAt: entityChangedAt(entity),
    attributes,
    battery: options.battery ?? null,
  };
}

export type SensorFamilyCardProps = {
  model: FamilySensorModel;
  /** The last 24 hours, oldest first. */
  history?: SeriesPoint[];
  /** The changes of a yes/no since yesterday, oldest first. */
  changes?: StateChange[];
  format: DeviceCardFormat;
  editing?: boolean;
  selected?: boolean;
  hiddenItem?: boolean;
  /** The meter of the house in kW, for a power sensor; without it the default. */
  meterKw?: number;
  now?: number;
  onOpen: () => void;
  onSelect?: () => void;
};

type Tint = 'green' | 'amber' | 'blue' | 'cyan' | 'yellow' | 'purple' | 'sky' | null;
type Fill = { background: string; ink?: string; ink2?: string; loud?: boolean; all?: boolean };
type Face = {
  icon: LucideIcon;
  tint: Tint;
  fill?: Fill | null;
  mini: string;
  /** Bold capitals in the Mini, for an alarm. */
  miniShout?: boolean;
  status: string;
  /** The status may take two lines in the U×4. */
  statusWraps?: boolean;
  body: React.ReactNode;
  title: string;
  expandedStatus: string;
  aside?: React.ReactNode;
  expandedBody: React.ReactNode;
  /** The card at 128 px (U×3 and W×3). */
  short: Short;
};

type Short = {
  /** The value, as a Big. */
  value: React.ReactNode;
  /** The drawing of the family as one line, 10 px high. */
  line?: React.ReactNode;
  /** The two or three marks under the line, where the card is wide. */
  ends?: string[];
  /** The right of the W×3: the day or the list. Without it the Expanded body; null for none. */
  right?: React.ReactNode | null;
  /** The word; without it the status of the Standard. */
  label?: string;
};

const GREEN = '#30D158';
const YELLOW = '#FFD60A';
const ORANGE = '#FF9F0A';
const RED = '#FF453A';
const BLUE = '#0A84FF';
const GREY = '#8E8E93';
const CYAN = '#32ADE6';
const PURPLE = '#BF5AF2';
const SKY = '#4DA3FF';

/*
 * The colour of each family, as on the sensor cards of Stanze (dv-sn-* of devices.css): the icon and the
 * line of a measure take it instead of grey. Openings, motion, safety, states and devices keep their own.
 */
const FAMILY_LOOK: Partial<Record<SensorFamily, { color: string; tint: Exclude<Tint, null> }>> = {
  temperature: { color: ORANGE, tint: 'amber' },
  humidity: { color: CYAN, tint: 'cyan' },
  air: { color: GREEN, tint: 'green' },
  energy: { color: YELLOW, tint: 'yellow' },
  water: { color: CYAN, tint: 'cyan' },
  battery: { color: GREEN, tint: 'green' },
  light: { color: YELLOW, tint: 'yellow' },
  weather: { color: CYAN, tint: 'cyan' },
  signal: { color: SKY, tint: 'sky' },
  time: { color: SKY, tint: 'sky' },
  price: { color: GREEN, tint: 'green' },
  measure: { color: SKY, tint: 'sky' },
};
const SOUND_LOOK = { color: PURPLE, tint: 'purple' } as const;
const lookOf = (model: { family: SensorFamily; deviceClass: string }) =>
  model.deviceClass === 'sound_pressure' ? SOUND_LOOK : FAMILY_LOOK[model.family];
const BAND = [GREEN, YELLOW, ORANGE, RED];
const BATTERY_BAND = [RED, ORANGE, YELLOW, GREEN];

const FILLS = {
  hot: { background: 'linear-gradient(150deg, #E2582A, #B3370F)' },
  blue: { background: 'linear-gradient(150deg, #1E7FD1, #135A99)' },
  red: { background: 'linear-gradient(150deg, #E5342B, #A11A14)' },
  amber: { background: 'linear-gradient(150deg, #C77700, #8A5200)' },
  open: { background: 'linear-gradient(150deg, #FF9F0A, #D97A00)', ink: '#2B1A00', ink2: 'rgba(43, 26, 0, 0.75)' },
} satisfies Record<string, Fill>;

const POLLUTANT: Record<string, string> = {
  carbon_dioxide: 'CO₂',
  carbon_monoxide: 'CO',
  pm1: 'PM1',
  pm25: 'PM2.5',
  pm4: 'PM4',
  pm10: 'PM10',
  volatile_organic_compounds: 'VOC',
  volatile_organic_compounds_parts: 'VOC',
  aqi: 'AQI',
  nitrogen_dioxide: 'NO₂',
  nitrogen_monoxide: 'NO',
  nitrous_oxide: 'N₂O',
  ozone: 'O₃',
  sulphur_dioxide: 'SO₂',
  radon: 'Radon',
};

const SAFETY_WORDS: Record<string, [DevicesTranslationKey, DevicesTranslationKey]> = {
  smoke: ['ssSmokeOn', 'ssSmokeOff'],
  gas: ['ssGasOn', 'ssGasOff'],
  carbon_monoxide: ['ssCoOn', 'ssCalmOff'],
  moisture: ['ssWaterOn', 'ssWaterOff'],
  heat: ['ssHeatOn', 'ssCalmOff'],
  cold: ['ssColdOn', 'ssCalmOff'],
  safety: ['ssSafetyOn', 'ssSafetyOff'],
  tamper: ['ssTamperOn', 'ssTamperOff'],
  problem: ['ssProblemOn', 'ssProblemOff'],
  sound: ['ssSoundOn', 'ssQuiet'],
};

/** On word, off word, and whether on is the good state. */
const DEVICE_WORDS: Record<string, [DevicesTranslationKey, DevicesTranslationKey, boolean]> = {
  connectivity: ['ssOnline', 'ssOffline', true],
  plug: ['ssPlugOn', 'ssPlugOff', true],
  power: ['ssPowerOn', 'ssPowerOff', true],
  running: ['ssRunningOn', 'ssRunningOff', true],
  battery: ['ssBatteryLowOn', 'ssBatteryLowOff', false],
  battery_charging: ['ssChargingOn', 'ssChargingOff', true],
  light: ['ssLightOn', 'ssLightOff', true],
  lock: ['ssLockOn', 'ssLockOff', false],
  update: ['ssUpdateOn', 'ssUpdateOff', false],
};

const MOTION_WORDS: Record<string, [DevicesTranslationKey, DevicesTranslationKey]> = {
  motion: ['ssMotionOn', 'ssMotionOff'],
  occupancy: ['ssOccupied', 'ssMotionOff'],
  presence: ['ssPresent', 'ssAbsent'],
  moving: ['ssMoving', 'ssStill'],
  vibration: ['ssVibration', 'ssStill'],
};

const lower = (text: string, locale: string) => (text ? text.charAt(0).toLocaleLowerCase(locale) + text.slice(1) : text);
const upper = (text: string, locale: string) => (text ? text.charAt(0).toLocaleUpperCase(locale) + text.slice(1) : text);

/** A word of Home Assistant ("spin_cycle") as a word to read ("Spin cycle"). */
function prettify(state: string, locale: string) {
  return upper(state.replace(/_/g, ' ').trim(), locale);
}

function number(value: number, locale: string, decimals?: number) {
  const digits = decimals ?? (Math.abs(value) < 10 && !Number.isInteger(value) ? 1 : 0);
  const text = new Intl.NumberFormat(locale, { minimumFractionDigits: decimals ?? 0, maximumFractionDigits: digits }).format(value);
  return text.replace(/^-/, '−');
}

function clock(time: number, locale: string) {
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(time);
}

function duration(ms: number, dt: DevicesTranslator) {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  if (minutes < 60) return dt('durationMinutes', { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) return dt('durationDays', { n: Math.floor(hours / 24) });
  const rest = minutes % 60;
  return rest === 0 || hours >= 3 ? dt('durationHours', { n: hours }) : dt('durationHoursMinutes', { h: hours, m: rest });
}

function Icon({ icon: Glyph, tint }: { icon: LucideIcon; tint: Tint }) {
  return (
    <span className="dv-icon-button dv-ss-ic pointer-events-none" data-tint={tint ?? undefined} aria-hidden="true">
      <Glyph size={20} strokeWidth={2.2} />
    </span>
  );
}

/** The status of a Mini: the value first; the word after it only where it fits. */
function MiniStatus({ text }: { text: string }) {
  const cut = text.indexOf(' · ');
  if (cut < 0) return <b>{text}</b>;
  return (
    <>
      <b>{text.slice(0, cut)}</b>
      <span className="dv-ss-w">{text.slice(cut)}</span>
    </>
  );
}

/**
 * The status of a U×4 or W×4: its last part, after " · " (the advice, the kind of
 * battery), steps aside when the line would be cut, so the words before it are read whole.
 */
function Big({ value, unit, color, aside, word = false }: { value: string; unit?: string; color?: string; aside?: React.ReactNode; word?: boolean }) {
  return (
    <span className={clsx('dv-ss-big', word && 'is-word')}>
      <b style={color ? { color } : undefined}>{value}</b>
      {unit ? <span>{unit}</span> : null}
      {aside ? <em>{aside}</em> : null}
    </span>
  );
}

function Rows({ rows }: { rows: Array<{ key: string; color: string; label: string; value: string }> }) {
  return (
    <span className="dv-ss-rows">
      {rows.map((row) => (
        <span key={row.key}>
          <i style={{ background: row.color }} />
          <b>{row.label}</b>
          <em>{row.value}</em>
        </span>
      ))}
    </span>
  );
}

function Bars({ values, height, color, colors }: { values: number[]; height: number; color: string; colors?: Array<string | null> }) {
  const max = Math.max(...values, 0) || 1;
  return (
    <span className="dv-ss-bars" style={{ height }} aria-hidden="true">
      {values.map((value, index) => (
        <i key={index} style={{ height: `${Math.max(6, Math.round((value / max) * 100))}%`, background: colors?.[index] ?? color }} />
      ))}
    </span>
  );
}

function Axis({ labels }: { labels: string[] }) {
  return (
    <span className="dv-axis">
      {labels.map((label, index) => (
        <span key={index}>{label}</span>
      ))}
    </span>
  );
}

/** The line of the day, with the ideal band behind it when there is one. */
function Chart({ points, color, band, axis }: { points: SeriesPoint[]; color: string; band?: [number, number] | null; axis: string[] }) {
  const line = sparkline(points, 64, 4, 4);
  const values = points.map((point) => point.v);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const y = (value: number) => 60 - ((value - min) / (max - min || 1)) * 56;
  const top = band ? Math.max(0, Math.min(64, y(band[1]))) : 0;
  const bottom = band ? Math.max(0, Math.min(64, y(band[0]))) : 0;
  return (
    <span className="dv-ss-chart">
      <svg viewBox="0 0 100 64" preserveAspectRatio="none" aria-hidden="true">
        {band && bottom > top ? <rect x="0" y={top} width="100" height={bottom - top} fill="rgba(48, 209, 88, 0.12)" /> : null}
        {line ? (
          <>
            <polygon points={line.area} fill={color} opacity={0.16} />
            <polyline points={line.line} fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </>
        ) : null}
      </svg>
      <Axis labels={axis} />
    </span>
  );
}

function Spark({ points, color }: { points: SeriesPoint[]; color: string }) {
  const line = sparkline(points, 34, 3, 3);
  if (!line) return <span className="dv-ss-spark" />;
  return (
    <svg className="dv-ss-spark" viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true">
      <polygon points={line.area} fill={color} opacity={0.16} />
      <polyline points={line.line} fill="none" stroke={color} strokeWidth={2.4} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** The gauge of the air: four bands and a needle. */
function AirGauge({ fraction, width }: { fraction: number; width: number }) {
  const angle = Math.PI * (1 - Math.max(0, Math.min(1, fraction)));
  const x = 60 + 32 * Math.cos(angle);
  const y = 58 - 32 * Math.sin(angle);
  const arcs = [
    ['M14 58 A46 46 0 0 1 36.6 18.4', GREEN],
    ['M36.6 18.4 A46 46 0 0 1 67.2 12.6', YELLOW],
    ['M67.2 12.6 A46 46 0 0 1 92.5 25.5', ORANGE],
    ['M92.5 25.5 A46 46 0 0 1 106 58', RED],
  ];
  return (
    <svg className="dv-ss-gauge" viewBox="0 0 120 66" style={{ width }} aria-hidden="true">
      {arcs.map(([d, stroke]) => (
        <path key={d} d={d} fill="none" stroke={stroke} strokeWidth={9} />
      ))}
      <line x1="60" y1="58" x2={x.toFixed(1)} y2={y.toFixed(1)} stroke="currentColor" strokeWidth={3.5} strokeLinecap="round" />
      <circle cx="60" cy="58" r="5" fill="currentColor" />
    </svg>
  );
}

function Compass({ size, bearing, value, unit, north }: { size: number; bearing: number | null; value: string; unit: string; north: string }) {
  return (
    <span className="dv-ss-compass" style={{ width: size, height: size }} aria-hidden="true">
      <span>{north}</span>
      {bearing !== null ? <i style={{ transform: `rotate(${bearing}deg)` }} /> : null}
      <b>
        {value}
        <em>{unit}</em>
      </b>
    </span>
  );
}

function Ring({ fraction, color, value, caption }: { fraction: number; color: string; value: string; caption: string }) {
  const length = 2 * Math.PI * 30;
  return (
    <span className="dv-ss-center">
      <span className="dv-ss-ring" aria-hidden="true">
        <svg viewBox="0 0 72 72">
          <circle cx="36" cy="36" r="30" style={{ stroke: 'var(--dv-icon-off)' }} />
          <circle cx="36" cy="36" r="30" style={{ stroke: color, strokeDasharray: length.toFixed(1), strokeDashoffset: (length * (1 - Math.max(0, Math.min(1, fraction)))).toFixed(1) }} />
        </svg>
        <span>
          <b>{value}</b>
          <em>{caption}</em>
        </span>
      </span>
    </span>
  );
}

function Timeline({ spans, color = ORANGE }: { spans: Array<{ left: number; width: number }>; color?: string }) {
  return (
    <span className="dv-timeline" aria-hidden="true">
      {spans.map((span, index) => (
        <i key={index} style={{ left: `${(span.left * 100).toFixed(2)}%`, width: `${(span.width * 100).toFixed(2)}%`, background: color }} />
      ))}
    </span>
  );
}

/** A scale with its knob: the comfort, the ideal band, the four bands of the air. */
function Track({ at, kind, zone, color }: { at: number; kind?: 'comfort' | 'air'; zone?: [number, number]; color?: string }) {
  return (
    <span className={clsx('dv-ss-track', kind && `is-${kind}`)} aria-hidden="true">
      {zone ? <span className="dv-ss-zone" style={{ left: `${zone[0]}%`, width: `${zone[1] - zone[0]}%` }} /> : null}
      <i style={{ left: `${(Math.max(0, Math.min(1, at)) * 100).toFixed(0)}%`, background: color }} />
    </span>
  );
}

/** Bars of the hours with their axis. */
function DayBars({ values, color, colors, axis }: { values: number[]; color: string; colors?: Array<string | null>; axis: string[] }) {
  return (
    <span className="dv-ss-day">
      <Bars values={values} height={56} color={color} colors={colors} />
      <Axis labels={axis} />
    </span>
  );
}

type Context = {
  model: FamilySensorModel;
  alert: SensorAlert | null;
  history: SeriesPoint[];
  changes: StateChange[];
  house: SensorHouse | null;
  /** The meter of the house, in kW. */
  meterKw: number;
  now: number;
  dt: DevicesTranslator;
  locale: string;
  /** What the sensor measures (sensorKind.ts); null for a family without types. */
  kind: SensorKind | null;
};

const DAY_AXIS = (dt: DevicesTranslator) => ['0:00', '6:00', '12:00', '18:00', dt('ssNow')];
const HOURS_AXIS = ['0:00', '6:00', '12:00', '18:00', '24:00'];

/** Value and unit as the board writes them; °C and °F become a degree sign. */
function reading(model: FamilySensorModel, locale: string, decimals?: number) {
  const value = model.value === null ? '—' : number(model.value, locale, decimals);
  const unit = model.unit === '°C' || model.unit === '°F' ? '°' : model.unit;
  return { value, unit, text: unit === '°' || unit === '%' ? `${value}${unit}` : unit ? `${value} ${unit}` : value };
}

function statsLine(c: Context, decimals?: number) {
  const stats = seriesStats(c.history);
  if (!stats) return '';
  const unit = c.model.unit === '°C' || c.model.unit === '°F' ? '°' : c.model.unit ? ` ${c.model.unit}` : '';
  const f = (value: number) => `${number(value, c.locale, decimals)}${unit}`;
  return c.dt('sensorStats', { min: f(stats.min), max: f(stats.max), avg: f(stats.avg) });
}

function trendWord(c: Context) {
  const change = changeOver(c.history, 1, c.now);
  const min = Math.max(0.2, Math.abs(c.model.value ?? 0) * 0.02);
  if (Math.abs(change) < min) return '';
  return change > 0 ? c.dt('trendRising') : c.dt('trendFalling');
}

/** A plain number with its line of the day; `tinted` keeps the colour of its family (a boiler stays orange). */
function measureFace(c: Context, icon: LucideIcon, tinted = false): Face {
  const { model, dt, locale, alert } = c;
  const r = reading(model, locale);
  const sound = model.deviceClass === 'sound_pressure' && model.value !== null;
  const word = sound ? dt(model.value! < 40 ? 'ssQuiet' : model.value! < T.measure.loud ? 'ssNormal' : 'ssNoisy') : '';
  const trend = trendWord(c);
  const look = lookOf(model);
  const color = alert || tinted ? ORANGE : look?.color ?? GREY;
  const stats = statsLine(c);
  return {
    icon,
    tint: alert || tinted ? 'amber' : look?.tint ?? null,

    mini: word ? `${r.text} · ${lower(word, locale)}` : trend ? `${r.text} · ${trend}` : r.text,
    status: word || upper(trend, locale) || dt('ssStable'),
    body: (
      <>
        <Big value={r.value} unit={r.unit} color={alert ? ORANGE : undefined} />
        <Spark points={c.history} color={color} />
      </>
    ),
    title: `${model.name} · ${r.text}`,
    expandedStatus:
      alert?.reason === 'loud'
        ? dt('ssAboveFor', { value: `${T.measure.loud} dB`, time: duration(c.now - (alert.since ?? c.now), dt) })
        : stats.replace(/ · [^·]+$/, ''),
    expandedBody: <Chart points={c.history} color={color} axis={DAY_AXIS(dt)} />,
    short: { value: <Big value={r.value} unit={r.unit} color={alert ? ORANGE : undefined} />, line: <Spark points={c.history} color={color} /> },
  };
}

function temperatureFace(c: Context): Face {
  const { model, dt, locale, alert } = c;
  if (model.value === null || model.deviceClass === 'temperature_delta') return measureFace(c, Thermometer);
  // A freezer, a boiler or the outside: its own normal and its own advice, not the comfort of a room.
  if (c.kind !== 'room' && c.kind !== null) return kindTemperatureFace(c, c.kind as Exclude<TemperatureKind, 'room'>);

  const r = reading(model, locale, 1);
  const celsius = toCelsius(model.value, model.unit);
  const word = dt(
    celsius <= T.temperature.cold ? 'ssTempCold'
      : celsius < 18 ? 'ssTempCool'
        : celsius <= 24 ? 'ssTempComfort'
          : celsius < T.temperature.hot ? 'ssTempWarm' : 'ssTempHot',
  );
  const change = changeOver(c.history, 3, c.now);
  const Arrow = change > 0 ? ArrowUpRight : ArrowDownRight;
  const arrow = Math.abs(change) >= 0.2 ? (
    <span className="inline-flex items-center gap-0.5">
      <Arrow size={13} strokeWidth={2.6} aria-hidden="true" />
      {`${change > 0 ? '+' : '−'}${number(Math.abs(change), locale, 1)}°`}
    </span>
  ) : undefined;
  const [lo, hi] = T.temperature.scale;
  const knob = Math.max(0, Math.min(1, (celsius - lo) / (hi - lo)));
  const hot = alert?.reason === 'hot';
  const cold = alert?.reason === 'cold';
  const color = hot ? RED : cold ? BLUE : ORANGE;
  const since = alert?.since ? duration(c.now - alert.since, dt) : null;
  const toUnit = (value: number) => (model.unit.includes('F') ? (value * 9) / 5 + 32 : value);
  const trend = trendWord(c);
  return {
    icon: Thermometer,
    tint: alert ? null : 'amber',
    fill: hot ? FILLS.hot : cold ? FILLS.blue : null,
    mini: `${r.text} · ${alert ? lower(word, locale) : trend || lower(word, locale)}`,
    status: word,
    body: (
      <>
        <Big value={r.value} unit={r.unit} aside={arrow} />
        <span className="dv-ss-scale">
          <span className="dv-ss-track is-comfort">
            <i style={{ left: `${(knob * 100).toFixed(0)}%` }} />
          </span>
          <span className="dv-ss-lab">
            <span>{`${number(toUnit(lo), locale)}°`}</span>
            <span>{dt('ssIdeal')}</span>
            <span>{`${number(toUnit(hi), locale)}°`}</span>
          </span>
        </span>
      </>
    ),
    title: `${model.name} · ${r.text}`,
    expandedStatus: hot
      ? since ? dt('ssHotTipSince', { time: since }) : dt('ssHotTip')
      : cold ? since ? dt('ssColdTipSince', { time: since }) : dt('ssColdTip') : statsLine(c, 1),
    aside: hot || cold || (celsius >= 18 && celsius <= 24) ? (
      <span
        className="dv-ss-tag"
        style={hot ? { background: 'rgba(255, 69, 58, 0.18)', color: RED } : cold ? { background: 'rgba(10, 132, 255, 0.18)', color: BLUE } : { background: 'rgba(48, 209, 88, 0.18)', color: GREEN }}
      >
        {dt(hot ? 'ssTagHot' : cold ? 'ssTagCold' : 'ssTagIdeal')}
      </span>
    ) : undefined,
    expandedBody: <Chart points={c.history} color={color} band={[toUnit(18), toUnit(24)]} axis={DAY_AXIS(dt)} />,
    short: {
      value: <Big value={r.value} unit={r.unit} aside={arrow} />,
      line: <Track at={knob} kind="comfort" />,
      ends: [`${number(toUnit(lo), locale)}°`, dt('ssIdeal'), `${number(toUnit(hi), locale)}°`],
    },
  };
}

type KindWords = Partial<Record<'hot' | 'cold', [DevicesTranslationKey, DevicesTranslationKey]>>;
const KIND_WORDS: Record<Exclude<TemperatureKind, 'room'>, KindWords> = {
  freezer: { hot: ['ssFreezerWarm', 'ssFreezerWarmTip'] },
  fridge: { hot: ['ssFridgeWarm', 'ssFridgeWarmTip'], cold: ['ssFridgeIce', 'ssFridgeIceTip'] },
  hotWater: { hot: ['ssWaterTooHot', 'ssWaterTooHotTip'], cold: ['ssWaterLukewarm', 'ssWaterLukewarmTip'] },
  outdoor: { hot: ['ssHeatStrong', 'ssHeatStrongTip'], cold: ['ssFrost', 'ssFrostTip'] },
  pool: { hot: ['ssPoolWarm', 'ssPoolWarmTip'], cold: ['ssPoolCold', 'ssPoolColdTip'] },
  other: {},
};

/** The word and the advice of a temperature that is too warm or too cold for its kind. */
export function temperatureKindWords(kind: Exclude<TemperatureKind, 'room'>, reason: string) {
  const words = reason === 'hot' || reason === 'cold' ? KIND_WORDS[kind][reason] : undefined;
  return words ? { title: words[0], tip: words[1] } : null;
}

/** A temperature that is not a room: the bar of its kind with its normal band, its words, no comfort. */
function kindTemperatureFace(c: Context, kind: Exclude<TemperatureKind, 'room'>): Face {
  const { model, dt, locale, alert } = c;
  const spec = TEMPERATURE_KIND_SPECS[kind];
  const value = model.value!;
  const r = reading(model, locale, 1);
  const fahrenheit = model.unit.includes('F');
  const toUnit = (celsius: number) => (fahrenheit ? (celsius * 9) / 5 + 32 : celsius);
  const stats = seriesStats(c.history);
  const [lo, hi] = spec.scale
    ? [toUnit(spec.scale[0]), toUnit(spec.scale[1])]
    : [Math.min(stats?.min ?? value, value), Math.max(stats?.max ?? value, value)];
  const span = hi - lo;
  const at = span < 0.1 ? 0.5 : (value - lo) / span;
  const zone: [number, number] | undefined = spec.normal && span >= 0.1
    ? [
      Math.max(0, Math.min(100, ((toUnit(spec.normal[0]) - lo) / span) * 100)),
      Math.max(0, Math.min(100, ((toUnit(spec.normal[1]) - lo) / span) * 100)),
    ]
    : undefined;
  const change = changeOver(c.history, 3, c.now);
  const Arrow = change > 0 ? ArrowUpRight : ArrowDownRight;
  const arrow = Math.abs(change) >= 0.2 ? (
    <span className="inline-flex items-center gap-0.5">
      <Arrow size={13} strokeWidth={2.6} aria-hidden="true" />
      {`${change > 0 ? '+' : '−'}${number(Math.abs(change), locale, 1)}°`}
    </span>
  ) : undefined;
  const words = alert ? temperatureKindWords(kind, alert.reason) : null;
  const cool = kind === 'freezer' || kind === 'fridge';
  const color = alert?.reason === 'cold' ? BLUE : alert ? ORANGE : cool ? BLUE : kind === 'pool' ? '#5AC8FA' : ORANGE;
  const trend = trendWord(c);
  const word = words ? dt(words.title) : spec.normal ? dt('ssKindNormal') : upper(trend, locale) || dt('ssStable');
  const degrees = (v: number) => `${number(v, locale, Math.abs(v) >= 10 || Number.isInteger(v) ? 0 : 1)}°`;
  const middle = dt(spec.normal ? 'ssKindBand' : 'ssKindToday');
  const ends = [degrees(lo), middle, degrees(hi)];
  const scale = (
    <span className="dv-ss-scale">
      <Track at={at} zone={zone} color={color} />
      <span className="dv-ss-lab">
        {ends.map((end, index) => <span key={index}>{end}</span>)}
      </span>
    </span>
  );
  return {
    icon: Thermometer,
    tint: alert ? null : cool ? 'blue' : kind === 'pool' ? 'cyan' : 'amber',
    fill: alert?.reason === 'hot' ? FILLS.hot : alert?.reason === 'cold' ? FILLS.blue : null,
    mini: `${r.text} · ${lower(word, locale)}`,
    status: word,
    statusWraps: Boolean(words),
    body: (
      <>
        <Big value={r.value} unit={r.unit} aside={arrow} />
        {scale}
      </>
    ),
    title: `${model.name} · ${r.text}`,
    expandedStatus: words ? dt(words.tip) : statsLine(c, 1),
    expandedBody: <Chart points={c.history} color={color} band={spec.normal ? [toUnit(spec.normal[0]), toUnit(spec.normal[1])] : undefined} axis={DAY_AXIS(dt)} />,
    short: {
      value: <Big value={r.value} unit={r.unit} aside={arrow} />,
      line: <Track at={at} zone={zone} color={color} />,
      ends,
    },
  };
}

function humidityFace(c: Context): Face {
  const { model, dt, locale, alert } = c;
  if (model.value === null || model.unit !== '%' || c.kind === 'outdoor' || c.kind === 'other') return measureFace(c, Droplet);
  const r = reading(model, locale, 0);
  const soil = c.kind === 'soil';
  const room = !soil && c.kind !== 'bath';
  const [a, b] = humidityBand(c.kind);
  const v = model.value;
  const word = dt(
    soil ? (v < a ? 'ssSoilDry' : v > b ? 'ssSoilWet' : 'ssKindNormal')
      : !room ? (v <= a ? 'ssHumDry' : v >= b ? 'ssHumHumid' : 'ssKindNormal')
        : v <= T.humidity.dry ? 'ssHumDry' : v < a ? 'ssHumLow' : v <= b ? 'ssHumIdeal' : v < T.humidity.humid ? 'ssHumHigh' : 'ssHumHumid',
  );
  const bandWord = room ? dt('ssIdealBand', { band: `${a}–${b}%` }) : `${dt('ssKindBand')} ${a}–${b}%`;
  const humid = alert?.reason === 'humid';
  const change = changeOver(c.history, 6, c.now);
  const sixHours = Math.abs(change) < 3 ? 'ssStable6h' : change > 0 ? 'ssRising6h' : 'ssFalling6h';
  return {
    icon: Droplet,
    tint: null,
    fill: humid ? FILLS.blue : null,
    mini: `${r.text} · ${lower(word, locale)}`,
    status: word,
    body: (
      <>
        <Big value={r.value} unit="%" color={humid ? '#64D2FF' : undefined} />
        <span className="dv-ss-scale">
          <span className="dv-ss-track">
            <span className="dv-ss-zone" style={{ left: `${a}%`, width: `${b - a}%` }} />
            <i style={{ left: `${Math.max(0, Math.min(100, v))}%`, background: humid ? BLUE : '#5AC8FA' }} />
          </span>
          <span className="dv-ss-lab">
            <span>0%</span>
            <span>{bandWord}</span>
            <span>100%</span>
          </span>
        </span>
      </>
    ),
    title: `${model.name} · ${r.text}`,
    expandedStatus: humid ? dt('ssHumidTip') : alert?.reason === 'dry' ? dt(soil ? 'ssSoilDryTip' : 'ssDryTip') : dt(sixHours),
    expandedBody: <Chart points={c.history} color={humid ? BLUE : '#5AC8FA'} band={[a, b]} axis={DAY_AXIS(dt)} />,
    short: {
      value: <Big value={r.value} unit="%" color={humid ? '#64D2FF' : undefined} />,
      line: <Track at={v / 100} zone={[a, b]} color={humid ? BLUE : '#5AC8FA'} />,
      ends: ['0%', bandWord, '100%'],
    },
  };
}

function airFace(c: Context): Face {
  const { model, dt, locale, alert } = c;
  const band = model.value === null ? null : airBand(model.deviceClass, model.value);
  if (band === null || model.value === null) return measureFace(c, Leaf);
  const cuts = T.air[model.deviceClass];
  const edges = [0, ...cuts, cuts[2] * 1.4];
  const within = (model.value - edges[band]) / (edges[band + 1] - edges[band] || 1);
  const fraction = (band + Math.max(0, Math.min(1, within))) / 4;
  const label = POLLUTANT[model.deviceClass] ?? model.deviceClass;
  const r = reading(model, locale, 0);
  const title = dt((['ssAirGood', 'ssAirFair', 'ssAirPoor', 'ssAirBad'] as const)[band]);
  const quality = band >= 2 ? dt('ssAirAct') : title;
  const rows = [model, ...sensorPeers(c.house, model.entityId, ['air'])].slice(0, 3).map((row) => {
    const value = (row as { value: number | null }).value;
    const rowBand = value === null ? null : airBand(row.deviceClass, value);
    return {
      key: row.entityId,
      color: rowBand === null ? GREY : BAND[rowBand],
      label: POLLUTANT[row.deviceClass] ?? row.name,
      value: value === null ? '—' : `${number(value, locale, 0)} ${row.unit}`.trim(),
    };
  });
  return {
    icon: Leaf,
    tint: alert ? 'amber' : 'green',
    mini: alert ? `${quality} · ${label} ${r.value}` : `${title} · ${label} ${r.text}`,
    status: label,
    body: (
      <span className="dv-ss-gw">
        <AirGauge fraction={fraction} width={56} />
        <span>
          <Big value={r.value} unit={r.unit} />
          <em className="dv-ss-q" style={{ color: BAND[band] }}>{quality}</em>
        </span>
      </span>
    ),
    title: `${model.name} · ${title}`,
    expandedStatus: alert
      ? dt('ssAirTip')
      : model.changedAt ? dt('ssUpdatedAgo', { time: duration(c.now - model.changedAt, dt) }) : dt('ssUpdatedNow'),
    expandedBody: (
      <span className="dv-ss-airx">
        <AirGauge fraction={fraction} width={128} />
        <Rows rows={rows} />
      </span>
    ),
    short: {
      value: <Big value={r.value} unit={r.unit} />,
      line: <Track at={fraction} kind="air" />,
      label: quality,
      right: rows.length > 1 ? <Rows rows={rows} /> : <Chart points={c.history} color={BAND[band]} axis={DAY_AXIS(dt)} />,
    },
  };
}

/** Below it an appliance is only waiting, and the panels are still. */
const POWER_ON_KW = 0.01;

/** The power of an appliance or of the solar panels: whether it works and how much, with no limit of the meter. */
function ownPowerFace(c: Context): Face {
  const { model, dt, locale } = c;
  const kw = toKw(model.value!, model.unit);
  const on = Math.abs(kw) > POWER_ON_KW;
  const solar = c.kind === 'solar';
  const small = Math.abs(kw) < 1;
  const value = small ? number(kw * 1000, locale, 0) : number(kw, locale, Math.abs(kw) < 10 ? 1 : 0);
  const unit = small ? 'W' : 'kW';
  const word = dt(solar ? (on ? 'ssSunOn' : 'ssSunOff') : on ? 'ssUseOn' : 'ssUseOff');
  const points = c.history.map((point) => ({ t: point.t, v: toKw(point.v, model.unit) }));
  const kwh = energySince(points, startOfDay(c.now), c.now);
  const today = kwh !== null ? dt('ssTodayCap', { value: `${number(kwh, locale, kwh < 10 ? 1 : 0)} kWh` }) : '';
  const big = <Big value={value} unit={unit} />;
  const bars = hourlyMeans(points, c.now);
  return {
    icon: solar ? Sun : Zap,
    tint: null,
    mini: `${value} ${unit} · ${lower(word, locale)}`,
    status: word,
    body: (
      <>
        {big}
        <Spark points={c.history} color={YELLOW} />
      </>
    ),
    title: `${model.name} · ${value} ${unit}`,
    expandedStatus: today || word,
    expandedBody: (
      <span className="flex flex-col gap-1">
        <Bars values={bars} height={56} color="rgba(255, 214, 10, 0.8)" />
        <Axis labels={DAY_AXIS(dt)} />
      </span>
    ),
    short: { value: big, line: <Spark points={c.history} color={YELLOW} />, right: <DayBars values={bars} color="rgba(255, 214, 10, 0.8)" axis={DAY_AXIS(dt)} /> },
  };
}

function energyFace(c: Context): Face {
  const { model, dt, locale, alert } = c;
  if (model.value === null || !isMeteredPower(model.deviceClass, model.unit) || c.kind === 'other') return measureFace(c, Zap);
  if (c.kind === 'appliance' || c.kind === 'solar') return ownPowerFace(c);
  const kw = toKw(model.value, model.unit);
  const kwText = number(kw, locale, kw < 10 ? 1 : 0);
  const meter = c.meterKw;
  const share = Math.min(1, kw / meter);
  const kwhPoints = c.history.map((point) => ({ t: point.t, v: toKw(point.v, model.unit) }));
  const kwh = energySince(kwhPoints, startOfDay(c.now), c.now);
  const today = kwh !== null ? `${number(kwh, locale, kwh < 10 ? 1 : 0)} kWh` : null;
  const near = alert?.reason === 'nearLimit';
  const consumers = housePowers(c.house, model.entityId).filter(({ kw: value }) => value < kw).slice(0, 2);
  const rest = kw - consumers.reduce((sum, item) => sum + item.kw, 0);
  const names = consumers.map(({ row }, index) => (index === 0 ? row.name : lower(row.name, locale)));
  const meterBar = (
    <span className="dv-ss-meter" aria-hidden="true">
      <i style={{ width: `${(share * 100).toFixed(0)}%`, background: near ? RED : YELLOW }} />
    </span>
  );
  return {
    icon: Zap,
    tint: null,
    fill: near ? FILLS.red : null,
    mini: near ? `${kwText} kW · ${dt('ssNearLimit')}` : today ? `${kwText} kW · ${lower(dt('ssTodayCap', { value: today }), locale)}` : `${kwText} kW`,
    // Who is on comes after the limit, where the card is wide enough.
    status: near ? [dt('ssNearLimitCap'), names.length > 0 ? dt('ssAppliancesOn', { names: names.join(dt('ssAnd')) }) : ''].filter(Boolean).join(' · ') : today ? dt('ssTodayCap', { value: today }) : '',
    body: (
      <>
        <Big value={kwText} unit="kW" color={near ? RED : undefined} />
        <span className="flex flex-col gap-2">
          {meterBar}
          <span className="dv-ss-mlab">
            <span>0</span>
            <span>{dt('ssMeter', { value: `${number(meter, locale, 1)} kW` })}</span>
          </span>
        </span>
      </>
    ),
    title: `${model.name} · ${kwText} kW`,
    expandedStatus: near ? dt('ssLimitTip') : today ? dt('ssTodayCap', { value: today }) : statsLine(c),
    expandedBody: near && consumers.length > 0 ? (
      <>
        <Rows
          rows={[
            ...consumers.map(({ row, kw: value }, index) => ({ key: row.entityId, color: index === 0 ? RED : ORANGE, label: row.name, value: `${number(value, locale, 1)} kW` })),
            ...(rest > 0.05 ? [{ key: 'rest', color: GREY, label: dt('ssOthers'), value: `${number(rest, locale, 1)} kW` }] : []),
          ]}
        />
        {meterBar}
      </>
    ) : (
      <span className="flex flex-col gap-1">
        <Bars values={hourlyMeans(kwhPoints, c.now)} height={56} color={near ? 'rgba(255, 69, 58, 0.8)' : 'rgba(255, 214, 10, 0.8)'} />
        <Axis labels={DAY_AXIS(dt)} />
      </span>
    ),
    short: {
      value: <Big value={kwText} unit="kW" color={near ? RED : undefined} />,
      line: meterBar,
      ends: ['0', dt('ssMeter', { value: `${number(meter, locale, 1)} kW` })],
      label: near ? dt('ssNearLimitCap') : undefined,
      right: near && consumers.length > 0 ? (
        <Rows
          rows={[
            ...consumers.map(({ row, kw: value }, index) => ({ key: row.entityId, color: index === 0 ? RED : ORANGE, label: row.name, value: `${number(value, locale, 1)} kW` })),
            ...(rest > 0.05 ? [{ key: 'rest', color: GREY, label: dt('ssOthers'), value: `${number(rest, locale, 1)} kW` }] : []),
          ]}
        />
      ) : <DayBars values={hourlyMeans(kwhPoints, c.now)} color={near ? 'rgba(255, 69, 58, 0.8)' : 'rgba(255, 214, 10, 0.8)'} axis={DAY_AXIS(dt)} />,
    },
  };
}

function waterFace(c: Context): Face {
  const { model, dt, locale, alert } = c;
  if (model.value === null || model.deviceClass === 'volume_storage' || c.kind === 'other') return measureFace(c, Droplets);
  const flow = model.deviceClass === 'volume_flow_rate';
  // A water meter in m³ reads in litres for the day.
  const litres = !flow && model.unit === 'm³' && model.deviceClass !== 'gas';
  const scale = litres ? 1000 : 1;
  const dayUnit = litres ? 'L' : model.unit;
  const increase = flow ? null : increaseSince(c.history, startOfDay(c.now), model.value);
  const today = increase === null ? null : `${number(increase * scale, locale, increase * scale < 10 ? 1 : 0)} ${dayUnit}`;
  const quarterAgo = valueAt(c.history, c.now - 15 * 60_000);
  const rate = flow ? model.value : quarterAgo === null ? 0 : ((model.value - quarterAgo) * scale) / 15;
  const flowing = rate > 0;
  const leak = alert?.reason === 'leak';
  const since = leak && alert.since ? duration(c.now - alert.since, dt) : '';
  const leaked = leak && alert.since && !flow ? increaseSince(c.history, alert.since, model.value) : null;
  const r = reading(model, locale);
  const rateUnit = flow ? model.unit : `${dayUnit}/min`;
  const bars = flow ? hourlyMeans(c.history, c.now) : hourlyIncrease(c.history, c.now);
  return {
    icon: Droplets,
    tint: leak ? 'amber' : 'blue',
    fill: leak ? FILLS.amber : null,
    mini: leak ? dt('ssFlowingFor', { time: since }) : flow ? r.text : today ? dt('ssToday', { value: today }) : r.text,
    status: leak ? dt('ssLeakCap') : dt(!flowing ? 'ssFlowNone' : c.kind === 'irrigation' ? 'ssIrrigating' : 'ssFlowNow'),
    // The body of a leak is short: its headline may take two lines.
    statusWraps: leak,
    body: leak ? (
      <>
        <Big value={number(rate, locale, 1)} unit={rateUnit} color={ORANGE} />
        <span className="dv-ss-warnline">{dt('ssContinuousFor', { time: since })}</span>
      </>
    ) : (
      <>
        {flow ? <Big value={r.value} unit={r.unit} /> : <Big value={today ? today.replace(` ${dayUnit}`, '') : r.value} unit={today ? dayUnit : r.unit} />}
        {flow ? <Spark points={c.history} color={BLUE} /> : (
          <span className="dv-ss-digits">
            {number(model.value, locale, 1)}
            <em>{model.unit}</em>
          </span>
        )}
      </>
    ),
    title: leak ? `${model.name} · ${dt('ssLeak')}` : today ? `${model.name} · ${dt('ssToday', { value: today })}` : `${model.name} · ${r.text}`,
    expandedStatus: leak
      ? [dt('ssContinuousFor', { time: since }), leaked !== null ? `${number(leaked * scale, locale, 0)} ${dayUnit}` : ''].filter(Boolean).join(' · ')
      : flow ? statsLine(c) : dt('ssMeterReading', { value: r.text }),
    expandedBody: (
      <span className="flex flex-col gap-1">
        <Bars values={bars} height={leak ? 44 : 56} color={leak ? 'rgba(255, 159, 10, 0.8)' : 'rgba(10, 132, 255, 0.75)'} />
        <Axis labels={DAY_AXIS(dt)} />
      </span>
    ),
    short: {
      value: leak ? <Big value={number(rate, locale, 1)} unit={rateUnit} color={ORANGE} />
        : flow ? <Big value={r.value} unit={r.unit} />
          : <Big value={today ? today.replace(` ${dayUnit}`, '') : r.value} unit={today ? dayUnit : r.unit} />,
      line: leak ? null : flow ? <Spark points={c.history} color={BLUE} /> : <Bars values={bars} height={10} color="rgba(10, 132, 255, 0.75)" />,
      label: leak ? dt('ssContinuousFor', { time: since }) : undefined,
      right: <DayBars values={bars} color={leak ? 'rgba(255, 159, 10, 0.8)' : 'rgba(10, 132, 255, 0.75)'} axis={DAY_AXIS(dt)} />,
    },
  };
}

function batteryFace(c: Context): Face {
  const { model, dt, locale, alert } = c;
  if (model.value === null || c.kind === 'other') return measureFace(c, BatteryMedium);
  if (c.kind === 'store') {
    // The battery of the house goes up and down every day: what is left, never a battery to change.
    const face = measureFace(c, BatteryMedium);
    return { ...face, mini: `${number(model.value, locale, 0)}% · ${lower(dt('ssBattLeft'), locale)}`, status: dt('ssBattLeft') };
  }
  const band = batteryBand(model.value);
  const phone = c.kind === 'phone';
  const word = dt(phone && band === 0 ? 'ssBattCharge' : (['ssBattChange', 'ssBattDraining', 'ssBattHalf', 'ssBattFull'] as const)[band]);
  const kind = typeof model.attributes.battery_type === 'string' ? model.attributes.battery_type : '';
  const all = houseBatteries(c.house);
  const list = (all.some((row) => row.entityId === model.entityId) ? all : [{ ...model, value: model.value } as unknown as SensorHouseRow, ...all]).filter(
    (row) => row.value !== null,
  );
  const low = list.filter((row) => (row.value ?? 100) <= T.battery.low && (row.entityId === model.entityId || !isQuietBattery(resolveSensorKind(row))));
  list.sort((a, b) => (low.length > 0 ? (a.value ?? 0) - (b.value ?? 0) : (b.value ?? 0) - (a.value ?? 0)));
  const lowest = Math.min(...list.map((row) => row.value ?? 100));
  // The W×3 names this battery on top: on the right, the others of the house.
  const others = list.filter((row) => row.entityId !== model.entityId);
  return {
    icon: alert ? BatteryLow : BatteryMedium,
    tint: alert ? 'amber' : 'green',
    mini: alert ? `${number(model.value, locale, 0)}% · ${phone ? lower(word, locale) : dt('ssBattChangeLower')}` : `${number(model.value, locale, 0)}%`,
    status: alert && kind ? `${word} · ${kind}` : word,
    body: (
      <>
        <Big value={number(model.value, locale, 0)} unit="%" color={band === 0 ? RED : undefined} />
        <span className="dv-ss-batt is-large" aria-hidden="true">
          <i style={{ width: `${Math.max(2, Math.min(100, model.value))}%`, background: BATTERY_BAND[band] }} />
        </span>
      </>
    ),
    title: dt('ssBattHouse'),
    expandedStatus: phone && alert ? word : low.length > 0 ? dt('ssBattToChange', { count: low.length }) : dt('ssBattAllAbove', { pct: Math.floor(lowest / 10) * 10 }),
    expandedBody: (
      <Rows
        rows={list.slice(0, 3).map((row) => ({
          key: row.entityId,
          color: BATTERY_BAND[batteryBand(row.value ?? 0)],
          label: row.name,
          value: `${number(row.value ?? 0, locale, 0)}%${row.entityId === model.entityId && alert && kind ? ` · ${kind}` : ''}`,
        }))}
      />
    ),
    short: {
      value: <Big value={number(model.value, locale, 0)} unit="%" color={band === 0 ? RED : undefined} />,
      line: (
        <span className="dv-ss-batt is-line" aria-hidden="true">
          <i style={{ width: `${Math.max(2, Math.min(100, model.value))}%`, background: BATTERY_BAND[band] }} />
        </span>
      ),
      right: others.length > 0 ? (
        <Rows rows={others.slice(0, 3).map((row) => ({ key: row.entityId, color: BATTERY_BAND[batteryBand(row.value ?? 0)], label: row.name, value: `${number(row.value ?? 0, locale, 0)}%` }))} />
      ) : null,
    },
  };
}

function lightFace(c: Context): Face {
  const { model, dt, locale, alert } = c;
  if (model.value === null) return measureFace(c, Sun);
  const steps = lightSteps(model.deviceClass, model.value);
  const word = dt((['ssLight0', 'ssLight1', 'ssLight2', 'ssLight3', 'ssLight4', 'ssLight5'] as const)[steps]);
  const r = reading(model, locale, 0);
  const dark = alert?.reason === 'dark';
  const stats = seriesStats(c.history);
  return {
    icon: dark ? Moon : Sun,
    tint: null,
    mini: `${r.text} · ${lower(word, locale)}`,
    status: word,
    body: (
      <>
        <Big value={r.value} unit={r.unit} />
        <span className="dv-ss-lvls" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((index) => (
            <i key={index} className={clsx(index < steps && 'is-on')} />
          ))}
        </span>
      </>
    ),
    title: `${model.name} · ${lower(word, locale)}`,
    expandedStatus: dark
      ? alert.since ? dt('ssDarkFor', { time: duration(c.now - alert.since, dt) }) : dt('ssDarkBelow', { value: `${T.light.dark} lx` })
      : stats ? dt('ssMaxToday', { value: `${number(stats.max, locale, 0)} ${model.unit}` }) : word,
    expandedBody: <Chart points={c.history} color={dark ? GREY : YELLOW} axis={DAY_AXIS(dt)} />,
    short: {
      value: <Big value={r.value} unit={r.unit} />,
      line: (
        <span className="dv-ss-lvls" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((index) => (
            <i key={index} className={clsx(index < steps && 'is-on')} />
          ))}
        </span>
      ),
    },
  };
}

function weatherFace(c: Context): Face {
  const { model, dt, locale, alert } = c;
  const wind = model.deviceClass === 'wind_speed' || model.deviceClass === 'speed';
  const bearingOnly = model.deviceClass === 'wind_direction';
  if (wind && c.kind === 'other') return measureFace(c, Wind);
  if (!wind && !bearingOnly) return measureFace(c, model.deviceClass.startsWith('precipitation') ? CloudRain : Gauge);
  const peers = sensorPeers(c.house, model.entityId, ['weather']);
  const direction = bearingOnly ? model.value : peers.find((row) => row.deviceClass === 'wind_direction')?.value ?? null;
  const point = direction !== null ? compassPoint(direction) : null;
  const dir = point ? dt(`ssDir${point}` as DevicesTranslationKey) : null;
  const kmh = wind && model.value !== null ? toKmh(model.value, model.unit) : null;
  const word = kmh === null ? '' : dt(kmh < 6 ? 'ssWindCalm' : kmh < 20 ? 'ssWindLight' : kmh < 39 ? 'ssWindModerate' : kmh < T.weather.windStrong ? 'ssWindStrongWord' : 'ssWindGusts');
  const strong = alert?.reason === 'windStrong';
  const r = reading(model, locale, 0);
  const compassValue = bearingOnly ? `${r.value}°` : r.value;
  const compassUnit = bearingOnly ? (point ?? '') : model.unit;
  const rows = peers
    .filter((row) => row.deviceClass !== 'wind_direction')
    .slice(0, 3)
    .map((row) => ({
      key: row.entityId,
      color: strong && (row.deviceClass === 'wind_speed' || row.deviceClass === 'speed') ? RED : row.deviceClass.startsWith('precipitation') ? BLUE : row.deviceClass.includes('pressure') ? GREY : '#64D2FF',
      label: row.name,
      value: row.value === null ? '—' : `${number(row.value, locale)} ${row.unit}`.trim(),
    }));
  return {
    icon: Wind,
    tint: strong ? 'amber' : null,
    mini: strong ? `${r.text} · ${dt('ssWindGustsLower')}` : dir && !bearingOnly ? `${r.text} · ${dt('ssFrom', { dir })}` : bearingOnly && dir ? upper(dt('ssFrom', { dir }), locale) : `${r.text} · ${lower(word, locale)}`,
    status: strong ? `${dt('ssWindGusts')} · ${dt('ssWindTip')}` : dir ? dt('ssFromCap', { dir }) : word,
    body: <span className="dv-ss-center"><Compass size={86} bearing={direction} value={compassValue} unit={compassUnit} north={dt('ssCompassN')} /></span>,
    title: model.name,
    expandedStatus: strong ? dt('ssWindGusts') : [word, dir ? dt('ssFrom', { dir }) : ''].filter(Boolean).join(' '),
    expandedBody: (
      <span className="dv-ss-airx">
        <Compass size={80} bearing={direction} value={compassValue} unit={compassUnit} north={dt('ssCompassN')} />
        {rows.length > 0 ? <Rows rows={rows} /> : <Spark points={c.history} color="#64D2FF" />}
      </span>
    ),
    short: {
      value: (
        <Big
          value={compassValue}
          unit={bearingOnly ? undefined : model.unit}
          color={strong ? ORANGE : undefined}
          aside={direction !== null ? <Navigation2 size={15} strokeWidth={2.4} style={{ transform: `rotate(${direction + 180}deg)` }} aria-hidden="true" /> : undefined}
        />
      ),
      label: strong ? dt('ssWindGusts') : dir ? dt('ssFromCap', { dir }) : word,
      right: rows.length > 0 ? <Rows rows={rows} /> : <span className="dv-ss-center"><Compass size={72} bearing={direction} value={compassValue} unit={compassUnit} north={dt('ssCompassN')} /></span>,
    },
  };
}

function signalFace(c: Context): Face {
  const { model, dt, locale, alert } = c;
  if (model.value === null || model.deviceClass !== 'signal_strength') return measureFace(c, model.deviceClass ? Router : Wifi);
  const bars = signalBars(model.value, model.unit);
  const word = dt((['ssSig1', 'ssSig2', 'ssSig3', 'ssSig4'] as const)[bars - 1]);
  const weak = alert?.reason === 'signalWeak';
  const color = weak ? ORANGE : bars >= 3 ? GREEN : YELLOW;
  const r = reading(model, locale, 0);
  return {
    icon: Wifi,
    tint: weak ? 'amber' : null,
    mini: `${word} · ${r.text}`,
    status: weak ? `${word} · ${dt('ssSigTip')}` : word,
    body: (
      <span className="dv-ss-sigw">
        <span className="dv-ss-sig" aria-hidden="true">
          {[25, 50, 75, 100].map((height, index) => (
            <i key={height} style={{ height: `${height}%`, background: index < bars ? color : undefined }} />
          ))}
        </span>
        <Big value={r.value} unit={r.unit} color={weak ? ORANGE : undefined} />
      </span>
    ),
    title: `${model.name} · ${r.text}`,
    expandedStatus: weak ? `${word} · ${dt('ssSigTip')}` : statsLine(c, 0) || word,
    expandedBody: <Chart points={c.history} color={color} axis={DAY_AXIS(dt)} />,
    short: {
      value: <Big value={r.value} unit={r.unit} color={weak ? ORANGE : undefined} />,
      line: (
        <span className="dv-ss-steps" aria-hidden="true">
          {[0, 1, 2, 3].map((index) => (
            <i key={index} style={{ background: index < bars ? color : undefined }} />
          ))}
        </span>
      ),
      label: word,
    },
  };
}

/** A duration sensor's value in milliseconds. */
function durationMs(value: number, unit: string) {
  const factor: Record<string, number> = { ms: 1, s: 1000, min: 60_000, h: HOUR, d: 24 * HOUR };
  return value * (factor[unit] ?? 1000);
}

function timeFace(c: Context): Face {
  const { model, dt, locale, alert } = c;
  if (model.deviceClass === 'duration' || model.deviceClass === 'uptime' || (model.value !== null && model.deviceClass !== 'timestamp' && model.deviceClass !== 'date')) {
    const text = model.value === null ? '—' : duration(durationMs(model.value, model.unit), dt);
    return {
      ...measureFace(c, Clock),
      mini: text,
      body: <><Big value={text} word /><Spark points={c.history} color={SKY} /></>,
      title: `${model.name} · ${text}`,
      short: { value: <Big value={text} word />, line: <Spark points={c.history} color={SKY} /> },
    };
  }
  const at = Date.parse(model.state);
  if (!Number.isFinite(at)) return stateFace(c);
  const start = model.changedAt !== null && model.changedAt < at ? model.changedAt : null;
  const finished = alert?.reason === 'finished';
  const total = start !== null ? at - start : null;
  if (at > c.now) {
    const left = at - c.now;
    const minutes = Math.max(1, Math.round(left / 60_000));
    const fraction = total ? (c.now - (start ?? c.now)) / total : 0;
    return {
      icon: Clock,
      tint: 'blue',
      mini: dt('ssEndsIn', { time: duration(left, dt) }),
      status: dt('ssEndsAt', { clock: clock(at, locale) }),
      body: <Ring fraction={fraction} color={BLUE} value={minutes < 60 ? `${minutes}` : `${Math.floor(minutes / 60)}:${`${minutes % 60}`.padStart(2, '0')}`} caption={minutes < 60 ? 'min' : 'h'} />,
      title: model.name,
      expandedStatus: start !== null ? dt('ssStartedAt', { clock: clock(start, locale) }) : dt('ssEndsAt', { clock: clock(at, locale) }),
      expandedBody: (
        <span className="flex flex-col gap-1">
          <Timeline spans={[{ left: 0, width: Math.max(0.02, fraction) }]} color={BLUE} />
          <Axis labels={[start !== null ? clock(start, locale) : '', dt('ssNow'), clock(at, locale)]} />
        </span>
      ),
      short: {
        value: minutes < 60 ? <Big value={`${minutes}`} unit="min" /> : <Big value={`${Math.floor(minutes / 60)}:${`${minutes % 60}`.padStart(2, '0')}`} unit="h" />,
        line: <Timeline spans={[{ left: 0, width: Math.max(0.02, fraction) }]} color={BLUE} />,
      },
    };
  }
  if (finished) {
    return {
      icon: CircleCheck,
      tint: 'green',
      mini: dt('ssFinishedShort', { clock: clock(at, locale) }),
      status: upper(dt('ssAgo', { time: duration(c.now - at, dt) }), locale),
      body: <Ring fraction={1} color={GREEN} value={dt('ssEnd')} caption={clock(at, locale)} />,
      title: model.name,
      expandedStatus: total ? dt('ssFinishedDuration', { clock: clock(at, locale), time: duration(total, dt) }) : dt('ssFinishedAt', { clock: clock(at, locale) }),
      expandedBody: (
        <span className="flex flex-col gap-1">
          <Timeline spans={[{ left: 0, width: 1 }]} color={GREEN} />
          <Axis labels={[start !== null ? clock(start, locale) : '', '', clock(at, locale)]} />
        </span>
      ),
      short: { value: <Big value={dt('ssEnd')} word color={GREEN} />, line: <Timeline spans={[{ left: 0, width: 1 }]} color={GREEN} /> },
    };
  }
  const day = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(at);
  const ago = dt('ssAgo', { time: duration(c.now - at, dt) });
  return {
    icon: Clock,
    tint: null,
    mini: `${day} · ${clock(at, locale)}`,
    status: upper(ago, locale),
    body: <Big value={clock(at, locale)} unit={day} />,
    title: model.name,
    expandedStatus: `${day} · ${clock(at, locale)}`,
    expandedBody: <Big value={upper(ago, locale)} word />,
    short: { value: <Big value={clock(at, locale)} unit={day} />, right: null },
  };
}

function stateFace(c: Context): Face {
  const { model, dt, locale, alert } = c;
  const options = Array.isArray(model.attributes.options) ? (model.attributes.options as unknown[]).map((option) => `${option}`) : [];
  const index = options.findIndex((option) => option.toLowerCase() === model.state.toLowerCase());
  const done = alert?.reason === 'done';
  // Home Assistant often says a cycle is over in English ("finished"): say it in the language of the app.
  const word = done ? dt('ssDone') : prettify(model.state, locale) || '—';
  const steps = options.length > 1 && options.length <= 8 ? options : [];
  const since = model.changedAt !== null ? upper(dt('ssSince', { time: duration(c.now - model.changedAt, dt) }), locale) : '';
  const stepBars = steps.length > 0 ? (
    <span className="dv-ss-steps" aria-hidden="true">
      {steps.map((option, step) => (
        <i key={option} style={{ background: done ? GREEN : step <= index ? BLUE : undefined }} />
      ))}
    </span>
  ) : null;
  return {
    icon: done ? CircleCheck : ListOrdered,
    tint: done ? 'green' : 'blue',
    mini: !done && index >= 0 && steps.length > 0 ? `${word} · ${dt('ssStepOf', { n: index + 1, count: steps.length })}` : word,
    status: since || (index >= 0 && steps.length > 0 ? dt('ssStepOf', { n: index + 1, count: steps.length }) : ''),
    body: (
      <>
        <Big value={word} word />
        {stepBars}
      </>
    ),
    title: `${model.name} · ${word}`,
    expandedStatus: since,
    expandedBody: (
      <span className="flex flex-col gap-2">
        {steps.length > 0 && steps.length <= 6 ? (
          <span className="dv-ss-phases">
            {steps.map((option, step) => (
              <span key={option} className={clsx(!done && step === index ? 'is-now' : (done || step < index) && 'is-done')}>
                {prettify(option, locale)}
              </span>
            ))}
          </span>
        ) : <Big value={word} word />}
        {stepBars}
      </span>
    ),
    short: {
      value: <Big value={word} word color={done ? GREEN : undefined} />,
      line: stepBars,
      // The phase before, this one and the next.
      right: steps.length > 0 && index >= 0 ? (
        <Rows
          rows={steps.slice(Math.max(0, Math.min(index - 1, steps.length - 3)), Math.max(0, Math.min(index - 1, steps.length - 3)) + 3).map((option) => {
            const step = steps.indexOf(option);
            return {
              key: option,
              color: done || step < index ? GREEN : step === index ? BLUE : GREY,
              label: prettify(option, locale),
              value: !done && step === index ? dt('ssNowCap') : '',
            };
          })}
        />
      ) : null,
    },
  };
}

function priceFace(c: Context): Face {
  const { model, dt, locale, alert } = c;
  if (model.value === null || !model.unit.includes('/')) return measureFace(c, Euro);
  const forecast = dayPrices(model.attributes, c.now);
  const prices = forecast ?? hourlyMeans(c.history, c.now);
  const mean = prices.length > 0 ? prices.reduce((sum, value) => sum + value, 0) / prices.length : model.value;
  const dear = alert?.reason === 'priceHigh';
  const word = dt(model.value <= mean * 0.85 ? 'ssPriceCheap' : dear ? 'ssPriceDear' : 'ssPriceAvg');
  const r = reading(model, locale, 2);
  const hourNow = new Date(c.now).getHours();
  const cheapStart = forecast ? cheapestRun(forecast, 3, 0) : null;
  const nextCheap = forecast ? cheapestRun(forecast, 1, Math.min(23, hourNow + 1)) : null;
  const hourLabel = (hour: number) => clock(startOfDay(c.now) + hour * HOUR, locale);
  let peakEnd = hourNow;
  if (forecast) while (peakEnd < 23 && forecast[peakEnd + 1] >= mean * T.price.dear) peakEnd += 1;
  const colors = prices.map((_, hour) =>
    forecast && dear && hour === hourNow ? ORANGE : cheapStart !== null && hour >= cheapStart && hour < cheapStart + 3 ? GREEN : 'rgba(142, 142, 147, 0.55)',
  );
  return {
    icon: Euro,
    tint: dear ? 'amber' : null,
    mini: `${r.text} · ${lower(word, locale)}`,
    status: word,
    body: (
      <>
        <Big value={r.value} unit={r.unit} color={dear ? ORANGE : undefined} />
        {nextCheap !== null ? (
          <span className="dv-ss-warnline" style={dear ? undefined : { color: GREEN }}>
            {dt('ssCheapestAt', { clock: hourLabel(nextCheap) })}
          </span>
        ) : null}
      </>
    ),
    title: `${model.name} · ${r.text}`,
    expandedStatus: dear
      ? forecast ? dt('ssPeakUntil', { clock: hourLabel(peakEnd + 1) }) : dt('ssPeakNow')
      : cheapStart !== null ? dt('ssCheapWindow', { from: hourLabel(cheapStart), to: hourLabel(cheapStart + 3) })
        : dt('ssDayMean', { value: `${number(mean, locale, 2)} ${model.unit}` }),
    expandedBody: (
      <span className="flex flex-col gap-1">
        <Bars values={prices} height={56} color="rgba(142, 142, 147, 0.55)" colors={colors} />
        <Axis labels={forecast ? HOURS_AXIS : DAY_AXIS(dt)} />
      </span>
    ),
    short: {
      value: <Big value={r.value} unit={r.unit} color={dear ? ORANGE : undefined} />,
      line: prices.length > 0 ? <Bars values={prices} height={10} color="rgba(142, 142, 147, 0.55)" colors={colors} /> : null,
      right: <DayBars values={prices} color="rgba(142, 142, 147, 0.55)" colors={colors} axis={forecast ? HOURS_AXIS : DAY_AXIS(dt)} />,
    },
  };
}

function openingFace(c: Context): Face {
  const { model, dt, locale } = c;
  const open = model.state.toLowerCase() === 'on';
  const feminine = model.deviceClass === 'door' || model.deviceClass === 'window';
  const word = dt(open ? feminine ? 'ssOpenF' : 'ssOpenM' : feminine ? 'ssClosedF' : 'ssClosedM');
  const openWord = dt(feminine ? 'ssOpenF' : 'ssOpenM');
  const icon = model.deviceClass === 'door' ? (open ? DoorOpen : DoorClosed) : model.deviceClass === 'garage_door' ? Warehouse : model.deviceClass === 'gate' ? Fence : Grid2x2;
  const since = model.changedAt !== null ? duration(c.now - model.changedAt, dt) : null;
  const midnight = startOfDay(c.now);
  const changes = c.changes.length > 0 ? c.changes : model.changedAt !== null ? [{ t: model.changedAt, state: open ? 'on' : 'off' }] : [];
  const spans = yesSpans(changes, midnight, c.now);
  const day = c.now - midnight || 1;
  const bar = <Timeline spans={spans.map((span) => ({ left: (span.start - midnight) / day, width: (span.end - span.start) / day }))} />;
  const total = spans.reduce((sum, span) => sum + (span.end - span.start), 0);
  const line = since ? `${word} ${dt('ssSince', { time: since })}` : word;
  // The Mini: the word first, how long after it.
  const mini = since ? `${word} · ${since}` : word;
  return {
    icon,
    tint: open ? 'amber' : null,
    fill: open ? FILLS.open : null,
    mini,
    status: since ? upper(dt('ssSince', { time: since }), locale) : word,
    body: (
      <>
        <Big value={word} word color={open ? ORANGE : undefined} />
        {bar}
      </>
    ),
    title: `${model.name} · ${word}`,
    expandedStatus: open
      ? since ? upper(dt('ssSince', { time: since }), locale) : word
      : c.changes.length > 0 && spans.length > 0
        ? spans.length === 1 ? dt('ssOneOpening', { time: duration(total, dt) }) : dt('ssOpenings', { count: spans.length, time: duration(total, dt) })
        : line,
    expandedBody: (
      <span className="flex flex-col gap-1.5">
        {bar}
        <Axis labels={DAY_AXIS(dt)} />
        <Rows
          rows={[...spans].reverse().slice(0, 2).map((span) => ({
            key: `${span.start}`,
            color: ORANGE,
            label: openWord,
            value: `${span.end >= c.now - 60_000 ? dt('ssNow') : clock(span.start, locale)} · ${duration(span.end - span.start, dt)}`,
          }))}
        />
      </span>
    ),
    short: {
      value: <Big value={word} word color={open ? ORANGE : undefined} />,
      line: bar,
      label: since ? upper(dt('ssSince', { time: since }), locale) : word,
      right: (
        <span className="dv-ss-day">
          {bar}
          <Axis labels={DAY_AXIS(dt)} />
        </span>
      ),
    },
  };
}

function motionFace(c: Context): Face {
  const { model, dt, locale } = c;
  const on = model.state.toLowerCase() === 'on';
  const [onKey, offKey] = MOTION_WORDS[model.deviceClass] ?? MOTION_WORDS.motion;
  const word = dt(on ? onKey : offKey);
  const last = model.changedAt;
  const counts = c.changes.length > 0 ? hourlyYes(c.changes, c.now) : null;
  const today = c.changes.filter((change) => change.state === 'on' && change.t >= startOfDay(c.now)).length;
  const lastOn = [...c.changes].reverse().find((change) => change.state === 'on')?.t ?? last;
  const isMotion = model.deviceClass === 'motion' || model.deviceClass === 'occupancy' || model.deviceClass === '';
  const colors = counts?.map((_, index) => (on && index === counts.length - 1 ? BLUE : null));
  return {
    icon: model.deviceClass === 'presence' || model.deviceClass === 'occupancy' ? Activity : Footprints,
    tint: on ? 'blue' : null,
    mini: !on && isMotion && last !== null ? `${word} · ${duration(c.now - last, dt)}` : word,
    status: on ? dt('ssNowCap') : lastOn !== null ? upper(dt('ssAgo', { time: duration(c.now - lastOn, dt) }), locale) : '',
    body: (
      <>
        <Big value={word} word color={on ? BLUE : undefined} />
        {on ? (
          <span className="dv-ss-pulse" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
        ) : counts ? <Bars values={counts} height={26} color="rgba(10, 132, 255, 0.55)" /> : null}
      </>
    ),
    title: `${model.name} · ${word}`,
    expandedStatus: on
      ? dt('ssNowCap')
      : counts && lastOn !== null ? dt('ssPassages', { count: today, clock: clock(lastOn, locale) }) : lastOn !== null ? dt('ssLastAt', { clock: clock(lastOn, locale) }) : '',
    expandedBody: counts ? (
      <span className="flex flex-col gap-1">
        <Bars values={counts} height={56} color="rgba(10, 132, 255, 0.6)" colors={colors} />
        <Axis labels={HOURS_AXIS} />
      </span>
    ) : <Big value={word} word color={on ? BLUE : undefined} />,
    short: {
      value: <Big value={word} word color={on ? BLUE : undefined} />,
      line: on ? (
        <span className="dv-ss-pulse" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      ) : counts ? <Bars values={counts} height={10} color="rgba(10, 132, 255, 0.55)" /> : null,
      right: counts ? <DayBars values={counts} color="rgba(10, 132, 255, 0.6)" colors={colors} axis={HOURS_AXIS} /> : null,
    },
  };
}

function safetyFace(c: Context): Face {
  const { model, dt, locale, alert } = c;
  const [onKey, offKey] = SAFETY_WORDS[model.deviceClass] ?? SAFETY_WORDS.safety;
  const alarm = alert !== null;
  const critical = alert?.level === 'critical';
  const icon = model.deviceClass === 'smoke' || model.deviceClass === 'heat' ? Flame : model.deviceClass === 'moisture' ? Droplets : alarm ? Siren : ShieldCheck;
  const detectors = houseDetectors(c.house);
  const list = detectors.some((row) => row.entityId === model.entityId) ? detectors : [{ ...model, state: model.state.toLowerCase() } as unknown as SensorHouseRow, ...detectors];
  const ringing = list.filter((row) => row.state === 'on');
  const since = model.changedAt !== null ? upper(dt('ssSince', { time: duration(c.now - model.changedAt, dt) }), locale) : '';
  const wordOf = (row: Pick<SensorHouseRow, 'entityId' | 'deviceClass' | 'state'>) => {
    const [on, off] = SAFETY_WORDS[row.entityId === model.entityId ? model.deviceClass : row.deviceClass] ?? SAFETY_WORDS.safety;
    return dt(row.state === 'on' ? on : off);
  };
  return {
    icon,
    tint: alarm ? null : 'green',
    fill: alarm ? { ...(critical ? FILLS.red : FILLS.amber), loud: critical, all: true } : null,
    // The alarm in capitals, in one word: "FUMO!".
    mini: alarm ? dt(onKey).toLocaleUpperCase(locale) : dt('ssAllGood'),
    miniShout: alarm,
    status: alarm ? since : dt('ssAllGood'),
    body: (
      <>
        <Big value={dt(alarm ? onKey : offKey)} word color={alarm ? '#FFFFFF' : GREEN} />
        {!alarm && model.battery !== null ? (
          <span className="dv-ss-batt" aria-hidden="true">
            <i style={{ width: `${Math.max(4, Math.min(100, model.battery))}%`, background: BATTERY_BAND[batteryBand(model.battery)] }} />
          </span>
        ) : null}
      </>
    ),
    title: alarm ? model.name : dt('ssDetectors'),
    expandedStatus: alarm ? since : ringing.length > 0 ? dt('ssInAlarm', { count: ringing.length }) : dt('ssAllFine'),
    expandedBody: alarm ? <Big value={dt(onKey)} word color="#FFFFFF" /> : (
      <Rows
        rows={list.slice(0, 3).map((row) => ({ key: row.entityId, color: row.state === 'on' ? RED : GREEN, label: row.name, value: wordOf(row) }))}
      />
    ),
    short: {
      value: <Big value={dt(alarm ? onKey : offKey)} word color={alarm ? undefined : GREEN} />,
      line: !alarm && model.battery !== null ? (
        <span className="dv-ss-batt is-line" aria-hidden="true">
          <i style={{ width: `${Math.max(4, Math.min(100, model.battery))}%`, background: BATTERY_BAND[batteryBand(model.battery)] }} />
        </span>
      ) : null,
      right: alarm || list.length < 2 ? null : (
        // The green dot says it is quiet: the word only for one that rings.
        <Rows rows={list.slice(0, 3).map((row) => ({ key: row.entityId, color: row.state === 'on' ? RED : GREEN, label: row.name, value: row.state === 'on' ? wordOf(row) : '' }))} />
      ),
    },
  };
}

function deviceFace(c: Context): Face {
  const { model, dt, locale, alert } = c;
  const on = model.state.toLowerCase() === 'on';
  const [onKey, offKey, onIsGood] = DEVICE_WORDS[model.deviceClass] ?? ['ssGenericOn', 'ssGenericOff', true];
  const word = dt(on ? onKey : offKey);
  const good = on === onIsGood;
  const connectivity = model.deviceClass === 'connectivity';
  const since = model.changedAt !== null ? duration(c.now - model.changedAt, dt) : null;
  const offline = alert?.reason === 'offline';
  const icon = connectivity ? (offline ? WifiOff : Wifi) : model.deviceClass === 'plug' || model.deviceClass === 'power' ? Plug : model.deviceClass === 'battery' ? BatteryLow : ShieldCheck;
  const links = houseConnections(c.house);
  const list = connectivity ? (links.some((row) => row.entityId === model.entityId) ? links : [{ ...model, state: model.state.toLowerCase() } as unknown as SensorHouseRow, ...links]) : [];
  list.sort((a, b) => Number(a.state === 'on') - Number(b.state === 'on'));
  const online = list.filter((row) => row.state === 'on').length;
  return {
    icon,
    tint: connectivity && good ? 'green' : alert && !offline ? 'amber' : null,
    mini: offline && since ? dt('ssOfflineFor', { time: since }) : word,
    status: since ? upper(dt('ssSince', { time: since }), locale) : '',
    body: (
      <>
        <Big value={word} word color={offline ? 'var(--dv-t3)' : good && connectivity ? GREEN : alert ? ORANGE : undefined} />
        {offline ? <span className="dv-ss-warnline">{dt('ssCheckOn')}</span> : null}
      </>
    ),
    title: connectivity ? dt('ssDevices') : `${model.name} · ${word}`,
    expandedStatus: connectivity ? dt('ssOnlineCount', { on: online, off: list.length - online }) : since ? upper(dt('ssSince', { time: since }), locale) : '',
    expandedBody: connectivity ? (
      <Rows
        rows={list.slice(0, 3).map((row) => {
          const rowSince = row.changedAt !== null ? duration(c.now - row.changedAt, dt) : null;
          return {
            key: row.entityId,
            color: row.state === 'on' ? GREEN : GREY,
            label: row.name,
            value: row.state === 'on' ? dt('ssOnline') : rowSince ? dt('ssOfflineFor', { time: rowSince }) : dt('ssOffline'),
          };
        })}
      />
    ) : <Big value={word} word color={alert ? ORANGE : undefined} />,
    short: {
      value: <Big value={word} word color={offline ? 'var(--dv-t3)' : good && connectivity ? GREEN : alert ? ORANGE : undefined} />,
      right: connectivity && list.length > 1 ? (
        <Rows
          rows={list.slice(0, 3).map((row) => {
            const rowSince = row.changedAt !== null ? duration(c.now - row.changedAt, dt) : null;
            return {
              key: row.entityId,
              color: row.state === 'on' ? GREEN : GREY,
              label: row.name,
              // The green dot says it is online: the words only for one that is not.
              value: row.state === 'on' ? '' : rowSince ? dt('ssOfflineFor', { time: rowSince }) : dt('ssOffline'),
            };
          })}
        />
      ) : null,
    },
  };
}

const FACES: Record<SensorFamily, (c: Context) => Face> = {
  temperature: temperatureFace,
  humidity: humidityFace,
  air: airFace,
  energy: energyFace,
  water: waterFace,
  battery: batteryFace,
  light: lightFace,
  weather: weatherFace,
  signal: signalFace,
  time: timeFace,
  state: stateFace,
  price: priceFace,
  measure: (c) => measureFace(c, c.model.deviceClass === 'sound_pressure' ? Volume2 : Gauge),
  opening: openingFace,
  motion: motionFace,
  safety: safetyFace,
  device: deviceFace,
};

type ReadOptions = { history: SeriesPoint[]; now: number; chosenKind?: SensorKind | null; meterKw?: number };

/** A sensor with its type, read once for its face: its words, its icon and its alert. */
function readSensor(given: FamilySensorModel, { history, now, chosenKind, meterKw }: ReadOptions) {
  const friendly = given.attributes.friendly_name;
  const kind = resolveSensorKind(
    { ...given, friendlyName: typeof friendly === 'string' ? friendly : null, history, hasMeter: meterKw !== undefined },
    chosenKind,
  );
  const model = { ...given, deviceClass: classOfKind(given.deviceClass, kind) };
  const prices = model.family === 'price' ? dayPrices(model.attributes, now) : null;
  const meter = meterKw ?? T.energy.meterKw;
  const alert = model.available
    ? resolveSensorAlert({
      family: model.family,
      deviceClass: model.deviceClass,
      unit: model.unit,
      value: model.value,
      state: model.state,
      history,
      now,
      dayMean: prices ? prices.reduce((sum, value) => sum + value, 0) / prices.length : null,
      meterKw: meter,
      kindLimits: model.family === 'temperature' && kind ? kindLimitsOf(kind as TemperatureKind) : undefined,
      kind,
    })
    : null;
  return { model, kind, alert, meterKw: meter };
}

/** What the card reads of a sensor: its alert and its words, for the panel to say the same. */
export function describeFamilySensor(
  given: FamilySensorModel,
  options: {
    history: SeriesPoint[]; changes: StateChange[]; house: SensorHouse | null; meterKw?: number; now: number; dt: DevicesTranslator; locale: string;
    /** The type chosen in the edit mode of a card, if any. */
    chosenKind?: SensorKind | null;
  },
) {
  const { model, kind, alert, meterKw } = readSensor(given, options);
  // The panel says what the card says: a freezer or a boiler with the words of its kind.
  const face = !model.available ? null : FACES[model.family]({ ...options, model, alert, meterKw, kind });
  return { alert, face, kind, reading: reading(model, options.locale, model.family === 'temperature' ? 1 : model.family === 'price' ? 2 : undefined) };
}

export function SensorFamilyCard({
  model: given,
  history = [],
  changes = [],
  format,
  editing = false,
  selected = false,
  hiddenItem = false,
  meterKw: givenMeterKw,
  now: nowProp,
  onOpen,
  onSelect,
}: SensorFamilyCardProps) {
  const dt = useSensorFamilyTranslations();
  const { locale } = useI18n();
  const house = useSensorHouse();
  const now = nowProp ?? Date.now();
  const chosenKind = useChosenSensorKind(sensorKindsOf(given).length > 0 ? given.entityId : null);
  const { model, kind, alert, meterKw } = readSensor(given, { history, now, chosenKind, meterKw: givenMeterKw });
  const size = deviceCardSize(format);
  const face = model.available ? FACES[model.family]({ model, alert, history, changes, house, meterKw, now, dt, locale, kind }) : null;
  // The icon keeps the colour of its family when the face leaves it neutral, as on the cards of Stanze;
  // never over an alert, whose face chooses on purpose.
  const tint: Tint = face ? face.tint ?? (alert || face.fill ? null : lookOf(model)?.tint ?? null) : null;
  const icon = face?.icon ?? Gauge;
  // 128 px high: U×3 and W×3.
  const short = face !== null && size !== 'mini' && deviceCardRows(format) === 3;
  const fill = face?.fill && (face.fill.all || size === 'mini' || short) ? face.fill : null;
  const status = face ? (size === 'mini' ? face.mini : size === 'standard' ? face.status : face.expandedStatus) : dt('unavailable');

  const frame = (children: React.ReactNode, row = false) => (
    <CardFrame
      panelKind="sensor"
      format={format}
      available={model.available}
      editing={editing}
      selected={selected}
      hiddenItem={hiddenItem}
      openLabel={dt('sensorAria', { name: model.name, value: face?.mini ?? dt('unavailable'), note: '' }).replace(/[,\s]+$/, '')}
      selectLabel={dt('select', { name: model.name })}
      onOpen={onOpen}
      onSelect={onSelect}
      className={clsx('dv-sensor-family', short && 'is-short', fill && 'dv-ss-alert', fill?.loud && 'is-loud')}
      style={fill ? ({ '--dv-ss-alert': fill.background, '--dv-ss-ink': fill.ink, '--dv-ss-ink-2': fill.ink2 } as React.CSSProperties) : undefined}
      testId="sensor-family-card"
    >
      <div className={row ? 'dv-tile-inner dv-ss-mini items-center px-3.5' : 'dv-size-body'} data-family={model.family} data-alert={alert?.reason}>
        {children}
      </div>
    </CardFrame>
  );

  const head = (name: string, line: React.ReactNode, extra?: { oneLine?: boolean; aside?: React.ReactNode }) => (
    <CardHead
      icon={<Icon icon={icon} tint={tint} />}
      name={name}
      status={line}
      oneLine={extra?.oneLine}
      aside={extra?.aside}
      statusClassName={clsx(size === 'mini' && face?.miniShout && 'dv-ss-shout', size === 'standard' && face?.statusWraps && 'is-wrap')}
    />
  );

  if (size === 'mini' && face && !face.miniShout) return frame(head(model.name, <MiniStatus text={face.mini} />), true);
  if (size === 'mini' || !face) return frame(head(model.name, status), size === 'mini');
  if (short) {
    const Glyph = icon;
    const label = face.short.label ?? face.status;
    // A notice (a cycle that is over) is news, not a warning: it keeps the grey of the word.
    const tone = fill || !alert || alert.level === 'notice' ? null : alert.level === 'critical' ? 'is-red' : 'is-orange';
    const right = face.short.right === undefined ? face.expandedBody : face.short.right;
    const top = (
      <span className="dv-ss-top">
        <span className="dv-ss-sign" data-tint={tint ?? undefined} aria-hidden="true">
          <Glyph size={16} strokeWidth={2.2} />
        </span>
        <span className="dv-ss-name">{model.name}</span>
        {label ? <span className={clsx('dv-ss-word', 'is-tag', tone)}>{label}</span> : null}
      </span>
    );
    if (size === 'standard') {
      return frame(
        <div className="dv-ss-std">
          {top}
          {face.short.value}
          <span className="dv-ss-line">
            {face.short.line}
            {face.short.ends ? (
              <span className="dv-ss-ends">
                {face.short.ends.map((end, index) => (
                  <span key={index}>{end}</span>
                ))}
              </span>
            ) : null}
          </span>
          <span className={clsx('dv-ss-word', 'is-foot', tone)}>{label}</span>
        </div>,
      );
    }
    return frame(
      <div className="dv-ss-exp">
        {top}
        <span className={clsx('dv-ss-bottom', !right && 'is-alone')}>
          <span className="dv-ss-left">
            {face.short.value}
            <span className="dv-ss-note">{face.expandedStatus}</span>
          </span>
          {right ? <span className="dv-ss-right">{right}</span> : null}
        </span>
      </div>,
    );
  }
  if (size === 'standard') {
    return frame(
      <>
        {head(model.name, <TailStatus text={face.status} />)}
        {face.body}
      </>,
    );
  }
  return frame(
    <>
      {head(face.title, <TailStatus text={face.expandedStatus} />, { oneLine: true, aside: face.aside })}
      {face.expandedBody}
    </>,
  );
}

export default SensorFamilyCard;

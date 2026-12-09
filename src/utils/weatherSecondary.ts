import type { DashboardStateShape } from '../hooks/useDashboardState';
import type { WeatherSecondaryInfo } from '../types/dashboardModels';
import type { TranslationKey } from '../i18n/translations';
import { getWeatherConditionLabel } from './weatherPresentation';

/*
 * The one line of the weather under the temperature (the greeting, the Meteo card): what
 * the section asks for, or, on "auto", the chance of rain when there is some and otherwise
 * the highest and lowest of the day (saluto-scene-meteo.html, 9/12).
 */

type Translate = (key: TranslationKey, parameters?: Record<string, string | number>) => string;
type Weather = DashboardStateShape['weather'];
type InfoKey = Exclude<WeatherSecondaryInfo, 'auto'>;

export type WeatherSecondaryOptions = {
  secondaryInfo?: WeatherSecondaryInfo;
  unit?: 'C' | 'F';
  showCondition?: boolean;
  showPrecipitation?: boolean;
  showWind?: boolean;
  condition?: string;
};

const finite = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);

export function weatherDegrees(value: number, unit: 'C' | 'F' = 'C') {
  return Math.round(unit === 'F' ? value * 1.8 + 32 : value);
}

export function weatherMaxMin(weather: Weather, t: Translate, unit: 'C' | 'F' = 'C') {
  return t('controls.weather.maxMin', { max: weatherDegrees(weather.high, unit), min: weatherDegrees(weather.low, unit) });
}

export function weatherSecondaryLabel(weather: Weather, t: Translate, options: WeatherSecondaryOptions = {}) {
  const { secondaryInfo = 'auto', unit = 'C', showCondition = true, showPrecipitation = true, showWind = true } = options;
  const condition = getWeatherConditionLabel(options.condition ?? weather.condition, t);
  const rain = finite(weather.precipitation);
  const wind = finite(weather.windSpeed);
  const humidity = finite(weather.humidity);
  const pressure = finite(weather.pressure);
  const visibility = finite(weather.visibility);
  const uv = finite(weather.uvIndex);
  const clouds = finite(weather.cloudCoverage);
  const dewPoint = finite(weather.dewPoint);
  const info: Partial<Record<InfoKey, string>> = {
    precipitation: showPrecipitation && rain !== undefined && rain > 0 ? t('controls.weather.rain', { value: Math.round(rain) }) : undefined,
    wind: showWind && wind !== undefined ? t('controls.weather.wind', { value: Math.round(Math.max(0, wind)), unit: weather.windSpeedUnit ?? 'km/h' }) : undefined,
    humidity: humidity !== undefined ? t('controls.weather.humidity', { value: Math.round(Math.max(0, humidity)) }) : undefined,
    pressure: pressure !== undefined ? t('controls.weather.pressure', { value: Math.round(Math.max(0, pressure)), unit: weather.pressureUnit ?? 'hPa' }) : undefined,
    visibility: visibility !== undefined ? t('controls.weather.visibility', { value: Math.max(0, visibility).toFixed(visibility < 10 ? 1 : 0), unit: weather.visibilityUnit ?? 'km' }) : undefined,
    uv_index: uv !== undefined ? t('controls.weather.uv', { value: Math.round(Math.max(0, uv)) }) : undefined,
    cloud_coverage: clouds !== undefined ? t('controls.weather.clouds', { value: Math.round(Math.max(0, clouds)) }) : undefined,
    dew_point: dewPoint !== undefined ? t('controls.weather.dewPoint', { value: weatherDegrees(dewPoint, unit) }) : undefined,
    condition: showCondition && condition.trim() ? condition : undefined,
    range: weatherMaxMin(weather, t, unit),
  };
  if (secondaryInfo !== 'auto' && info[secondaryInfo]) return info[secondaryInfo] as string;
  // On auto: the chance of rain when there is some ("Pioggia 0%" says nothing), else the day's range.
  return info.precipitation ?? (info.range as string);
}

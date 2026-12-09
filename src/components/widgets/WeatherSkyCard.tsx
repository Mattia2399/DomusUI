import React from 'react';
import { CloudOff } from 'lucide-react';
import type { DashboardStateShape } from '../../hooks/useDashboardState';
import type { WeatherForecastType, WeatherSecondaryInfo } from '../../types/dashboardModels';
import { useI18n } from '../../i18n/I18nProvider';
import { getWeatherConditionLabel } from '../../utils/weatherPresentation';
import { weatherDegrees, weatherMaxMin } from '../../utils/weatherSecondary';
import { isWeatherNight, weatherIconOf, weatherSkyOf } from '../../utils/weatherSky';
import './weatherSkyCard.css';

/*
 * The Meteo card of the Dashboard (saluto-scene-meteo.html, version B, 9/12): the colour of
 * the sky, as the panel it opens. Its size picks what it shows, by container queries:
 * Mini (82 high): the icon, the temperature and the sky; Standard: the temperature large
 * with the day's range; Larga (300 wide and more): the next five hours, or days, beside it.
 * Only what the entity gives: no forecast, no row of hours.
 */

type Weather = DashboardStateShape['weather'];

export type WeatherSkyCardProps = {
  weather: Weather;
  unit?: 'C' | 'F';
  forecastType?: WeatherForecastType;
  forecastDays?: number;
  /** Kept for the settings of the section; the card shows the range and the forecast. */
  secondaryInfo?: WeatherSecondaryInfo;
};

const SLOTS = 5;

export function WeatherSkyCard({ weather, unit = 'C', forecastType = 'daily', forecastDays = SLOTS }: WeatherSkyCardProps) {
  const { t, locale } = useI18n();
  const night = isWeatherNight(weather.sunrise, weather.sunset);

  if (!weather.available) {
    return (
      <div className="wx-card" data-sky="cloud" role="status">
        <span className="wx-card-head">
          <span className="wx-card-icon"><CloudOff size={21} strokeWidth={2} aria-hidden="true" /></span>
          <span className="wx-card-names">
            <span className="wx-card-name">{t('controls.weather.title')}</span>
            <span className="wx-card-sub">{weather.source === 'offline' ? t('controls.weather.unavailable') : t('controls.weather.notConfigured')}</span>
          </span>
        </span>
      </div>
    );
  }

  const Icon = weatherIconOf(weather.condition, night);
  const sky = getWeatherConditionLabel(weather.condition, t);
  const name = weather.location?.trim() || t('controls.weather.title');
  const temperature = `${weatherDegrees(weather.temperature, unit)}°`;
  const hourly = forecastType === 'hourly';
  const hourName = new Intl.DateTimeFormat(locale, { hour: 'numeric' });
  const dayName = new Intl.DateTimeFormat(locale, { weekday: 'short' });
  const slots = weather.forecast.slice(0, Math.max(1, Math.min(SLOTS, forecastDays)));
  const labelOf = (entry: Weather['forecast'][number], index: number) => {
    if (index === 0) return hourly ? t('controls.weather.now') : t('controls.weather.today');
    const date = entry.datetime ? new Date(entry.datetime) : null;
    if (date && Number.isFinite(date.getTime())) return (hourly ? hourName : dayName).format(date);
    return entry.label;
  };

  return (
    <div className="wx-card" data-sky={weatherSkyOf(weather.condition, night)}>
      <span className="wx-card-head">
        <span className="wx-card-icon"><Icon size={21} strokeWidth={2} aria-hidden="true" /></span>
        <span className="wx-card-names">
          <span className="wx-card-name">
            <span className="wx-card-mini-temp">{`${temperature} · `}</span>
            {name}
          </span>
          <span className="wx-card-sub">{sky}</span>
        </span>
      </span>
      <div className="wx-card-body">
        <span className="wx-card-now">
          <span className="wx-card-big">{temperature}</span>
          <span className="wx-card-sub">{weatherMaxMin(weather, t, unit)}</span>
        </span>
        {slots.length ? (
          <ol className="wx-card-slots" aria-label={hourly ? t('controls.weather.now') : t('controls.weather.today')}>
            {slots.map((entry, index) => {
              const SlotIcon = weatherIconOf(entry.condition, hourly ? entry.isDaytime === false : false);
              const chance = entry.precipitationProbability ?? entry.precipitation;
              return (
                <li key={`${entry.datetime ?? entry.label}-${index}`}>
                  <span className="wx-card-slot-name">{labelOf(entry, index)}</span>
                  <SlotIcon size={19} strokeWidth={2} aria-hidden="true" />
                  <span>{`${weatherDegrees(entry.high, unit)}°`}</span>
                  <em>{chance >= 20 ? `${Math.round(chance)}%` : ''}</em>
                </li>
              );
            })}
          </ol>
        ) : null}
      </div>
    </div>
  );
}

export default WeatherSkyCard;

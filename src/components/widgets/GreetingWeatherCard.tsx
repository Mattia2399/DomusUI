import React from 'react';
import { CloudOff } from 'lucide-react';
import type { DashboardStateShape } from '../../hooks/useDashboardState';
import type { WeatherSecondaryInfo } from '../../types/dashboardModels';
import { GreetingCard } from './GreetingCard';
import { useI18n } from '../../i18n/I18nProvider';
import { getWeatherConditionLabel } from '../../utils/weatherPresentation';
import { weatherDegrees, weatherSecondaryLabel } from '../../utils/weatherSecondary';
import { isWeatherNight, weatherIconOf, weatherToneOf } from '../../utils/weatherSky';
import './greetingWeather.css';

/*
 * The greeting with the weather beside it (saluto-scene-meteo.html, version A, 9/12): the
 * title and the line of the house on the left; on the right the icon of the sky and the
 * temperature, and under them one line (the chance of rain, or the day's range). Where the
 * section is wide the line starts with the sky in words. A touch opens the Meteo panel; the
 * days ahead are in the panel and in the Meteo card, not here.
 */

type GreetingWeatherCardProps = {
  state: DashboardStateShape;
  title?: string;
  subtitle?: string;
  titleAuto?: boolean;
  subtitleAuto?: boolean;
  compact?: boolean;
  showDate?: boolean;
  isEditMode?: boolean;
  onWeatherClick?: () => void;
  weatherUnit?: 'C' | 'F';
  weatherSecondaryInfo?: WeatherSecondaryInfo;
  weatherShowCondition?: boolean;
  weatherShowPrecipitation?: boolean;
  weatherShowWind?: boolean;
  weatherConditionOverride?: string;
};

export function GreetingWeatherCard({
  state,
  title,
  subtitle,
  titleAuto = true,
  subtitleAuto = true,
  compact = false,
  showDate = false,
  isEditMode = false,
  onWeatherClick,
  weatherUnit = 'C',
  weatherSecondaryInfo = 'auto',
  weatherShowCondition = true,
  weatherShowPrecipitation = true,
  weatherShowWind = true,
  weatherConditionOverride,
}: GreetingWeatherCardProps) {
  const { t } = useI18n();
  const { weather } = state;
  const condition = weatherConditionOverride ?? weather.condition;
  const night = isWeatherNight(weather.sunrise, weather.sunset);
  const Icon = weatherIconOf(condition, night);
  const line = weatherSecondaryLabel(weather, t, {
    secondaryInfo: weatherSecondaryInfo,
    unit: weatherUnit,
    showCondition: weatherShowCondition,
    showPrecipitation: weatherShowPrecipitation,
    showWind: weatherShowWind,
    condition,
  });
  const sky = weatherShowCondition ? getWeatherConditionLabel(condition, t) : '';

  return (
    <div className="greeting-weather">
      <div className="greeting-weather-hello">
        <GreetingCard
          state={state}
          title={title}
          subtitle={subtitle}
          titleAuto={titleAuto}
          subtitleAuto={subtitleAuto}
          compact={compact}
          showDate={showDate}
        />
      </div>
      <button
        type="button"
        className="greeting-weather-now widget-action"
        onClick={isEditMode ? undefined : onWeatherClick}
        aria-label={t('home.weather.open')}
        tabIndex={isEditMode ? -1 : undefined}
      >
        {weather.available ? (
          <>
            <span className="greeting-weather-temp">
              <Icon className="greeting-weather-icon" data-tone={weatherToneOf(condition, night)} size={26} strokeWidth={2} aria-hidden="true" />
              {`${weatherDegrees(weather.temperature, weatherUnit)}°`}
            </span>
            <span className="greeting-weather-line">
              {sky && sky !== line ? <span className="greeting-weather-sky">{`${sky} · `}</span> : null}
              {line}
            </span>
          </>
        ) : (
          <span className="greeting-weather-line">
            <CloudOff size={16} strokeWidth={2} aria-hidden="true" />
            {weather.source === 'offline' ? t('controls.weather.unavailable') : t('controls.weather.notConfigured')}
          </span>
        )}
      </button>
    </div>
  );
}

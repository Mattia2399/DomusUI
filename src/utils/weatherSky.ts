import { Cloud, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, Moon, Sun, Wind, type LucideIcon } from 'lucide-react';
import { getWeatherBackdrop } from './weatherPresentation';

/*
 * The sky of the weather and its icon, one place for the panel and the cards of the
 * Dashboard: the colours of each sky are the --wx-sky-* tokens of glassTokens.css.
 */

export type WeatherSky = 'day' | 'cloud' | 'rain' | 'night' | 'storm' | 'snow';

export function weatherSkyOf(condition: string, isNight = false): WeatherSky {
  const backdrop = getWeatherBackdrop(condition);
  if (backdrop === 'rainy') return 'rain';
  if (backdrop === 'storm') return 'storm';
  if (backdrop === 'snowy') return 'snow';
  if (backdrop === 'night' || isNight) return 'night';
  return backdrop === 'sunny' || backdrop === 'partly-cloudy' ? 'day' : 'cloud';
}

export function weatherIconOf(condition: string, isNight = false): LucideIcon {
  const key = condition.trim().toLowerCase();
  if (key === 'clear-night') return Moon;
  if (key === 'sunny') return isNight ? Moon : Sun;
  if (key === 'partlycloudy') return isNight ? CloudMoon : CloudSun;
  if (key === 'fog') return CloudFog;
  if (key === 'windy' || key === 'windy-variant') return Wind;
  const backdrop = getWeatherBackdrop(condition);
  if (backdrop === 'rainy') return CloudRain;
  if (backdrop === 'storm') return CloudLightning;
  if (backdrop === 'snowy') return CloudSnow;
  return Cloud;
}

/** What colours the icon on a plain card: the sun, the rain, or the grey of the clouds. */
export function weatherToneOf(condition: string, isNight = false): 'sun' | 'rain' | 'cloud' {
  const key = condition.trim().toLowerCase();
  if (!isNight && (key === 'sunny' || key === 'partlycloudy')) return 'sun';
  const backdrop = getWeatherBackdrop(condition);
  return backdrop === 'rainy' || backdrop === 'storm' ? 'rain' : 'cloud';
}

function minutesOfDay(value: string | number | undefined) {
  if (value === undefined || value === null || value === '') return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.getHours() * 60 + date.getMinutes() : null;
}

/**
 * The sun is down: the hour is before sunrise or after sunset. Home Assistant gives the
 * next ones, which fall at about the same time of day as today's.
 */
export function isWeatherNight(sunrise: string | number | undefined, sunset: string | number | undefined, now = new Date()) {
  const rise = minutesOfDay(sunrise);
  const set = minutesOfDay(sunset);
  if (rise === null || set === null) return false;
  const minute = now.getHours() * 60 + now.getMinutes();
  return minute < rise || minute >= set;
}

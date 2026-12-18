import type { DashboardSection, SectionKind } from '../../types/dashboardModels';

const WEATHER_DEFAULTS: Partial<DashboardSection> = {
  weatherLayout: 'auto',
  weatherUnit: 'C',
  weatherShowCondition: true,
  weatherShowPrecipitation: true,
  weatherShowWind: true,
  weatherForecastType: 'daily',
  weatherForecastDays: 4,
  weatherForecastDensity: 'comfortable',
  weatherSecondaryInfo: 'auto',
};

/**
 * The settings a section is born with when it is added from "Aggiungi" (moved out of MainBoard,
 * 16/12). A group is born with the name given by the caller, in the language of the app.
 */
export function sectionDefaults(kind: SectionKind, names: Readonly<{ group: string }>): Partial<DashboardSection> {
  switch (kind) {
    case 'greeting':
      return { showWeather: true, ...WEATHER_DEFAULTS };
    case 'weather':
      return { ...WEATHER_DEFAULTS };
    case 'scenes':
      return { scenes: ['music', 'going-out', 'night', 'movie'], title: 'Scenari' };
    case 'group':
      return { title: names.group };
    default:
      return {};



  }
}

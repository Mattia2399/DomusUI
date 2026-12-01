import type { AmbientRequest } from '../../../theme/ambient/ambientModel';
import type { TodayHeroState } from './irrigationTodayModel';

/*
 * The glows of Irrigazione (Dynamic background): the state of the photo of Oggi is the colour of the
 * whole page, as the shield of Security. Here and not in ambientModel, so that it loads with the page
 * and not with the Dashboard (Home-*.js budget).
 */
const IRRIGATION_GLOWS: Record<TodayHeroState, AmbientRequest> = {
  // Green of the garden and water: the lights the page had of its own, now those of the whole app.
  active: { a: '#34C7A5', b: '#64D2FF', intensity: 'base', pulse: false },
  ready: { a: '#34C7A5', b: '#A3D94A', intensity: 'base', pulse: false },
  stopped: { a: '#34C7A5', b: '#A3D94A', intensity: 'subtle', pulse: false },
  // Violet is kept for rain (DESIGN.md §4).
  rain: { a: '#5E5CE6', b: '#64D2FF', intensity: 'base', pulse: false },
  // Red without breathing: only an alarm that sounds breathes.
  fault: { a: '#FF453A', b: '#FF9F0A', intensity: 'base', pulse: false },
  offline: { a: '#3A3F4B', b: '#34C7A5', intensity: 'subtle', pulse: false },
  loading: { a: '#34C7A5', b: '#A3D94A', intensity: 'subtle', pulse: false },
  unavailable: { a: '#3A3F4B', b: '#34C7A5', intensity: 'subtle', pulse: false },
};

export function resolveIrrigationAmbient(state: TodayHeroState): AmbientRequest {
  return IRRIGATION_GLOWS[state] ?? IRRIGATION_GLOWS.ready;
}

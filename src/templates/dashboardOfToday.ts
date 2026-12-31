import type { DashboardRuntimeMode } from '../security/dashboardAccess';
import type { MockEntityStateMap } from '../types/ha';
import type { Widget } from '../types/dashboardModels';
import {
  GRID_ENGINE_2_LAYOUT_ENGINE,
  type DashboardLayoutConfiguration,
} from '../services/dashboardConfigurationRepository';
import { DASHBOARD_LAYOUT_STORAGE_VERSION } from '../services/dashboardStorage';
import { resolveGridV2EntityCapability } from '../components/widgets/cardCapabilityRegistry';
import { createStarterDashboardTemplate } from './starterDashboardTemplate';

/*
 * The Dashboard of today: the Grid Engine 2 arrangement with the v2 sizes. It is the only Dashboard there
 * is (point 22, 09/12/2026): the first setup, "Ripristina" and a Dashboard saved with the old grid all start
 * from here. A Dashboard saved by 1.6.0 or before keeps its cards: only their places and sizes change.
 */

/** Whether a saved Dashboard is already of today: the new arrangement and the new sizes. */
export function isDashboardOfToday(dashboard: Pick<DashboardLayoutConfiguration, 'layoutEngine' | 'gridMetricsVersion'>) {
  return dashboard.layoutEngine === GRID_ENGINE_2_LAYOUT_ENGINE && dashboard.gridMetricsVersion === 'v2';
}

/** What each card can do, from its entity: the new sizes of a card depend on it (gridV2Conversion). */
export function gridV2CapabilityIn(states: MockEntityStateMap) {
  return (widget: Widget) => {
    const entity = states[widget.entityId];
    return resolveGridV2EntityCapability({
      kind: widget.kind,
      entityId: widget.entityId,
      state: entity?.state,
      rawAttributes: entity?.rawAttributes,
      entity,
    });
  };
}

/** A layout made with the old sizes (a template) in the arrangement and sizes of today. */
export async function toDashboardOfToday(
  dashboard: DashboardLayoutConfiguration,
  states: MockEntityStateMap,
): Promise<DashboardLayoutConfiguration> {
  const [{ createGridEngine2HomeConfiguration }, { createGridV2DashboardConfiguration }] = await Promise.all([
    import('../components/dashboard/gridEngine2/gridEngine2Activation'),
    import('../components/dashboard/gridEngine2/gridV2Conversion'),
  ]);
  // Already in the new arrangement, with the old sizes: the order chosen there is the one to keep.
  const arranged = dashboard.layoutEngine === GRID_ENGINE_2_LAYOUT_ENGINE ? dashboard : createGridEngine2HomeConfiguration(dashboard);
  return createGridV2DashboardConfiguration(arranged, gridV2CapabilityIn(states));
}

/**
 * A Dashboard of the old grid, brought to today with all its cards. Only one whose places cannot be read starts
 * again from the recommended one; what was saved stays in the versions either way.
 */
export async function bringDashboardToToday(dashboard: DashboardLayoutConfiguration, states: MockEntityStateMap) {
  if (dashboard.sections.length === 0 && dashboard.widgets.length === 0) return { dashboard: emptyDashboardOfToday(), kept: true };
  try {
    return { dashboard: await toDashboardOfToday(dashboard, states), kept: true };
  } catch (error) {
    console.warn('[DomusUI:dashboard] the old Dashboard cannot be converted', error);
    return { dashboard: await createDashboardOfToday('real', states), kept: false };
  }
}

/** An empty Dashboard of today (the choice "Inizia da zero"). */
export function emptyDashboardOfToday(): DashboardLayoutConfiguration {
  return {
    storageVersion: DASHBOARD_LAYOUT_STORAGE_VERSION,
    sections: [],
    widgets: [],
    widgetTypeLayoutOverrides: {},
    responsiveLayouts: {},
    widgetLayoutOverrides: {},
    layoutEngine: GRID_ENGINE_2_LAYOUT_ENGINE,
    gridMetricsVersion: 'v2',
  };
}

/** The recommended Dashboard for this home, made of its devices. */
export function createDashboardOfToday(
  runtimeMode: DashboardRuntimeMode,
  states: MockEntityStateMap,
): Promise<DashboardLayoutConfiguration> {
  const template = createStarterDashboardTemplate(runtimeMode, states);
  return toDashboardOfToday({
    storageVersion: DASHBOARD_LAYOUT_STORAGE_VERSION,
    sections: template.sections,
    widgets: template.widgets,
    widgetTypeLayoutOverrides: {},
    responsiveLayouts: template.responsiveLayouts,
    widgetLayoutOverrides: {},
  }, states);
}

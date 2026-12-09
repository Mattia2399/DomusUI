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
 * from here. The old Dashboards were public for a short time; the owner agreed they start over.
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
  return createGridV2DashboardConfiguration(createGridEngine2HomeConfiguration(dashboard), gridV2CapabilityIn(states));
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

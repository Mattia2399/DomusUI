import type { DashboardSection } from '../types/dashboardModels';
/** Restore exactly the three retired kinds, without changing other sections. */
export const restoreRetiredDashboardSection = (section: DashboardSection): DashboardSection =>
  section && ['stack-vertical', 'stack-horizontal', 'stack-grid'].includes(section.kind)
    ? { ...section, kind: 'group' }
    : section;

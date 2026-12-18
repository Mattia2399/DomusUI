import { restoreRetiredDashboardSection } from './retiredDashboardSection';
import type { DashboardSection } from '../types/dashboardModels';

/**
 * Read old containers as Groups without writing storage or changing geometry.
 * IDs, member links, names, per-device layouts and archived settings stay intact.
 * A later, explicit Dashboard save persists the current kind through the normal
 * revision/backup flow. This is not a Grid Engine coordinate migration.
 */
export function restoreRetiredDashboardContainers<T extends { sections: DashboardSection[] }>(dashboard: T): T {
  let changed = false;
  const sections = dashboard.sections.map((section) => {
    const restored = restoreRetiredDashboardSection(section);
    changed ||= restored !== section;
    return restored;
  });
  return changed ? { ...dashboard, sections } : dashboard;
}

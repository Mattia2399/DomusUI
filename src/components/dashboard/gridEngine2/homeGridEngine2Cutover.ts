import {
  GRID_ENGINE_2_LAYOUT_ENGINE,
  type DashboardLayoutConfiguration,
} from '../../../services/dashboardConfigurationRepository';
import type { DashboardSection, GridItem, Widget } from '../../../types/dashboardModels';
import {
  DASHBOARD_GRID_BREAKPOINT_ORDER,
  type DashboardGridBreakpoint,
  type WidgetTypeBreakpointLayoutOverride,
} from '../../../types/widgetTypeLayout';
import { GRID_ENGINE_COLS } from '../DashboardGrid';
import { solveLayout } from './solveLayout';
import {
  GRID_V2_WIDTH_CLASS_COLS,
  gridV2FormatSpan,
  resolveGridV2DefaultFormat,
  type GridV2EntityCapability,
} from '../../widgets/cardCapabilityRegistry';

export const STACK_KINDS = new Set<DashboardSection['kind']>([
  'stack-vertical',
  'stack-horizontal',
  'stack-grid',
]);

export class GridEngine2CutoverError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GridEngine2CutoverError';
  }
}

export function packInReadingOrder(
  items: readonly Readonly<{ i: string; w: number; h: number }>[],
  cols: number,
): GridItem[] {
  let x = 0;
  let y = 0;
  let rowHeight = 0;
  const placed = items.map((source) => {
    const w = Math.min(cols, Math.max(1, Math.round(source.w)));
    const h = Math.max(1, Math.round(source.h));
    if (x > 0 && x + w > cols) {
      x = 0;
      y += rowHeight;
      rowHeight = 0;
    }
    const item = { i: source.i, x, y, w, h };
    x += w;
    rowHeight = Math.max(rowHeight, h);
    if (x >= cols) {
      x = 0;
      y += rowHeight;
      rowHeight = 0;
    }
    return item;
  });
  return solveLayout({
    items: placed,
    cols,
    mode: 'manual',
    intent: { type: 'NORMALIZE' },
  });
}

export function assertInventory(dashboard: DashboardLayoutConfiguration) {
  const seen = new Set<string>();
  const stackIds = new Set(dashboard.sections
    .filter((section) => section.kind === 'group' || STACK_KINDS.has(section.kind))
    .map((section) => section.id));
  for (const id of [
    ...dashboard.sections.map((section) => section.id),
    ...dashboard.widgets.map((widget) => widget.id),
  ]) {
    if (!id || seen.has(id)) {
      throw new GridEngine2CutoverError(`Inventario non valido: ID mancante o duplicato (${id || 'vuoto'}).`);
    }
    seen.add(id);
  }
  for (const widget of dashboard.widgets) {
    if (widget.parentSectionId && !stackIds.has(widget.parentSectionId)) {
      throw new GridEngine2CutoverError(
        `Inventario non valido: ${widget.id} appartiene allo Stack inesistente ${widget.parentSectionId}.`,
      );
    }
  }
}

export function isGridEngine2Home(dashboard: Pick<DashboardLayoutConfiguration, 'layoutEngine'>) {
  return dashboard.layoutEngine === GRID_ENGINE_2_LAYOUT_ENGINE;
}

export function widgetV2Override(
  widget: Widget,
  span: Readonly<{ w: number; h: number }>,
  capability: GridV2EntityCapability,
  current?: WidgetTypeBreakpointLayoutOverride,
): WidgetTypeBreakpointLayoutOverride {
  if (widget.kind !== 'light') return { w: span.w, h: span.h };
  const autoExpand = capability !== 'light-on-off' && (current?.autoExpand ?? true);
  if (!autoExpand || span.h >= 3) {
    return { w: span.w, h: span.h, hOff: span.h, hOn: span.h, autoExpand: false };
  }
  return { w: span.w, hOff: 2, hOn: 3, autoExpand: true };
}

/**
 * The v2 span of the sections with a size of their own (saluto-scene-meteo.html, 9/12):
 * the greeting holds its title and the weather on one line, 82 px on the phone and 128
 * where the title is larger; the Meteo card is born Larga (W, 174 high); the scenes are
 * one strip of 82; a group is a U×2 tile. Other sections: null, their span comes from their own layout.
 */
export function gridV2SectionSpan(
  section: Pick<DashboardSection, 'kind'>,
  breakpoint: DashboardGridBreakpoint,
): { w: number; h: number } | null {
  const cols = GRID_ENGINE_COLS[breakpoint];
  const matrix = GRID_V2_WIDTH_CLASS_COLS[breakpoint];
  if (section.kind === 'greeting') return { w: cols, h: breakpoint === 'xs' ? 2 : 3 };
  if (section.kind === 'weather') return { w: Math.min(cols, matrix.W), h: 4 };
  if (section.kind === 'scenes') return { w: Math.min(cols, matrix.X), h: 2 };
  // A group of cards is one U×2 tile: it opens where it is (gruppi-card.html, roadmap 44).
  if (section.kind === 'group') return { w: Math.min(cols, matrix.U), h: 2 };
  return null;
}

/** The three sizes of the Meteo card (saluto-scene-meteo.html, B): Mini, Standard, Larga. */
export type GridV2WeatherSize = 'mini' | 'standard' | 'large';
export const GRID_V2_WEATHER_SIZES: readonly GridV2WeatherSize[] = ['mini', 'standard', 'large'];

export function gridV2WeatherSizeSpan(size: GridV2WeatherSize, breakpoint: DashboardGridBreakpoint) {
  const cols = GRID_ENGINE_COLS[breakpoint];
  const matrix = GRID_V2_WIDTH_CLASS_COLS[breakpoint];
  if (size === 'large') return { w: Math.min(cols, matrix.W), h: 4 };
  return { w: Math.min(cols, matrix.U), h: size === 'mini' ? 2 : 4 };
}

/** The size a Meteo card has in a layout, or null when it was stretched to another. */
export function gridV2WeatherSizeOf(item: Pick<GridItem, 'w' | 'h'>, breakpoint: DashboardGridBreakpoint) {
  return GRID_V2_WEATHER_SIZES.find((size) => {
    const span = gridV2WeatherSizeSpan(size, breakpoint);
    return span.w === item.w && span.h === item.h;
  }) ?? null;
}

/**
 * One root item at a new span, anchored at its top left: what it now covers moves down
 * (solver RESIZE). The layout stays as it was when the solver refuses.
 */
export function resizeGridV2RootItem(
  layout: readonly GridItem[],
  id: string,
  span: { w: number; h: number },
  breakpoint: DashboardGridBreakpoint,
): GridItem[] {
  const cols = GRID_ENGINE_COLS[breakpoint];
  const current = layout.find((item) => item.i === id);
  if (!current) return layout.map((item) => ({ ...item }));
  const x = Math.min(current.x, Math.max(0, cols - span.w));
  const moved = layout.map((item) => (item.i === id ? { ...item, x } : { ...item }));
  try {
    return solveLayout({
      items: moved,
      cols,
      mode: 'manual',
      intent: { type: 'RESIZE', id, w: span.w, h: span.h, anchor: 'top-left' },
    });
  } catch {
    return layout.map((item) => ({ ...item }));
  }
}

/**
 * A section added to a v2 Home: at the bottom of every breakpoint already laid out, with
 * its v2 span, so it does not arrive with the size of the old grid.
 */
export function appendGridV2SectionToRoot(
  root: Partial<Record<DashboardGridBreakpoint, GridItem[]>> | undefined,
  section: Pick<DashboardSection, 'id' | 'kind'>,
): Partial<Record<DashboardGridBreakpoint, GridItem[]>> | undefined {
  if (!root) return root;
  const next = { ...root };
  DASHBOARD_GRID_BREAKPOINT_ORDER.forEach((breakpoint) => {
    const existing = root[breakpoint];
    const span = gridV2SectionSpan(section, breakpoint);
    if (!existing || !span || existing.some((item) => item.i === section.id)) return;
    const bottom = existing.reduce((max, item) => Math.max(max, item.y + item.h), 0);
    next[breakpoint] = [...existing.map((item) => ({ ...item })), { i: section.id, x: 0, y: bottom, ...span }];
  });
  return next;
}

/**
 * A card added to a v2 Home goes at the bottom of every breakpoint that already has its own
 * arrangement, at its new span (hOff for a light), as appendGridV2SectionToRoot does for a
 * section. Without it an arrangement touched in this edit (Compatta, a move) misses the card and
 * the save check refuses it (ROOT_ID_MISMATCH).
 */
export function appendGridV2WidgetToRoot(
  root: Partial<Record<DashboardGridBreakpoint, GridItem[]>> | undefined,
  widgetId: string,
  overrides: Partial<Record<DashboardGridBreakpoint, WidgetTypeBreakpointLayoutOverride>>,
): Partial<Record<DashboardGridBreakpoint, GridItem[]>> | undefined {
  if (!root) return root;
  const next = { ...root };
  DASHBOARD_GRID_BREAKPOINT_ORDER.forEach((breakpoint) => {
    const existing = root[breakpoint];
    const override = overrides[breakpoint];
    const h = override?.hOff ?? override?.h;
    if (!existing || !override?.w || !h || existing.some((item) => item.i === widgetId)) return;
    const w = Math.max(1, Math.min(override.w, GRID_ENGINE_COLS[breakpoint]));
    const bottom = existing.reduce((max, item) => Math.max(max, item.y + item.h), 0);
    next[breakpoint] = [...existing.map((item) => ({ ...item })), { i: widgetId, x: 0, y: bottom, w, h }];
  });
  return next;
}

/**
 * The per-breakpoint layout of a card added to a v2 Home: its default format
 * (§2) in every breakpoint.
 */
export function createGridV2NewWidgetOverrides(input: Readonly<{
  widget: Widget;
  entityCapability?: GridV2EntityCapability;
}>): Partial<Record<DashboardGridBreakpoint, WidgetTypeBreakpointLayoutOverride>> {
  const capability = input.entityCapability ?? 'default';
  const format = resolveGridV2DefaultFormat(input.widget.kind, capability);
  return Object.fromEntries(DASHBOARD_GRID_BREAKPOINT_ORDER.map((breakpoint) => {
    const span = gridV2FormatSpan(
      breakpoint === 'xs' && format === 'X×4' ? 'W×4' : format,
      breakpoint,
    );
    const fitted = { w: Math.max(1, Math.min(span.w, GRID_ENGINE_COLS[breakpoint])), h: span.h };
    return [breakpoint, widgetV2Override(input.widget, fitted, capability)];
  }));
}

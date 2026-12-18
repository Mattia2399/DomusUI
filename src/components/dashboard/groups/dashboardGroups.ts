import type { DashboardSection, GridItem, SceneKey, Widget } from '../../../types/dashboardModels';
import {
  DASHBOARD_GRID_BREAKPOINT_ORDER,
  type DashboardBreakpointLayouts,
  type DashboardGridBreakpoint,
  type WidgetTypeBreakpointLayoutOverride,
} from '../../../types/widgetTypeLayout';

/*
 * The groups of cards of the Dashboard (docs/design/gruppi/gruppi-card.html, roadmap 44, 16/12):
 * a section of kind "group" holds cards, as the old Stacks did, through `parentSectionId`. On the
 * Dashboard the group is one U×2 tile; opened, it grows from its place to two columns with the
 * cards at their own sizes. Here only what can be said without React: who is inside, in what
 * order, at what size, and the moves in and out. The hook in useDashboardGroups.ts applies them.
 */

export function isGroupSection(section: Pick<DashboardSection, 'kind'> | null | undefined): boolean {
  return section?.kind === 'group';
}

/** The cards of a group, in their order (the row they hold inside it). */
export function groupMembers(widgets: readonly Widget[], groupId: string): Widget[] {
  return widgets
    .map((widget, index) => ({ widget, index }))
    .filter(({ widget }) => widget.parentSectionId === groupId)
    .sort((left, right) =>
      (left.widget.layout.y - right.widget.layout.y)
      || (left.widget.layout.x - right.widget.layout.x)
      || (left.index - right.index))
    .map(({ widget }) => widget);
}

/** The cards that could go into a group: those on the Dashboard itself. */
export function groupCandidates(widgets: readonly Widget[]): Widget[] {
  return widgets.filter((widget) => !widget.parentSectionId);
}

export type GroupMemberSpan = Readonly<{ w: 1 | 2; h: number }>;

/**
 * The size of a card inside an opened group: its size on the phone, where the group has the same
 * two columns. A light that grows when it is on keeps doing so.
 */
export function groupMemberSpan(
  widget: Pick<Widget, 'isOn'>,
  phone: WidgetTypeBreakpointLayoutOverride | undefined,
): GroupMemberSpan {
  const w = (phone?.w ?? 1) >= 2 ? 2 : 1;
  const h = phone?.autoExpand
    ? (widget.isOn ? phone.hOn : phone.hOff) ?? phone.h ?? 2
    : phone?.h ?? phone?.hOff ?? 2;
  return { w, h: Math.max(2, Math.round(h)) };
}

export type GroupSummary = Readonly<{ total: number; lights: number; lightsOn: number }>;

export function groupSummary(members: readonly Pick<Widget, 'kind' | 'isOn'>[]): GroupSummary {
  const lights = members.filter((member) => member.kind === 'light');
  return { total: members.length, lights: lights.length, lightsOn: lights.filter((light) => light.isOn).length };
}

/** The members renumbered in the given order: the row is the order. */
function renumber(widgets: readonly Widget[], groupId: string, order: readonly string[]): Widget[] {
  const rank = new Map(order.map((id, index) => [id, index] as const));
  return widgets.map((widget) => {
    if (widget.parentSectionId !== groupId) return widget;
    const y = rank.get(widget.id);
    if (y === undefined || (widget.layout.x === 0 && widget.layout.y === y)) return widget;
    return { ...widget, layout: { ...widget.layout, x: 0, y } };
  });
}

/** The cards of a group in a new order (dragged in the editor). */
export function orderGroup(widgets: readonly Widget[], groupId: string, ids: readonly string[]): Widget[] {
  const inside = groupMembers(widgets, groupId).map((widget) => widget.id);
  const order = [...ids.filter((id) => inside.includes(id)), ...inside.filter((id) => !ids.includes(id))];
  return renumber(widgets, groupId, order);
}

/** Cards of the Dashboard go into a group, after those already there. */
export function putIntoGroup(widgets: readonly Widget[], groupId: string, ids: readonly string[]): Widget[] {
  const moving = new Set(ids.filter((id) => widgets.some((widget) => widget.id === id && !widget.parentSectionId)));
  if (moving.size === 0) return [...widgets];
  const order = [...groupMembers(widgets, groupId).map((widget) => widget.id), ...ids.filter((id) => moving.has(id))];
  const next = widgets.map((widget) =>
    moving.has(widget.id)
      ? { ...widget, parentSectionId: groupId, placementPolicy: 'manual' as const, layout: { ...widget.layout, i: widget.id } }
      : widget);
  return renumber(next, groupId, order);
}

/** A card leaves its group and goes back on the Dashboard. */
export function takeOutOfGroup(widgets: readonly Widget[], id: string): Widget[] {
  const card = widgets.find((widget) => widget.id === id);
  const groupId = card?.parentSectionId;
  if (!card || !groupId) return [...widgets];
  const next = widgets.map((widget) => (widget.id === id ? { ...widget, parentSectionId: undefined } : widget));
  return renumber(next, groupId, groupMembers(next, groupId).map((widget) => widget.id));
}

/** A card moves up (-1) or down (+1) inside its group. */
export function moveInGroup(widgets: readonly Widget[], id: string, delta: -1 | 1): Widget[] {
  const groupId = widgets.find((widget) => widget.id === id)?.parentSectionId;
  if (!groupId) return [...widgets];
  const order = groupMembers(widgets, groupId).map((widget) => widget.id);
  const from = order.indexOf(id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= order.length) return [...widgets];
  [order[from], order[to]] = [order[to], order[from]];
  return renumber(widgets, groupId, order);
}

/** The arrangements of the Dashboard without some pieces (cards gone into a group, a group dissolved). */
export function withoutRootItems(
  root: DashboardBreakpointLayouts | undefined,
  ids: readonly string[],
): DashboardBreakpointLayouts | undefined {
  if (!root || ids.length === 0) return root;
  const gone = new Set(ids);
  const next: DashboardBreakpointLayouts = {};
  (Object.keys(root) as (keyof DashboardBreakpointLayouts)[]).forEach((breakpoint) => {
    const layout = root[breakpoint];
    if (layout) next[breakpoint] = layout.filter((item: GridItem) => !gone.has(item.i));
  });
  return next;
}

/**
 * "Raggruppa" (raggruppa.html): the group takes the place of the first card chosen, in every
 * arrangement of the Dashboard, and the cards chosen leave it. Where the first card is not arranged
 * the group goes at the bottom.
 */
export function placeGroupInRoot(
  root: DashboardBreakpointLayouts | undefined,
  groupId: string,
  ids: readonly string[],
  spanOf: (breakpoint: DashboardGridBreakpoint) => { w: number; h: number } | null,
  colsOf: (breakpoint: DashboardGridBreakpoint) => number,
): DashboardBreakpointLayouts | undefined {
  if (!root) return root;
  const chosen = new Set(ids);
  const next: DashboardBreakpointLayouts = { ...root };
  DASHBOARD_GRID_BREAKPOINT_ORDER.forEach((breakpoint) => {
    const layout = root[breakpoint];
    const span = spanOf(breakpoint);
    if (!layout || !span) return;
    const anchorId = ids.find((id) => layout.some((item) => item.i === id));
    const anchor = layout.find((item) => item.i === anchorId);
    const rest = layout.filter((item) => !chosen.has(item.i) && item.i !== groupId).map((item) => ({ ...item }));
    const bottom = rest.reduce((max, item) => Math.max(max, item.y + item.h), 0);
    const x = anchor ? Math.max(0, Math.min(anchor.x, colsOf(breakpoint) - span.w)) : 0;
    const placed = [...rest, { i: groupId, x, y: anchor ? anchor.y : bottom, ...span }];
    // The rows the chosen cards leave empty close up, so that no hole stays where they were.
    const freed = new Set<number>();
    layout.filter((item) => chosen.has(item.i)).forEach((item) => {
      for (let row = item.y; row < item.y + item.h; row += 1) freed.add(row);
    });
    const empty = [...freed]
      .filter((row) => !placed.some((item) => row >= item.y && row < item.y + item.h))
      .sort((left, right) => left - right);
    next[breakpoint] = empty.length === 0 ? placed : placed.map((item) => ({
      ...item,
      y: item.y - empty.filter((row) => row < item.y).length,
    }));
  });
  return next;
}

/** The room the chosen cards share, to name the group; none when they are in different rooms. */
export function commonRoomName(
  entityIds: readonly string[],
  roomOf: (entityId: string) => string | null | undefined,
): string | null {
  const rooms = new Set(entityIds.map((entityId) => roomOf(entityId) ?? null));
  if (rooms.size !== 1) return null;
  const [room] = [...rooms];
  return room?.trim() || null;
}

/* ---- What the group says and the one action beside its X (gruppi-funzioni.html, 16/12) ---- */

/** What can be on: a light, a plug, a fan, a player, a humidifier, a climate that runs. */
const SWITCHABLE = new Set<Widget['kind']>(['light', 'switch', 'fan', 'media', 'humidifier', 'climate']);

export type GroupActionKind = 'brightness' | 'allOff' | 'scene';

/** The actions a group can have beside its X, by what it holds; a scene needs a Scenes section. */
export function groupActionsFor(members: readonly Pick<Widget, 'kind'>[], hasScenes: boolean): GroupActionKind[] {
  const actions: GroupActionKind[] = [];
  if (members.some((member) => member.kind === 'light')) actions.push('brightness');
  if (members.some((member) => SWITCHABLE.has(member.kind))) actions.push('allOff');
  if (hasScenes) actions.push('scene');
  return actions;
}

/** The action the settings suggest: the brightness with lights, else turning all off, else none. */
export function suggestedGroupAction(members: readonly Pick<Widget, 'kind'>[]): GroupActionKind | null {
  return groupActionsFor(members, false)[0] ?? null;
}

/** The action shown beside the X: the one chosen, while the group still allows it. */
export function shownGroupAction(
  section: Pick<DashboardSection, 'groupAction' | 'groupScene'>,
  members: readonly Pick<Widget, 'kind'>[],
  sceneFound: boolean,
): GroupActionKind | null {
  const chosen = section.groupAction;
  if (!chosen || chosen === 'none') return null;
  if (chosen === 'scene') return sceneFound ? 'scene' : null;
  return groupActionsFor(members, false).includes(chosen) ? chosen : null;
}

type StateOf = (member: Widget) => Readonly<{
  state?: string;
  brightness?: number;
  numericValue?: number;
  currentValue?: number;
  unit?: string;
  rawAttributes?: Record<string, unknown>;
}> | undefined;

/** The brightness of the lights on, on average, 1–100; null with none on. */
export function groupBrightness(members: readonly Widget[], stateOf: StateOf): number | null {
  const levels = members
    .filter((member) => member.kind === 'light' && member.isOn)
    .map((member) => stateOf(member)?.brightness ?? member.value)
    .filter((level): level is number => typeof level === 'number' && Number.isFinite(level) && level > 0);
  if (levels.length === 0) return null;
  return Math.max(1, Math.min(100, Math.round(levels.reduce((sum, level) => sum + level, 0) / levels.length)));
}

/** How many of the group are on, out of those that can be. */
export function groupActive(members: readonly Pick<Widget, 'kind' | 'isOn'>[]): Readonly<{ on: number; switchable: number }> {
  const switchable = members.filter((member) => SWITCHABLE.has(member.kind));
  return { on: switchable.filter((member) => member.isOn).length, switchable: switchable.length };
}

/** The temperature of the group: the climate's, else a temperature sensor's. */
export function groupTemperature(members: readonly Widget[], stateOf: StateOf): number | null {
  for (const member of members) {
    if (member.kind !== 'climate') continue;
    const current = stateOf(member)?.currentValue ?? toNumber(stateOf(member)?.rawAttributes?.current_temperature);
    if (current !== null && current !== undefined && Number.isFinite(current)) return current;
  }
  for (const member of members) {
    if (member.kind !== 'sensor') continue;
    const state = stateOf(member);
    const unit = state?.unit ?? member.unit ?? '';
    const deviceClass = state?.rawAttributes?.device_class;
    if (deviceClass !== 'temperature' && !/°/.test(unit)) continue;
    const value = state?.numericValue ?? member.value;
    if (typeof value === 'number' && Number.isFinite(value)) return value;
  }
  return null;
}

export type GroupAlert = Readonly<
  | { kind: 'unavailable'; name: string }
  | { kind: 'open'; name: string; opening: 'window' | 'door' | 'other' }
  | { kind: 'battery'; name: string }
>;

/** What the closed group has to say, in this order: a card that does not answer, something open, a low battery. */
export function groupAlert(members: readonly Widget[], stateOf: StateOf): GroupAlert | null {
  const named = (member: Widget) => member.title?.trim() || member.entityId;
  const unavailable = members.find((member) => {
    const state = stateOf(member)?.state;
    return state === 'unavailable';
  });
  if (unavailable) return { kind: 'unavailable', name: named(unavailable) };
  const open = members.find((member) => {
    if (member.kind !== 'sensor' || !member.entityId.startsWith('binary_sensor.')) return false;
    const state = stateOf(member);
    return state?.state === 'on' && OPENINGS.has(String(state.rawAttributes?.device_class ?? ''));
  });
  if (open) {
    const deviceClass = String(stateOf(open)?.rawAttributes?.device_class ?? '');
    const opening = deviceClass === 'window' ? 'window' : deviceClass === 'door' || deviceClass === 'garage_door' ? 'door' : 'other';
    return { kind: 'open', name: named(open), opening };
  }
  const low = members.find((member) => {
    const level = toNumber(stateOf(member)?.rawAttributes?.battery_level ?? stateOf(member)?.rawAttributes?.battery);
    return level !== null && level < 20;
  });
  return low ? { kind: 'battery', name: named(low) } : null;
}

const OPENINGS = new Set(['window', 'door', 'garage_door', 'opening']);

function toNumber(value: unknown): number | null {
  const number = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  return Number.isFinite(number) ? number : null;
}

export type GroupTurnOff = Partial<Record<Widget['kind'], (widget: Widget) => void>>;

/** "Spegni tutto": every card of the group that is on, by its own command. */
export function turnOffGroup(on: readonly Widget[], commands: GroupTurnOff) {
  for (const member of on) {
    if (member.isOn && SWITCHABLE.has(member.kind)) commands[member.kind]?.(member);
  }
}

/** The scene chosen for a group, while its Scenes section still shows it. */
export function groupSceneOf(
  section: Pick<DashboardSection, 'groupAction' | 'groupScene'>,
  sections: readonly DashboardSection[],
): Readonly<{ section: DashboardSection; sceneId: SceneKey; label?: string }> | null {
  const chosen = section.groupAction === 'scene' ? section.groupScene : undefined;
  if (!chosen) return null;
  const owner = sections.find((entry) => entry.id === chosen.sectionId && entry.kind === 'scenes');
  if (!owner || !(owner.scenes ?? []).includes(chosen.sceneId)) return null;
  return { section: owner, sceneId: chosen.sceneId, label: owner.sceneLabels?.[chosen.sceneId]?.trim() || undefined };
}

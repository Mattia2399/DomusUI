import React from 'react';
import { createDefaultSectionLayout, type DashboardSection, type SceneKey, type Widget } from '../../../types/dashboardModels';
import { GRID_ENGINE_COLS } from '../DashboardGrid';
import { sectionDefaults } from '../dashboardSectionDefaults';
import type { MockEntityStateMap } from '../../../types/ha';
import type { DashboardResponsiveLayouts, WidgetLayoutOverrides } from '../../../types/widgetTypeLayout';
import { resolveGridV2EntityCapability } from '../../widgets/cardCapabilityRegistry';
import { appendGridV2WidgetToRoot, createGridV2NewWidgetOverrides, gridV2SectionSpan } from '../gridEngine2/homeGridEngine2Cutover';
import { groupActionsFor, groupCandidates, groupMembers, suggestedGroupAction, orderGroup, type GroupActionKind, placeGroupInRoot, putIntoGroup, takeOutOfGroup, withoutRootItems } from './dashboardGroups';

type Setter<T> = React.Dispatch<React.SetStateAction<T>>;

export type DashboardGroupActions = Readonly<{
  /** "Raggruppa": a new group with these cards, in the place of the first one (raggruppa.html). */
  create: (groupId: string, ids: readonly string[], title: string) => void;
  /** Cards of the Dashboard go into the group, after those already there. */
  add: (groupId: string, ids: readonly string[]) => void;
  /** A card goes back on the Dashboard, at the bottom. */
  takeOut: (id: string) => void;
  order: (groupId: string, ids: readonly string[]) => void;
  /** The group goes away and its cards go back on the Dashboard. */
  dissolve: (groupId: string) => void;
  /** The scenes of the Scenes sections of the Dashboard, for the action of a group. */
  sceneChoices: () => readonly GroupSceneChoice[];
}>;

export type GroupSceneChoice = Readonly<{ sectionId: string; sceneId: SceneKey; label?: string }>;

/** The scenes a group can start: those shown in the Scenes sections of the Dashboard. */
export function groupSceneChoices(sections: readonly DashboardSection[]): GroupSceneChoice[] {
  return sections
    .filter((section) => section.kind === 'scenes')
    .flatMap((section) => (section.scenes ?? []).map((sceneId) => ({
      sectionId: section.id,
      sceneId,
      label: section.sceneLabels?.[sceneId]?.trim() || undefined,
    })));
}

/*
 * The moves of the groups in the Dashboard editor (roadmap 44), out of MainBoard: they change the
 * cards, the sections and the arrangements of the Home being edited, as "Aggiungi" and "Togli" do.
 */
export function useDashboardGroups(input: Readonly<{
  widgets: readonly Widget[];
  setWidgets: Setter<Widget[]>;
  setSections: Setter<DashboardSection[]>;
  /** The sections of the Home being edited: the scenes a group can start come from them. */
  sections?: readonly DashboardSection[];
  setResponsiveLayouts: Setter<DashboardResponsiveLayouts>;
  responsiveLayouts: DashboardResponsiveLayouts;
  widgetLayoutOverrides: WidgetLayoutOverrides;
  setWidgetLayoutOverrides: Setter<WidgetLayoutOverrides>;
  haStates: MockEntityStateMap;
  /** Before every move, so that Annulla brings it back. */
  beginMutation: () => void;
  /** After the group went away (the selection goes with it). */
  onDissolved: (groupId: string) => void;
}>): DashboardGroupActions {
  const latest = React.useRef(input);
  latest.current = input;

  return React.useMemo<DashboardGroupActions>(() => {
    /** The cards go back on the Dashboard at the bottom of every width already arranged, at their own size. */
    const backOnDashboard = (cards: readonly Widget[]) => {
      const { widgetLayoutOverrides, haStates, setWidgetLayoutOverrides, setResponsiveLayouts } = latest.current;
      const sizes = new Map(cards.map((card) => {
        const known = widgetLayoutOverrides[card.id];
        if (known && Object.keys(known).length > 0) return [card.id, known] as const;
        const entity = haStates[card.entityId];
        return [card.id, createGridV2NewWidgetOverrides({
          widget: card,
          entityCapability: resolveGridV2EntityCapability({
            kind: card.kind,
            entityId: card.entityId,
            state: entity?.state,
            rawAttributes: entity?.rawAttributes,
            entity,
          }),
        })] as const;
      }));
      const created = cards.filter((card) => !widgetLayoutOverrides[card.id]);
      if (created.length > 0) {
        setWidgetLayoutOverrides((current) => ({
          ...current,
          ...Object.fromEntries(created.map((card) => [card.id, sizes.get(card.id)!])),
        }));
      }
      setResponsiveLayouts((current) => ({
        ...current,
        root: cards.reduce((root, card) => appendGridV2WidgetToRoot(root, card.id, sizes.get(card.id) ?? {}), current.root),
      }));
    };

    return {
      create: (groupId, ids, title) => {
        const { widgets, responsiveLayouts } = latest.current;
        const cards = ids.filter((id) => widgets.some((widget) => widget.id === id && !widget.parentSectionId));
        if (cards.length < 2) return;
        const group = { kind: 'group' as const };
        const root = placeGroupInRoot(
          responsiveLayouts.root,
          groupId,
          cards,
          (breakpoint) => gridV2SectionSpan(group, breakpoint),
          (breakpoint) => GRID_ENGINE_COLS[breakpoint],
        );
        // Its own place is the one of the widest arrangement, as for every section.
        const placed = root?.xl?.find((item) => item.i === groupId)
          ?? (() => {
            const first = widgets.find((widget) => widget.id === cards[0]);
            return first ? { ...first.layout, i: groupId, w: 3, h: 2 } : null;
          })();
        latest.current.beginMutation();
        latest.current.setSections((current) => [
          ...current,
          {
            id: groupId,
            kind: 'group',
            layout: placed ? { ...placed } : createDefaultSectionLayout('group', groupId, 0),
            ...sectionDefaults('group', { group: title }),
          },
        ]);
        latest.current.setWidgets((current) => putIntoGroup(current, groupId, cards));
        latest.current.setResponsiveLayouts((current) => ({
          ...current,
          root: placeGroupInRoot(
            current.root,
            groupId,
            cards,
            (breakpoint) => gridV2SectionSpan(group, breakpoint),
            (breakpoint) => GRID_ENGINE_COLS[breakpoint],
          ),
        }));
      },
      add: (groupId, ids) => {
        if (ids.length === 0) return;
        latest.current.beginMutation();
        latest.current.setWidgets((current) => putIntoGroup(current, groupId, ids));
        latest.current.setResponsiveLayouts((current) => ({ ...current, root: withoutRootItems(current.root, ids) }));
      },
      takeOut: (id) => {
        const card = latest.current.widgets.find((widget) => widget.id === id);
        if (!card?.parentSectionId) return;
        latest.current.beginMutation();
        latest.current.setWidgets((current) => takeOutOfGroup(current, id));
        backOnDashboard([card]);
      },
      order: (groupId, ids) => {
        latest.current.beginMutation();
        latest.current.setWidgets((current) => orderGroup(current, groupId, ids));
      },
      dissolve: (groupId) => {
        const members = groupMembers(latest.current.widgets, groupId);
        latest.current.beginMutation();
        latest.current.setWidgets((current) => current.map((widget) =>
          widget.parentSectionId === groupId ? { ...widget, parentSectionId: undefined } : widget));
        latest.current.setSections((current) => current.filter((section) => section.id !== groupId));
        latest.current.setResponsiveLayouts((current) => ({ ...current, root: withoutRootItems(current.root, [groupId]) }));
        backOnDashboard(members);
        latest.current.onDissolved(groupId);
      },
      sceneChoices: () => groupSceneChoices(latest.current.sections ?? []),
    };
  }, []);
}

/** What the panel of a group in the editor needs: its cards, those it could take, and the moves. */
export type DashboardGroupEditor = Readonly<{
  members: readonly Widget[];
  candidates: readonly Widget[];
  onAdd: (ids: readonly string[]) => void;
  onTakeOut: (id: string) => void;
  onOrder: (ids: readonly string[]) => void;
  onDissolve: () => void;
  /** The actions this group can have beside its X, and the one suggested by what it holds. */
  actions: readonly GroupActionKind[];
  suggested: GroupActionKind | null;
  scenes: readonly GroupSceneChoice[];
}>;

export function groupEditorFor(
  section: Pick<DashboardSection, 'id' | 'kind'> | null | undefined,
  widgets: readonly Widget[],
  actions: DashboardGroupActions,
): DashboardGroupEditor | undefined {
  if (section?.kind !== 'group') return undefined;
  const members = groupMembers(widgets, section.id);
  const scenes = actions.sceneChoices();
  return {
    members,
    candidates: groupCandidates(widgets),
    onAdd: (ids) => actions.add(section.id, ids),
    onTakeOut: actions.takeOut,
    onOrder: (ids) => actions.order(section.id, ids),
    onDissolve: () => actions.dissolve(section.id),
    actions: groupActionsFor(members, scenes.length > 0),
    suggested: suggestedGroupAction(members),
    scenes,
  };
}

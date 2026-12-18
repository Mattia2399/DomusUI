import React from 'react';
import type { HaArea } from '../../../hooks/useHaLiveConnection';
import { useDashboardGroupWords } from '../../../i18n/dashboardGroupTranslations';
import { dashboardHouseLookups, type DashboardHouseContext } from '../../../services/dashboardHouseContext';
import type { HaEntityRegistryEntry } from '../../../services/haRegistryPresentation';
import type { Widget } from '../../../types/dashboardModels';
import type { GlassEditDockPick } from '../../ui/GlassEditDock';
import { commonRoomName } from './dashboardGroups';
import type { DashboardGroupActions } from './useDashboardGroups';

/*
 * The cards chosen for a new group in Modifica (raggruppa.html, 16/12): the dot in the corner of a
 * card adds it or takes it away. A touch on the card itself still chooses it alone, with its bar,
 * and empties this choice. When a card is already chosen by a touch, the first dot adds both.
 */
export type GroupPicking = Readonly<{
  chosen: readonly string[];
  /** The dot of a card; `alone` is the card chosen by a touch, if any. */
  toggle: (id: string, alone: string | null) => void;
  clear: () => void;
}>;

export function nextGroupPick(chosen: readonly string[], id: string, alone: string | null): string[] {
  const base = chosen.length > 0 ? chosen : alone && alone !== id ? [alone] : [];
  return base.includes(id) ? base.filter((entry) => entry !== id) : [...base, id];
}

export function useGroupPicking(): GroupPicking {
  const [chosen, setChosen] = React.useState<readonly string[]>([]);
  const toggle = React.useCallback((id: string, alone: string | null) => {
    setChosen((current) => nextGroupPick(current, id, alone));
  }, []);
  const clear = React.useCallback(() => setChosen((current) => (current.length === 0 ? current : [])), []);
  return React.useMemo(() => ({ chosen, toggle, clear }), [chosen, toggle, clear]);
}

/** The room of a card's device, from the House context or else from its entity in Home Assistant. */
export function groupRoomLookup(
  house: DashboardHouseContext | null,
  registry: readonly HaEntityRegistryEntry[],
  areas: readonly HaArea[],
): (entityId: string) => string | null {
  const lookups = dashboardHouseLookups(house);
  const areaNames = new Map(areas.map((area) => [area.area_id, area.name] as const));
  const areaOf = new Map(registry.map((entry) => [entry.entityId, entry.areaId] as const));
  return (entityId) => lookups.roomNameOf(entityId) ?? areaNames.get(areaOf.get(entityId) ?? '') ?? null;
}

/**
 * "Raggruppa" in the Dashboard editor (raggruppa.html), out of MainBoard: the dots of the cards,
 * the pill with "3 card · Raggruppa", and the new group in the place of the first card chosen.
 */
export function useRaggruppa(input: Readonly<{
  isEditMode: boolean;
  widgets: readonly Widget[];
  actions: DashboardGroupActions;
  selectedWidgetId: string | null;
  selectedSectionId: string | null;
  setSelectedWidgetId: (id: string | null) => void;
  setSelectedSectionId: (id: string | null) => void;
  newGroupId: () => string;
  roomOf: (entityId: string) => string | null;
}>): Readonly<{
  grid: Readonly<{ chosen: readonly string[]; onToggle: (id: string) => void }> | undefined;
  dock: GlassEditDockPick | undefined;
}> {
  const picking = useGroupPicking();
  const words = useDashboardGroupWords();
  const { isEditMode, selectedWidgetId, selectedSectionId, setSelectedWidgetId, setSelectedSectionId } = input;
  const { clear } = picking;
  // A touch on a card (or a section, or leaving Modifica) empties the choice.
  React.useEffect(() => {
    if (!isEditMode || selectedWidgetId || selectedSectionId) clear();
  }, [clear, isEditMode, selectedSectionId, selectedWidgetId]);
  if (!isEditMode) return { grid: undefined, dock: undefined };

  const chosen = picking.chosen.filter((id) => input.widgets.some((widget) => widget.id === id && !widget.parentSectionId));
  const onToggle = (id: string) => {
    picking.toggle(id, selectedWidgetId);
    setSelectedWidgetId(null);
    setSelectedSectionId(null);
  };
  const dock: GlassEditDockPick | undefined = chosen.length === 0 ? undefined : {
    label: chosen.length === 1 ? words('pickedOne') : words('pickedMany', { n: chosen.length }),
    ariaLabel: words('pickBar'),
    cancelLabel: words('pickCancel'),
    actionLabel: words('group'),
    canAct: chosen.length >= 2,
    onCancel: clear,
    onAct: () => {
      const cards = chosen
        .map((id) => input.widgets.find((widget) => widget.id === id))
        .filter((widget): widget is Widget => Boolean(widget));
      const id = input.newGroupId();
      const title = commonRoomName(cards.map((card) => card.entityId), input.roomOf) ?? words('defaultName');
      input.actions.create(id, chosen, title);
      clear();
      setSelectedSectionId(id);
    },
  };
  return { grid: { chosen, onToggle }, dock };
}

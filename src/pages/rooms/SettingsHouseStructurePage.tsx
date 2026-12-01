import type { ReactNode } from 'react';
import type { RoomTab } from '../../components/rooms/roomsDirectory';
import { GlassList } from '../../components/ui/GlassList';
import { GlassListRow } from '../../components/ui/GlassListRow';
import { GlassSkeleton } from '../../components/ui/GlassSkeleton';
import { SubPage } from '../../components/ui/SubPage';
import { useI18n } from '../../i18n/I18nProvider';
import { useRoomsTranslations } from '../../i18n/roomsTranslations';
import type { FloorChoice } from './RoomManageSheets';
import { ROOM_ICONS } from './RoomHead';
import type { ManagedRoom } from './RoomsManagePage';

type SettingsHouseStructurePageProps = {
  rooms: ManagedRoom[];
  floors: FloorChoice[];
  canManageRooms: boolean;
  canManageFloors: boolean;
  loading: boolean;
  unavailable: string | null;
  busy: boolean;
  error: string | null;
  onRetry: () => void;
  onBack: () => void;
  /** A new room, on the floor of its group ('' for "Senza piano"). */
  onNewRoom: (floorId: string) => void;
  onEditRoom: (room: RoomTab) => void;
  onNewFloor: () => void;
  onEditFloor: (floor: FloorChoice) => void;
  /** The sheets of a room and of a floor: inside the page, so that on a wide screen they take its place. */
  sheets?: ReactNode;
};

/**
 * Impostazioni › Piani e stanze (impostazioni.html, "floors"): a group for each floor with its rooms,
 * "Senza piano" for the rest, and the way to add rooms and floors. The same rooms and floors as Rooms
 * and Home Assistant (useRoomManagement, in RoomsPage); the order is changed in Stanze › Gestisci.
 */
export function SettingsHouseStructurePage({
  rooms, floors, canManageRooms, canManageFloors, loading, unavailable, busy, error, onRetry,
  onBack, onNewRoom, onEditRoom, onNewFloor, onEditFloor, sheets,
}: SettingsHouseStructurePageProps) {
  const { t } = useI18n();
  const rt = useRoomsTranslations();
  const floorIds = new Set(floors.map((floor) => floor.id));
  const groups = [
    ...floors.map((floor) => ({ floor, id: floor.id, name: floor.name, rooms: rooms.filter((room) => room.floorId === floor.id) })),
    { floor: null, id: '', name: t('settings.house.floors.noFloor'), rooms: rooms.filter((room) => !room.floorId || !floorIds.has(room.floorId)) },
  ].filter((group) => group.floor !== null || group.rooms.length > 0);

  return (
    // A page of the list of Settings: over the list on a phone, in its column on a wide screen.
    <SubPage title={t('settings.home.floors')} detail={t('settings.house.floors.detail')} onClose={onBack} className="settings-house-structure">
        <div className="flex flex-col gap-[22px]" data-testid="settings-house-structure">
          {error ? <p role="alert" className="glass-list-footer !text-[color:var(--ui-danger)]">{error}</p> : null}
          {loading ? (
            <GlassList ariaLabel={rt('loadingRooms')}>
              <GlassSkeleton shape="rows" label={rt('loadingRooms')} />
            </GlassList>
          ) : unavailable ? (
            <GlassList ariaLabel={t('settings.home.floors')}>
              <GlassListRow title={unavailable} action={{ label: t('settings.rooms.retry'), onPress: onRetry }} />
            </GlassList>
          ) : (
            <>
              {groups.map((group) => (
                <GlassList
                  key={group.id || 'no-floor'}
                  caption={group.name}
                  ariaLabel={group.name}
                  captionAction={group.floor && canManageFloors ? {
                    label: t('settings.house.floors.editFloor'),
                    ariaLabel: t('settings.house.floors.editFloorNamed', { name: group.name }),
                    disabled: busy,
                    onPress: () => onEditFloor(group.floor!),
                  } : undefined}
                >
                  {group.rooms.length === 0 && !canManageRooms ? <GlassListRow title={t('settings.house.floors.empty')} muted /> : null}
                  {group.rooms.map((room) => {
                    const Icon = ROOM_ICONS[room.icon];
                    return (
                      <GlassListRow
                        key={room.tab.id}
                        title={room.tab.name}
                        note={room.hidden ? rt('hiddenTag') : undefined}
                        icon={<Icon size={17} strokeWidth={2} />}
                        iconShape="square"
                        tone="accent"
                        opens={room.editable}
                        onPress={room.editable ? () => onEditRoom(room.tab) : undefined}
                      />
                    );
                  })}
                  {canManageRooms ? (
                    <GlassListRow command title={t('settings.house.floors.addRoom')} disabled={busy} onPress={() => onNewRoom(group.id)} />
                  ) : null}
                </GlassList>
              ))}
              {canManageFloors ? (
                <GlassList ariaLabel={t('settings.house.floors.addFloor')}>
                  <GlassListRow command title={t('settings.house.floors.addFloor')} disabled={busy} onPress={onNewFloor} />
                </GlassList>
              ) : null}
              <p className="glass-list-footer">
                {!canManageRooms && !canManageFloors ? `${t('settings.rooms.readOnly')} ` : ''}
                {t('settings.house.floors.note')}
              </p>
            </>
          )}
        </div>
        {sheets}
    </SubPage>
  );
}

export default SettingsHouseStructurePage;

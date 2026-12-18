import { SensorFamilyCard, toFamilySensorModel, type SensorFamilyCardProps } from '../../components/devices/cards/SensorFamilyCard';
import type { MockEntityState } from '../../types/ha';

// Loaded on its own (like GridV2DeviceCard on the Dashboard) so Stanze keeps
// the same sensor card as the Dashboard without carrying it in its first load.
export type RoomSensorCardProps = Omit<SensorFamilyCardProps, 'model'> & {
  entityId: string;
  entity: MockEntityState | undefined;
  name?: string;
  battery?: number | null;
};

export default function RoomSensorCard({ entityId, entity, name, battery, ...card }: RoomSensorCardProps) {
  const model = toFamilySensorModel(entityId, entity, { name, battery });
  if (!model) return null;
  return <SensorFamilyCard model={model} {...card} />;
}

import type { LucideIcon } from 'lucide-react';

/** A zone as the tiles of Oggi and the zone sheet show it. */
export type IrrigationZoneCardModel = {
  id: string;
  name: string;
  detail: string;
  status: string;
  progress: number;
  icon: LucideIcon;
  manualDurationMin: number;
  maximumManualDurationMin?: number;
  manualRemainingSeconds: number;
  /** The seconds the session by hand lasts in all, for the ring of the time left. */
  manualTotalSeconds?: number;
  /** False when the Core does not know when the session ends. */
  manualSessionDeadlineKnown?: boolean;
  isManualActive: boolean;
  manualSessionState?: 'queued' | 'opening' | 'running' | 'closing' | 'paused';
  isCommandPending?: boolean;
  entityId: string;
};

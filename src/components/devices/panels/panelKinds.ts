import type { DeviceModel } from '../model/device';
import type { PanelKind } from './registry';

/*
 * Which panel a card opens, apart from the registry of the panels: a card can
 * know its panel without bringing the panels in (the presentation site shows
 * the cards and never opens a panel).
 */

/** The panel of a device that is not a light. */
export const panelKindOfDevice = (kind: DeviceModel['kind']): PanelKind => (kind === 'fan' || kind === 'humidifier' || kind === 'cover' ? kind : 'plug');

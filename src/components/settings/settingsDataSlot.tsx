import { createContext, useContext, type ReactNode } from 'react';

/*
 * Impostazioni › Dati e backup is made of two parts: the commands of Domus (SettingsDataBackupSection,
 * given by MainBoard as the managed section) and the backup of Home Assistant, which only the page knows
 * (its sensors). The page passes its part through this context, so it stands between the two groups of
 * the commands, as in impostazioni.html, without changing how MainBoard builds the section.
 */
export type SettingsDataSlot = {
  /** The group "Backup di Home Assistant". */
  haBackup?: ReactNode;
  /** The old address of the sharing (/settings/access/sharing) opens its sheet at once. */
  openShare?: boolean;
};

const SettingsDataSlotContext = createContext<SettingsDataSlot>({});

export const SettingsDataSlotProvider = SettingsDataSlotContext.Provider;

export function useSettingsDataSlot() {
  return useContext(SettingsDataSlotContext);
}

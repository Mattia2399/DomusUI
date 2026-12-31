# Updates and rollback

Updated: 2026-12-31 (v1.6.2)

## Before updating

1. Download a dashboard backup from Domus UI.
2. Create a Home Assistant backup.
3. Read the new release notes in `CHANGELOG.md`.
4. Confirm that the GitHub Release contains `domusos.zip` and `SHA256SUMS`.
5. Remember that backups and synchronization exclude tokens, PINs, codes, and passkeys.

## Update through HACS

1. Open HACS and select Domus UI.
2. Install the offered release.
3. Restart Home Assistant when requested.
4. Hard-refresh the browser or fully reopen the Home Assistant app.
5. Check the version in Settings, then verify Home, Rooms, and Security.

HACS updates the integration, bridge, and frontend together. Do not manually overwrite individual files: mixing files from different releases can cause a black page or incompatible bridge protocols.

## From 1.6.0 to 1.6.2

Home Assistant 2025.12 or newer is required. On older versions stay on 1.6.0.

1. Follow [Before updating](#before-updating): the Dashboard backup matters here.
2. In HACS choose version **1.6.2**, download it and restart Home Assistant.
3. Reload every screen: close and reopen the Home Assistant app, tablets included. A screen left on 1.6.0 can still save the old Dashboard.
4. Open Domus UI once as an administrator: the Dashboard moves to the new arrangement with all its cards. Check their positions in Edit. The previous one is in **Settings > Dashboard**, among the versions.
5. Climate and Energy stay off until someone sets them up.

## From 1.6.2 beta 6 to 1.6.2

1. Make a Home Assistant backup.
2. Choose version **1.6.2** in HACS and restart Home Assistant. You can then turn beta versions off for Domus UI.
3. Reload every screen. Dashboard, functions and settings stay as they are: nothing is converted.

## Post-update checks

- The panel opens and finishes loading.
- The Home Assistant connection and role are correct.
- The layout is unchanged on desktop, tablet, and mobile.
- Home and Rooms navigation works.
- A non-critical card can be edited and saved.
- A Light or Switch command works.
- A new backup can be downloaded.
- No blocking errors appear in the browser console or Home Assistant logs.

## Roll back the integration

1. Open Domus UI in HACS.
2. From the download menu, select one of the available previous releases.
3. Reinstall it and restart Home Assistant.
4. Hard-refresh the browser.
5. If the newer version changed the shared configuration, restore a layout version or the backup created before updating.

HACS rollback and layout restore are separate operations: the first changes application code, while the second changes dashboard configuration.

## Emergency recovery

If Domus UI does not open:

- use the standard Home Assistant dashboard;
- temporarily disable or remove the Domus UI integration;
- reinstall a known release from HACS and restart Home Assistant;
- record the installed version, browser, operating system, and `domusos` log messages;
- never share tokens, PINs, or complete storage files in support tickets.

# HACS installation

Updated: 2026-12-31 (v1.6.2)

HACS is the supported installation channel for Domus UI. The future official app will become the second supported method. Previous manual `/www` and `panel_custom` installations are considered legacy and are not part of the public installation path.

## Requirements

- Home Assistant 2025.12 or newer;
- a recent browser on every device that opens Domus UI: Chrome or Android System WebView 111+, Safari 16.4+ (iOS/iPadOS 16.4+), or Firefox 128+. Wall tablets and kiosk apps such as Fully Kiosk Browser use the Android System WebView;
- HACS configured;
- Owner/Admin access to install and add the integration;
- a recent Home Assistant backup;
- a Domus UI GitHub Release containing `domusos.zip`.

## Installation

Domus UI is in the default HACS store: you do not need to add a custom repository.

1. Open **HACS** in Home Assistant and search for **Domus UI**, or open it directly:

   [![Open Domus UI in HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Mattia2399&repository=DomusUI&category=integration)

2. Download the latest **Domus UI** release.
3. Restart Home Assistant from **Settings -> System -> Restart**.
4. Go to **Settings -> Devices & services -> Add integration**.
5. Search for **Domus UI** and confirm.
6. Open **Domus UI** from the sidebar and complete onboarding.

Domus UI installs as an **Integration** that registers its own panel, not as a HACS *Dashboard*.

The integration registers the panel and frontend files automatically. You do not need to edit `configuration.yaml`, create a token, or copy files to `/config/www`.

### If you added Domus UI as a custom repository

Before Domus UI joined the default store, it was added by hand as a custom repository. You do not need to change anything: the installation keeps working and HACS keeps offering its updates.

### Optional startup panel

Each Home Assistant user can open **Domus UI -> Profile -> Preferences** and enable **Open Domus UI on startup**. Domus UI updates only that authenticated user's Home Assistant frontend preference and preserves the other frontend settings. When disabled, it restores the previously selected panel if that panel still exists; otherwise it safely returns to the Home Assistant system default. The remembered previous panel is browser-local and contains only its URL path.

## First launch

1. The welcome screen with `Get started` must appear.
2. Inside Home Assistant there is no Demo: Domus UI goes straight to reading your home. The Demo is on the website, at https://domusui.pages.dev/demo/.
3. In the HACS panel, Domus UI discovers the home through the already authenticated Home Assistant session.
4. Even when the home is detected automatically, complete Analysis, Layout, and Organize.
5. At the end, choose whether to keep the guided-demo layout or start from an empty canvas when that option is available in the installed release.

## Updating

1. Create a Domus UI dashboard backup and a Home Assistant backup.
2. Install the update offered by HACS.
3. Restart Home Assistant if HACS requests it.
4. Hard-refresh the browser, or fully close and reopen the Home Assistant app.
5. Check the version in Settings, then verify Home, Rooms, and Security.

HACS installs published GitHub Releases, not standalone Git tags. The `Publish release` workflow generates and attaches `domusos.zip` when a tag matching the version in `package.json` is published.

Stable versions use standard SemVer tags and are published as GitHub Releases. Preview builds keep an explicit prerelease suffix. Every installable release includes `domusos.zip`, so HACS never needs to install a raw commit from the default branch.

## Rollback

Open Domus UI in HACS, select one of the available previous releases, and reinstall it. After restarting, verify that the existing layout format is still supported. Rolling back the integration does not restore an older layout by itself.

See [Updates and rollback](update-and-rollback.md) for the complete procedure.

## Troubleshooting

### Domus UI does not appear in the integrations list

Check these in order:

1. **The HACS category must be `Integration`.** Domus UI is a dashboard, but it is installed as an integration. If it was added by hand as a custom repository with category `Dashboard`, HACS downloads the files to `/config/www/community/` and Home Assistant never sees the integration. Remove that custom repository from HACS, then search for **Domus UI** in the HACS store and download it again.
2. **The files must be in `/config/custom_components/domusos/`**, with `manifest.json` directly inside that folder.
3. **Restart Home Assistant completely** from **Settings -> System -> Restart**. Reloading YAML is not enough, and HACS shows a pending restart until you do it.
4. **Hard-refresh the browser**, or fully close and reopen the Home Assistant app: the list of integrations is cached.
5. **Search for `Domus`** in **Add integration**. The integration is called **Domus UI**.
6. **Home Assistant must be 2025.12 or newer.** On older versions HACS does not install Domus UI 1.6.2.
7. If it still does not appear, check **Settings -> System -> Logs** for `domusos` or `custom integration` errors and include them in a bug report.

### Domus UI does not open on a wall tablet or in Fully Kiosk Browser

Home Assistant serves a compatibility build of its own interface to old browsers, so it can keep working on a device where Domus UI cannot. From 1.3.1, Domus UI shows **Browser not supported** on such devices, with the detected version, instead of a blank page.

- Update **Android System WebView** (or Google Chrome) from the Play Store, then fully restart Fully Kiosk Browser. Version 111 or newer is required.
- On devices that no longer receive WebView updates, use another browser or a newer device.

### The panel is black or does not load

- Reinstall the release from HACS to restore the `frontend` directory included in the ZIP.
- Confirm that `domusos.zip` belongs to the version shown by the release.
- Hard-refresh the browser.
- Check the browser console for failed requests under `/domusos_static/`.

### Edit Mode is unavailable

- Confirm that the Home Assistant identity is Owner/Admin.
- Check the connection status shown by Domus UI.
- Wait for shared configuration hydration to finish.
- Do not use mock entities to send Home Assistant services.

## Minimum post-installation verification

- Welcome and onboarding appear on first launch.
- The displayed Home Assistant role is correct.
- A limited user cannot enter Edit Mode.
- The layout is saved to Home Assistant and loaded by a second device.
- Home and Rooms navigate without reloading the document.
- Real commands are blocked while the connection is offline.
- Domus Core Irrigation remains stopped after installation or restart until it
  is explicitly enabled, and its configured actuators are confirmed closed.
- Backups and layout versions do not expose tokens, PINs, or codes.

## Building from source

For maintainers:

```bash
npm ci
npm run release:gate
npm run release:package
```

The packaging command creates:

- `release-artifacts/domusos.zip` for HACS;
- the diagnostic web archive;
- `release-artifacts/SHA256SUMS`.

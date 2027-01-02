<div align="center">
  <img src="https://raw.githubusercontent.com/Mattia2399/DomusUI/main/brand/icon.png" width="112" alt="Domus UI logo" />
  <h1>Domus UI</h1>
  <p><strong>A new Home Assistant experience, designed for desktop, tablet, and mobile.</strong></p>
  <p>Dashboard, rooms, house functions, and settings in one consistent interface. Installed from HACS, no YAML.</p>

[![Release](https://img.shields.io/github/v/release/Mattia2399/DomusUI?style=flat-square)](https://github.com/Mattia2399/DomusUI/releases)
[![HACS Default](https://img.shields.io/badge/HACS-Default-41BDF5?style=flat-square)](https://www.hacs.xyz/)
[![HACS validation](https://img.shields.io/github/actions/workflow/status/Mattia2399/DomusUI/hacs.yml?branch=main&label=HACS%20validation&style=flat-square)](https://github.com/Mattia2399/DomusUI/actions/workflows/hacs.yml)
[![Release gate](https://img.shields.io/github/actions/workflow/status/Mattia2399/DomusUI/release-gate.yml?branch=main&label=release%20gate&style=flat-square)](https://github.com/Mattia2399/DomusUI/actions/workflows/release-gate.yml)
[![License GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-2f855a?style=flat-square)](LICENSE)
</div>

![Domus UI on desktop and phone](https://raw.githubusercontent.com/Mattia2399/DomusUI/main/docs/images/hero.jpg)

Domus UI replaces the default Home Assistant dashboard with an interface built around your home: a dashboard you arrange by hand, one page per room, the house functions in one place, and settings that say clearly who they apply to. It runs inside Home Assistant, uses your Home Assistant account, and Home Assistant stays in charge of every command.

**Now in the official HACS store.** Search for *Domus UI* in HACS, no custom repository needed.

## What's new in 1.6.2

- A new **Dashboard**: one arrangement for every screen, new cards, a simpler Edit, and **card groups** in place of Stacks.
- **Device panels** redesigned: thermostat, music, cameras, people, alarm, calendar, and sensors with the chart that fits what they measure.
- **Climate** and **Energy**, both in beta, each with a guided setup.
- A new **Calendar** page with day, week, and month.
- **One bell** for what needs attention and past notifications, on every page.
- **Settings › Functions**: what is set up, what is not, and how to start again.
- Back stays inside Domus UI, and pages can be bookmarked.

**1.6.3** corrects one problem: a saved token that had expired could make Home Assistant block the address of your home router. [Details](CHANGELOG.md#163---2027-01-02).

**Updating from 1.6.0?** Read [Before you update](CHANGELOG.md#162---2026-12-31). The full list is in the [changelog](CHANGELOG.md).

## A tour of Domus UI

### Dashboard

Your main page. Cards for lights, climate, cameras, media, sensors, and more, arranged on a grid that you design separately for desktop, tablet, and phone. At the top, **Needs attention** collects what is open, low, or not responding. Tap a card to open its panel: the main controls first, everything else one tap away.

![Dashboard](https://raw.githubusercontent.com/Mattia2399/DomusUI/main/docs/images/dashboard.jpg)

### Edit mode

Arrange the dashboard without YAML. Add cards from the catalog, drag them, resize them, choose the device behind each one, undo and redo. Every save is kept as a version, so you can go back. The layout is stored in Home Assistant and shared by all your devices; only Owners and Administrators can change it.

![Edit mode](https://raw.githubusercontent.com/Mattia2399/DomusUI/main/docs/images/edit-mode.jpg)

### Rooms

One page per room, built from the floors and areas of Home Assistant. At the top, the room in one line: temperature, humidity, what is on. Below, the scenes, climate, lights, and devices of that room, with a button to turn all the lights off.

![Rooms](https://raw.githubusercontent.com/Mattia2399/DomusUI/main/docs/images/rooms.jpg)

### House

Everything Domus can do in your home, on one page. **Functions** shows the active ones with their status, such as security, irrigation, and waste collection. **All functions** also lists what you can add with your devices and role, and what is coming soon.

![House](https://raw.githubusercontent.com/Mattia2399/DomusUI/main/docs/images/house.jpg)

### Security

The alarm, doors and windows, locks, cameras, and recent activity on one page. Arming and disarming ask for the code where Home Assistant requires it, and the code is never saved in layouts or backups.

![Security](https://raw.githubusercontent.com/Mattia2399/DomusUI/main/docs/images/security.jpg)

### Irrigation (beta)

Garden zones and programmes, today's watering, water use, and settings. Cycles run in Home Assistant, not in the browser, with confirmation from the valves and a safe stop after a restart. Irrigation is a beta: commission it on a safe installation before relying on unattended schedules.

![Irrigation](https://raw.githubusercontent.com/Mattia2399/DomusUI/main/docs/images/irrigation.jpg)

### Waste collection and calendar

Set the collection days once, as fixed days or from a Home Assistant calendar, and Domus reminds the people you choose the evening before. Collections also appear in the calendar, next to your Home Assistant calendars.

### Profile and Settings

**Profile** opens with what is yours: account, activity, your phones and tablets, and which notifications each one receives. Below it, **Settings** is grouped by who it affects: **Home** (dashboard, rooms, people and access, security, waste collection), **System** (connections, devices, entities, status, backups), and **This device** (appearance, language, screensaver, kiosk, charging).

| Profile | Settings |
| --- | --- |
| ![Profile](https://raw.githubusercontent.com/Mattia2399/DomusUI/main/docs/images/profile.jpg) | ![Settings](https://raw.githubusercontent.com/Mattia2399/DomusUI/main/docs/images/settings.jpg) |

### People and access

Domus reads the people and users of Home Assistant and gives each one a role. Navigation and controls follow the role, and Home Assistant remains the final authority for every command.

### Wall tablets

For a tablet on the wall, each device can have its own:

- **kiosk mode**: Domus full screen, without navigation, on the page you choose;
- **screensaver**: a clock after a few minutes without use; the first touch only wakes the screen;
- **charging control**: Domus switches the charger's smart plug to keep the battery between two levels.

All three are off until you turn them on. Kiosk mode is a convenience, not a lock.

### Light and dark, in three languages

Light and dark themes with accent colours, touch-friendly controls, and the interface in Italian, English, and French.

## Feature status

| Area | Status | Notes |
| --- | --- | --- |
| Dashboard and edit mode | Available | Card groups replace the old Stacks |
| Rooms | Available | Floors, rooms, scenes, and devices from Home Assistant |
| House | Available | Functions, attention, and what you can add |
| Security | Available | Not a replacement for a certified security system |
| Profile and Settings | Available | Personal, home-wide, and per-device settings kept apart |
| People and access | Available | Domus roles on top of Home Assistant users |
| Waste collection | Available | Reminders to people through Domus notifications |
| Calendar | Available | Domus calendar plus Home Assistant calendar entities |
| Kiosk, screensaver, charging | Available | Per device, off until configured |
| Irrigation | Beta | Validate on your hardware before unattended use |
| Energy | Beta | Reads Home Assistant only; no commands to inverters, batteries, or chargers |
| Water and Gas | Coming soon | Presented in House |
| Climate | Beta | Not yet tested by us on a real thermostat: start with "Only show" or one room you can watch, and [tell us how it goes](https://github.com/Mattia2399/DomusUI/issues/new?template=bug_report.yml) |
| Automations | Coming soon | The editor arrives with a future update |
| Domus 3D, Utility Room, Pool & Spa | Planned | |

Details and known hardware limits are in [Feature status](docs/feature-status.md).

### Cards

Light, Switch, Fan, Humidifier, Climate, Camera, Sensor, Media Player, Alarm, Vacuum, Lock, Cover, Calendar, and Members, plus the greeting with weather and the scenes row. Cards adapt their layout to their size. What each card can do depends on what the device's Home Assistant integration exposes.

## Install

Domus UI is in the default HACS store.

[![Open Domus UI in HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Mattia2399&repository=DomusUI&category=integration)

1. In Home Assistant, open **HACS** and search for **Domus UI**, or use the button above.
2. Download it and restart Home Assistant from **Settings -> System -> Restart**.
3. Go to **Settings -> Devices & services -> Add integration**, search for **Domus UI**, and confirm.
4. Open **Domus UI** from the sidebar and follow the first-run guide: it reads your home from Home Assistant. To look around first, try the [Demo](https://domusui.pages.dev/demo/) on the website.

Requirements: Home Assistant 2025.12 or newer, HACS, and an Owner or Administrator account to install it. No `configuration.yaml` changes, tokens, or files to copy.

Updating: make a Home Assistant backup and a Domus UI Dashboard backup first, then update from HACS and restart. See the [installation guide](docs/installation-beta.md) and [updates and rollback](docs/update-and-rollback.md).

> **Domus UI does not appear under Add integration?** Restart Home Assistant after downloading. If you had added the repository by hand as *Dashboard*, remove it and install Domus UI from the HACS store. See [troubleshooting](docs/installation-beta.md#domus-ui-does-not-appear-in-the-integrations-list).

## Security and privacy

- Tokens, PINs, alarm and lock codes, and passkeys are never saved in layouts, backups, or synchronization.
- Only Owners and Administrators can change the structure of the home, and a failed check denies the change.
- Home Assistant performs the final authorization of every command.
- Device confirmation with WebAuthn is a local safeguard, not a certified second factor.
- Domus UI is not a certified alarm, security, or safety system.

Read [Security and privacy](docs/security-and-privacy.md) before using Domus UI in a real home.

## Support and feedback

In **Profile -> Support and feedback** you can download a diagnostic report, sanitized and kept on your device, and choose where to write:

- [report a bug](https://github.com/Mattia2399/DomusUI/issues/new?template=bug_report.yml);
- [suggest an idea or ask a question](https://github.com/Mattia2399/DomusUI/discussions);
- [report a vulnerability privately](https://github.com/Mattia2399/DomusUI/security/advisories/new).

Diagnostics are never sent automatically and exclude tokens, PINs, URLs, entity and room names, and state values. Check screenshots and logs for personal information before you publish them.

## Support Domus UI

Domus UI is free and open source, with no paid features. If it makes your home better, you can buy me a coffee or become a sponsor: it pays for more cards, more tests on real devices, and more translations.

[![Sponsor on GitHub](https://img.shields.io/badge/GitHub%20Sponsors-Become%20a%20sponsor-EA4AAA?style=flat-square&logo=githubsponsors&logoColor=white)](https://github.com/sponsors/Mattia2399)
[![Buy me a coffee on Ko-fi](https://img.shields.io/badge/Ko--fi-Buy%20me%20a%20coffee-FF5E5B?style=flat-square&logo=ko-fi&logoColor=white)](https://ko-fi.com/mattia2399)

## Development

Node.js 22.22.0 or newer is required.

```bash
npm ci
npm run dev
```

Before a release, verify the source and build the HACS package:

```bash
npm run release:gate
npm run release:package
```

`release:package` writes `release-artifacts/domusos.zip`, the asset a HACS GitHub Release needs.

## Documentation

- [Installation](docs/installation-beta.md)
- [Updates and rollback](docs/update-and-rollback.md)
- [Feature status](docs/feature-status.md)
- [Settings and their scopes](docs/settings-scopes.md)
- [Kiosk mode](docs/device-kiosk.md), [screensaver](docs/device-screensaver.md), and [charging control](docs/device-power-management.md)
- [Security and privacy](docs/security-and-privacy.md)
- [Domus Core Irrigation](docs/irrigation-core.md)
- [Domus Core architecture](docs/domus-core-architecture.md)
- [Changelog](CHANGELOG.md)

## License

Domus UI is released under the [GNU GPL-3.0](LICENSE): you may use, study, modify, and redistribute it under its terms. An official app, hosted services, and commercial support may be offered separately in the future.

Read [CONTRIBUTING.md](CONTRIBUTING.md) before contributing. Report vulnerabilities through the private channel in [SECURITY.md](SECURITY.md), never in public issues.

# Feature status

Updated: 2026-12-31 (v1.6.2)

This page distinguishes stable functionality from previews and planned work. **Operational** means that the primary path is implemented and covered by project tests; it does not guarantee compatibility with every Home Assistant hardware integration.

## Pages

| Page        | Status           | Available experience                                                                               |
| ----------- | ---------------- | -------------------------------------------------------------------------------------------------- |
| Dashboard   | Operational      | Cards, groups, contextual panels, edit mode, versions and shared layout; saved Stacks open as groups |
| Rooms       | Operational      | One page per room from the Home Assistant floors and areas: summary, scenes, climate, lights and devices |
| House       | Operational      | The house functions with their status, what needs attention, and in All functions what can still be added or is coming soon |
| Security    | Operational      | Alarm hub, cameras, selectable sensors, and shared authorization                                   |
| Energy | Beta | Guided setup, live flows, today's import, export and costs, seven- and thirty-day history. Reads Home Assistant only. Water and Gas are still coming soon |
| Climate     | Beta             | Guided setup, rooms, schedules and temporary changes. Domus changes a device only after Apply is pressed, and never when "Only show" is chosen. The command path is covered by automated tests; a documented test on a real thermostat is still open |
| Domus Energy Core | Beta | The read-only engine behind the Energy page |
| Profile     | Operational      | The top of Settings (one page): account, activity, My devices with personal notifications, startup panel and device confirmation |
| Settings    | Operational      | Domus core configuration grouped by scope: Home (dashboard, rooms, people and access, security, waste collection), System (connections, devices, entities, status, backups) and This device (appearance, language, screensaver, kiosk mode, power and charging, attention, advanced); Energy and Irrigation are configured inside their apps; see [settings scopes](settings-scopes.md) |
| App Gallery | Partial          | Launcher and Irrigation beta are available; Utility Room and Pool & Spa are marked as coming later |
| Automations | Coming soon      | Presented in House; the Automation Builder is not reachable until its workflow is ready for public use |
| Calendar    | Operational      | Page with day, week and month, agenda panel; Domus UI calendar and Home Assistant calendar entities |
| Waste collection | Operational | Fixed days (weekly or every 2–4 weeks) or a Home Assistant calendar as source, waste types with icon, color and other names, special days, one aggregated reminder the evening before, 7-day preview; collections appear read-only in Calendar with their type icon and color. Reminders go to Home Assistant people through Domus notifications; previous configurations keep their technical targets until an administrator converts them |
| Kiosk mode | Operational, off until configured | A device-local wall panel: Domus's navigation hidden, a start page chosen from the main pages, full screen and the screen kept on when the browser allows, a press-and-hold corner or Ctrl+Alt+K to leave. Works with the screensaver, without full screen or a wake lock, and inside the Home Assistant panel. A user-experience feature, not access control. See [device kiosk](device-kiosk.md) |
| Screensaver | Operational, off until configured | Per-device clock screen after 1–30 minutes without use, Minimal (true black) or Ambient (the Domus background, dimmed), optional date, burn-in shifts and a preview; the first touch only wakes Domus and the page below is left as it was. Browser-only: it never turns the screen off or keeps it on. See [device screensaver](device-screensaver.md) |
| Device power and charging | Operational, off until configured | Administrators keep a wall tablet's battery between two levels: DomusOS in Home Assistant switches the charger's smart plug on at or below the start level and off at or above the stop level, with hysteresis, a 60-second pause between commands and no command when the sensor or switch is unavailable. Settings › This device › Power and charging; see [device power management](device-power-management.md). Schedules and smart charging come later |
| Domus Profile Core | Operational | Per-user profile store; Profile → My devices lets each user link the Companion App devices Home Assistant ties to their account, rename or remove them and set the general and per-device notification switches, with live status and presence shown read-only. A backend Notification Router (person-based, multi-device, with optional per-device deduplication), a self-only test notification command, an administrator-only recipient readiness list and a reusable person recipient picker are implemented; Waste Collection is the first feature using them. Other features, preference sync, category preferences, quiet hours and an inbox come in later phases |

Domus 3D keeps the main's disabled **Try now** entry. The release preparation
does not remove any future-feature source or asset, or introduce a route to it.

## Cards and controls

The catalog definitions contain **16 cards/elements**: 14 device widget
types plus greeting/weather and scenes. **Card groups** replace the 3 old Stack
types (vertical, horizontal and grid): a saved Stack opens as a group, and is
written as one only when the Dashboard is saved.

| Family                 | Status                                 | Known limitations                                                                         |
| ---------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------- |
| Sensor, Light, Switch  | Verified                               | Primary paths tested with real entities                                                   |
| Alarm, Lock            | Verified with limitations              | HA remains the final authorization authority; Domus UI is not a certified security system |
| Camera, Media Player   | Operational                             | Advanced features depend on capabilities exposed by the entity/device                     |
| Climate, Cover, Vacuum | Operational, partially hardware-tested | Not every hardware and feature combination has been tested                                |
| Fan, Humidifier        | Operational, partially hardware-tested | Controls adapt to capabilities exposed by the entity integration                          |
| Calendar               | Operational                           | Recurrence authoring, aggregation, and advanced month interaction remain planned; waste collection rows are read-only and need the updated integration for their type icon and color |
| Members | Limited | Person list and optional local position diagram; no current CARTO tile requests |

Desktop editing of tablet and phone layouts is available. Catalog and contextual panels load on demand. See [the changelog](../CHANGELOG.md)
for released versions versus upcoming changes, and [Energy Core](energy-core.md)
for its current limits.

## Planned for future releases

- advanced Calendar recurrence, aggregation, and month interaction;
- external map tiles and broader location management;
- shopping/Todo lists;
- Utility Room and Pool & Spa apps;
- redesigned Automation Builder;
- richer notifications and contextual snackbars;
- configuration sharing through QR codes;
- official app.

Unavailable pages and apps must use `FeatureAvailabilityPage`. Incomplete functionality must never be presented as operational or left in an ambiguous state.

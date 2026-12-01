# Security and privacy

Updated for 1.6.0: 2026-12-01

Domus UI is a client interface for Home Assistant. It is not a certified alarm system, does not replace Home Assistant, and is not an independent server-side security boundary.

## Authority and permissions

- Home Assistant determines identity, role, and final command authorization.
- Owner and Admin users can modify the dashboard structure.
- Limited users can use only the features allowed by the centralized policy and Home Assistant.
- If identity or connection cannot be verified, real mode becomes read-only and blocks commands and autosave.
- Domus Access Control adds roles and capabilities on top of Home Assistant,
  never above it. Enforcement is incremental: see
  [access-control-architecture.md](access-control-architecture.md) and the feature
  status page for each operation. A hidden frontend control is not a server-side
  authorization boundary.

## Data stored in the browser

Some preferences and runtime data live in browser storage. Demo mode and the real home use separate spaces. Shared dashboard configuration is persisted through Home Assistant when the installed panel supports it.

Alarm and Lock PINs/codes:

- remain in memory by default;
- can be remembered on the device only after explicit consent;
- are not protected by a certified vault;
- are excluded from backups, synchronization, logs, and diagnostics.

WebAuthn device confirmation is a local presence check. It is not a Home Assistant server-side second factor.

## Alarm commands and the Security page

Alarm cards, contextual panels, and `/security` share the same policy. When configured, device confirmation is attempted before the keypad; cancellation or timeout never authorizes the command. When an additional local code is configured, the browser verifies the combination but sends only the Home Assistant PIN to Home Assistant.

The `/security` page shows only modes declared by `supported_features`. In real mode while offline, commands are blocked and no state is simulated locally. After submission, a state is shown as confirmed only when it appears in Home Assistant states. SOS is available only for entities supporting `alarm_trigger`, requires explicit danger confirmation, and uses the same authentication gate as other alarm commands.

## Tokens

- The HACS integration registers a same-origin panel that reuses the authenticated HA session.
- OAuth uses revocable tokens and never asks Domus UI to store the HA password.
- Manual tokens remain an advanced internal path and must be treated as sensitive if remembered.
- OAuth and manual tokens are excluded from backups and diagnostics.

## Backups

Backups include restorable configuration and preferences but exclude:

- OAuth and manual tokens;
- PINs and widget codes;
- local credentials/passkeys;
- editor recovery snapshots;
- Demo/real runtime state.

Restore also sanitizes legacy or manipulated backups before writing any data.

## Dynamic content

Image, media, iframe, and Home Assistant server URLs pass through shared validation. Production builds apply a Content Security Policy without `unsafe-eval`; production server headers must preserve an equivalent policy.

Cameras, media, and maps may still display personal data supplied by the home. Domus UI does not send product telemetry by default.

### External map and image providers

Older releases used `tiles.basemaps.cartocdn.com` for member-map tiles. Those
requests disclosed the device's IP address and requested map area to CARTO's
tile provider. Version 1.6.0 no longer contains that tile client: the
member panel uses a local position diagram, with no external map tiles.

Demo media artwork is bundled with Domus UI. Unused Unsplash photo references
have been removed; the Content Security Policy has not been relaxed to allow
Unsplash. Images and camera/media URLs configured in Home Assistant remain
subject to the installed integration, the selected source and the app's CSP.

## Support diagnostics

A report is generated only when the user selects **Download diagnostics**. It contains the app version, runtime mode, connection status, viewport dimensions, and aggregate counts for entities, domains, devices, rooms, cards, and Device Health.

The generator does not read all of `localStorage` and does not export:

- Home Assistant URLs or tokens;
- PINs, codes, or WebAuthn credentials;
- entity identifiers, names, or values;
- device, person, or room names;
- coordinates, images, or media content;
- complete error messages.

## Known limitations

- Browser-local rate limits and audit data can be bypassed by someone controlling the browser.
- Someone with physical access to an unlocked browser may read local configuration.
- Real Alarm and Lock security depends on the entity, integration, and permissions configured in Home Assistant.
- An immutable audit log or protective rate limit requires a future Home Assistant backend/integration.

## Reporting a problem

Never attach tokens, PINs, unverified backups, or complete `localStorage` dumps.

Provide:

- the report generated by **Settings > Advanced > Download diagnostics**;
- the Domus UI version;
- the installation method;
- the Home Assistant version;
- browser and operating system;
- reproducible steps;
- console messages after removing personal data.

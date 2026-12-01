# Domus Core Irrigation

Domus Core Irrigation is the server-owned irrigation engine included in the
Domus UI Home Assistant integration. The browser is only a client: schedules,
queues, deadlines, safety checks, and actuator verification continue to run
inside Home Assistant when every Domus UI screen is closed.

Named programs live in `config.programs`. Each has `id`, `name`, `enabled`,
`days`, one local `startTime`, and ordered `zones: [{zoneId, minutes}]`.
One program opens only one of its zones at a time. Different programs may use
the configured global `maxConcurrentZones` capacity. A program snapshots its
zone durations when it starts; subsequent configuration edits affect future
runs only. Existing per-zone schedules migrate to one single-zone program per
zone and start time, preserving simultaneous starts.

`settings.seasonalPercent` accepts 50–150, defaults to 100, and applies only
to program runs. Effective minutes are rounded to the nearest minute and
bounded to 1 and the configured maximum. Manual `start_zone` durations stay
exactly as requested. `get_state.nextRuns` previews corrected durations;
`programRuns` and sessions expose the active program and zone position.

This first Core release intentionally excludes pump control, flow monitoring,
weather-based adjustment, soil-based automatic adjustment, Cycle & Soak, and
robot lawn mower support. It follows conservative controller design principles
but is not an EPA WaterSense-certified controller.

## Supported actuators and safety limits

- Real zones accept only `valve.*` and `switch.*` entities.
- `input_boolean.*` is available only in the isolated Demo experience.
- Each cycle is bounded to 1–60 minutes; the configurable system maximum is
  constrained to 5–60 minutes.
- One concurrent zone is the safe default. A higher value is limited by the
  configured zones and requires an explicit hydraulic-capacity confirmation.
- An enabled but unavailable rain sensor blocks new cycles by default and
  immediately closes active zones, regardless of the selected rain policy.
- Rain can either stop active cycles immediately (default) or let active
  cycles finish; queued cycles are skipped in both cases.
- A failed close is retried, moves the engine to `fault`, and creates a
  persistent Home Assistant Repair issue.
- A fault cannot be cleared until all configured actuators report a closed or
  off state.

## Operating modes

| Mode | Behaviour |
| --- | --- |
| `enabled` | Schedules and manual commands may start; capacity uses a FIFO queue. |
| `paused` | Active zones are closed and retain their remaining time. Resume is explicit. |
| `stopped` | Active sessions and the queue are cancelled; schedules remain blocked. |
| `fault` | A safe close could not be proven; manual intervention is required. |

Cycles that mature while paused or stopped are recorded as skipped and are
never replayed. A local occurrence key prevents a repeated wall-clock time from
starting the same schedule twice during daylight-saving transitions.

After an integration reload or Home Assistant restart, Domus Core closes the
actuators associated with previously active sessions, records every visible
session as interrupted, clears the queue, and remains stopped. Interrupted
cycles are never resumed automatically. If closure cannot be confirmed, the
engine remains in `fault`; restart does not downgrade the fault to `stopped`.

## Home Assistant API

Authenticated WebSocket commands:

- `domusos/irrigation/get_config`
- `domusos/irrigation/save_config`
- `domusos/irrigation/get_state`
- `domusos/irrigation/subscribe`
- `domusos/irrigation/start_zone`
- `domusos/irrigation/start_program` (`program_id`, optional `request_id`)
- `domusos/irrigation/skip_next` (optional `program_id`)
- `domusos/irrigation/cancel_skip` (`skip_id`)
- `domusos/irrigation/stop_zone`
- `domusos/irrigation/pause`
- `domusos/irrigation/resume`
- `domusos/irrigation/stop_all`
- `domusos/irrigation/preview_legacy_migration` (Owner/Admin, read-only)
- `domusos/irrigation/confirm_legacy_migration` (Owner/Admin, explicit confirmation)
- `domusos/irrigation/prepare_legacy_removal` (Owner/Admin)

Home Assistant actions expose the same manager and checks:

- `domusos.start_irrigation_zone`
- `domusos.start_irrigation_program`
- `domusos.skip_next_irrigation`
- `domusos.cancel_irrigation_skip`
- `domusos.stop_irrigation_zone`
- `domusos.pause_irrigation`
- `domusos.resume_irrigation`
- `domusos.stop_all_irrigation`

Configuration writes require an Owner/Admin. Operational commands re-check the
authenticated Home Assistant user's control permission for every associated
actuator; a global resume checks every enabled zone because it also enables
future schedules. Legacy migration remains restricted to Owner/Admin. Service
actions triggered internally by Home Assistant use their
normal HA context and the same manager state machine.

## Persistence and migration

The authoritative versioned store is `domusos.irrigation.v1`. Changes use an
optimistic revision, so one client cannot silently overwrite a newer update.
Manual request IDs are retained in the Store as a bounded idempotency ledger.
The local browser copy is only a display cache and Demo uses a separate key.
The Store key and wrapper version stay at v1 to load existing installations;
the inner document is version 2 and explicitly migrates version 1 zone
schedules and processed occurrence IDs. Skips persist by occurrence ID until
that occurrence is reached or the user cancels the returned skip ID.

On first connection the previous irrigation section in
`domusos.app-configurations.v1` is read as a proposal, never automatically saved.
An administrator opens **Review the switch**, reviews the server inventory and
confirms the handover. **Later** leaves the old configuration and automations
unchanged. The old shared configuration and automation definitions are never deleted.

The inventory includes automation registry entries with an `irrigation_` unique
ID and previously recorded legacy IDs. Names are display-only: renaming an old
automation must not make it disappear from the safety check. Prefix matches are
shown for explicit admin review, never silently taken over.

`preview_legacy_migration(config, expected_revision)` returns a read-only inventory,
active/unknown valves and a five-minute token bound to the authenticated admin,
revision, configuration and inventory. Only `confirm_legacy_migration(token,
confirmed=true)` can perform the handover. The old `save_config(migrate_legacy=true)`
path is rejected; ordinary save, resume, start and unattributed HA services never
grant migration consent. With no legacy candidates a fresh installation needs no
takeover. Existing completed installations retain their programs and behavior
while their recorded old automations are inactive.

All handovers share the manager lock. The additive `legacyMigration` journal is
persisted before external changes. Configuration/revision commit only after
all old automations are inactive and configured/referenced valves are closed.
Running Core sessions, open valves and unknown valve states block the handover;
the migration sends no actuator commands. On a partial failure, old configuration
and revision remain intact, the Core stays stopped and a new preview can retry.
Pending migrations become failed on restart and require renewed admin confirmation.
Interrupted Core valves still go through their close watchdog before a journal
write can fail.

New registry disables use `USER`, with intent and application recorded in
`legacyRegistryDisables` against the registry ID, unique ID and operation ID.
Existing `USER`, `INTEGRATION` and `DEVICE` disables are preserved. Domus never
automatically clears a registry disable or reloads all automations: doing so can
arm YAML with `initial_state: true`. Even known owned disables stay in place
until an administrator handles removal in HA. Historical `INTEGRATION` ownership
is ambiguous and is never inferred from that enum alone.

Registry/state events and checks before resume and valve opening stop Core if
an old scheduler becomes unsafe. For new handovers, clearing a registry disable
itself invalidates the verified handover, even before an automation turns on.
This protects software scheduling; it cannot provide an atomic physical interlock
with arbitrary external automations or a powered-down actuator.

See [migration safety and validation](irrigation-migration-safety.md). No internal
`/api/config/automation/config` writes are used.

## Important physical limitation

Software cannot close a valve while the Home Assistant host, its network, or
the actuator has no power. For unattended or damage-sensitive installations,
use normally closed valves and a device-level auto-off/watchdog that works
without Home Assistant. Validate the installation with the real valve, a real
switch, the rain sensor, a full browser close, an integration reload, and a
Home Assistant restart before relying on schedules.

## Verification

Frontend tests cover the Core client, migration path, Demo isolation, bridge
allow-list, and IT/EN/FR configuration UI. The dedicated Home Assistant test
workflow covers storage validation, optimistic revisions, permissions,
idempotency, confirmed open/close, FIFO queueing, rain policies, pause/resume,
stop, fault recovery, close watchdog, restart handling, and the WebSocket
subscription contract.

Hardware validation remains a release gate rather than an automated claim.

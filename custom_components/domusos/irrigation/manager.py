"""Server-side scheduler and watchdog for Domus Core Irrigation."""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from copy import deepcopy
from datetime import datetime, time, timedelta
import logging
from typing import Any
from uuid import uuid4

from homeassistant.auth.models import User
from homeassistant.auth.permissions.const import POLICY_CONTROL, POLICY_READ
from homeassistant.const import ATTR_ENTITY_ID, STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import Context, Event, HomeAssistant, State, callback
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers import issue_registry as ir
from homeassistant.helpers.event import (
    async_call_later,
    async_track_state_change_event,
    async_track_time_change,
)
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from ..const import DOMAIN
from .legacy import LegacyMigrationMixin
from .models import (
    IrrigationActiveSessionConflictError,
    IrrigationConflictError,
    IrrigationError,
    IrrigationOperationError,
    IrrigationPermissionError,
    IrrigationValidationError,
    STORAGE_KEY,
    STORAGE_VERSION,
    default_document,
    legacy_programs_from_zones,
    normalize_configuration,
    normalize_stored_document,
    utc_now_iso,
)

_LOGGER = logging.getLogger(__name__)

ACTIVE_SESSION_STATES = {"opening", "running", "closing"}
VISIBLE_SESSION_STATES = ACTIVE_SESSION_STATES | {"queued", "paused"}
RAIN_ACTIVE_STATES = {"on", "wet", "rain", "raining", "true", "detected"}
ACTUATOR_CONFIRM_TIMEOUT = 10.0
CLOSE_RETRY_DELAYS = (0.0, 2.0, 5.0)
MAX_OCCURRENCES = 500
MAX_HISTORY = 200
SIGNAL_STATE_UPDATED = f"{DOMAIN}_irrigation_state_updated"


class IrrigationManager(LegacyMigrationMixin):
    """Own irrigation configuration, scheduling and actuator safety."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self.store: Store[dict[str, Any]] = Store(hass, STORAGE_VERSION, STORAGE_KEY)
        self.document = default_document()
        self._lock = asyncio.Lock()
        self._listeners: list[Callable[[], None]] = []
        self._session_timers: dict[str, Callable[[], None]] = {}
        self._subscribers: set[Callable[[dict[str, Any]], None]] = set()
        self._migration_previews: dict[str, dict[str, Any]] = {}
        self._recovering = True

    async def async_setup(self) -> None:
        """Recover under the command lock; failed recovery never arms the engine."""
        self._recovering = True
        async with self._lock:
            self._clear_runtime_listeners()
            self._cancel_all_timers()
            stored = await self.store.async_load()
            try:
                self.document = normalize_stored_document(stored)
            except IrrigationValidationError:
                _LOGGER.exception("Stored irrigation configuration is invalid; using safe defaults")
                self.document = default_document()
                self.document["mode"] = "fault"
            interrupted = [
                item for item in self.document.get("sessions", [])
                if isinstance(item, dict) and item.get("state") in VISIBLE_SESSION_STATES
            ]
            self.document["sessions"] = []
            self.document["programRuns"] = []
            legacy_blocked = not self._legacy_safe()
            if legacy_blocked:
                if self.document["mode"] != "fault":
                    self.document["mode"] = "stopped"
                if self.document.get("legacyMigration", {}).get("status") == "pending":
                    self.document["legacyMigration"]["status"] = "failed"
                    self.document["legacyMigration"]["reason"] = "integration_restart"
            for session in interrupted:
                zone = self._zone(str(session.get("zoneId", "")))
                closed = True
                if zone is not None and session.get("state") in ACTIVE_SESSION_STATES:
                    closed = await self._async_close_with_watchdog(zone, None, "home_assistant_restart")
                self._record_history(session, "interrupted" if closed else "failed",
                                     "home_assistant_restart" if closed else "home_assistant_restart_close_not_confirmed")
            if interrupted and self.document["mode"] != "fault":
                self.document["mode"] = "stopped"
            # Also catches a stale enabled snapshot if a compensating fault save
            # failed during an earlier recovery. No opening commands are issued.
            if self.document["mode"] == "enabled" and self._unsafe_recovery_actuators():
                self.document["mode"] = "fault"
                self._record_history({}, "failed", "startup_actuator_not_closed")
            if interrupted or legacy_blocked or self.document["mode"] == "fault":
                # Close interrupted valves before attempting any recovery write.
                await self._async_persist()
            self._install_runtime_listeners()
            self._recovering = False
        self._notify_subscribers()

    def _assert_recovery_complete(self) -> None:
        if self._recovering:
            raise IrrigationOperationError("Recupero irrigazione incompleto. Ricarica l'integrazione prima di riattivare.")

    def _unsafe_recovery_actuators(self) -> list[str]:
        return [entity_id for entity_id in self._migration_actuator_ids(self.document)
                if not self._actuator_matches(self.hass.states.get(entity_id), False)]

    def _assert_recovery_actuators_closed(self) -> None:
        unsafe = self._unsafe_recovery_actuators()
        if unsafe:
            raise IrrigationOperationError(
                f"Impossibile riattivare: verifica e chiudi manualmente {', '.join(unsafe)}."
            )

    async def async_shutdown(self) -> None:
        """Stop listeners and safely close manager-owned sessions."""
        try:
            await self.async_stop_all(None, reason="integration_unload")
        except Exception:
            _LOGGER.exception("Unable to complete irrigation shutdown cleanly")
        self._clear_runtime_listeners()
        self._cancel_all_timers()

    @property
    def revision(self) -> int:
        return int(self.document.get("revision", 0))

    def _zone(self, zone_id: str) -> dict[str, Any] | None:
        return next((zone for zone in self.document["zones"] if zone["id"] == zone_id), None)

    def _zone_for_entity(self, entity_id: str) -> dict[str, Any] | None:
        return next((zone for zone in self.document["zones"] if zone["entityId"] == entity_id), None)

    def _program(self, program_id: str) -> dict[str, Any] | None:
        return next((program for program in self.document["programs"] if program["id"] == program_id), None)

    def _effective_minutes(self, base_minutes: int) -> int:
        maximum = int(self.document["settings"]["maximumManualDurationMin"])
        percent = int(self.document["settings"]["seasonalPercent"])
        return max(1, min(maximum, (base_minutes * percent + 50) // 100))

    @staticmethod
    def _occurrence_id(program: dict[str, Any], local_date: str) -> str:
        return f"program:{program['id']}:{local_date}:{program['startTime']}"

    def _program_visible(self, program: dict[str, Any], user: User | None) -> bool:
        return all(
            (zone := self._zone(step["zoneId"])) is not None
            and self._can_read(user, zone["entityId"])
            for step in program["zones"]
        )

    def _program_controllable(self, program: dict[str, Any], user: User | None) -> bool:
        return all(
            (zone := self._zone(step["zoneId"])) is not None
            and (user is None or user.is_admin
                 or user.permissions.check_entity(zone["entityId"], POLICY_CONTROL))
            for step in program["zones"]
        )

    def _run_visible(self, run: dict[str, Any], user: User | None) -> bool:
        return all(
            (zone := self._zone(str(step.get("zoneId", "")))) is not None
            and self._can_read(user, zone["entityId"])
            for step in run.get("zones", [])
        )

    def _next_program_runs(self, user: User | None) -> list[dict[str, Any]]:
        now = dt_util.as_local(dt_util.utcnow())
        timezone = dt_util.get_time_zone(self.hass.config.time_zone)
        if timezone is None:
            return []
        results = []
        skipped = {item.get("occurrenceId") for item in self.document["skips"]}
        for program in self.document["programs"]:
            if not program["enabled"] or not self._program_visible(program, user):
                continue
            hour, minute = (int(part) for part in program["startTime"].split(":"))
            for offset in range(15):
                day = now.date() + timedelta(days=offset)
                token = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")[day.weekday()]
                if token not in program["days"]:
                    continue
                scheduled_at = datetime.combine(day, time(hour, minute), tzinfo=timezone)
                occurrence_id = self._occurrence_id(program, day.isoformat())
                if scheduled_at <= now or occurrence_id in skipped:
                    continue
                steps = [{"zoneId": step["zoneId"], "baseMinutes": step["minutes"],
                          "minutes": self._effective_minutes(step["minutes"])}
                         for step in program["zones"]]
                results.append({
                    "programId": program["id"], "programName": program["name"],
                    "occurrenceId": occurrence_id, "scheduledAt": scheduled_at.isoformat(),
                    "zones": steps, "totalMinutes": sum(step["minutes"] for step in steps),
                })
                break
        return sorted(results, key=lambda item: (item["scheduledAt"], item["programId"]))

    def _can_read(self, user: User | None, entity_id: str) -> bool:
        return user is None or user.is_admin or (
            bool(entity_id) and user.permissions.check_entity(entity_id, POLICY_READ)
        )

    def _assert_control(self, user: User | None, entity_id: str) -> None:
        if user is not None and not user.is_admin and not user.permissions.check_entity(entity_id, POLICY_CONTROL):
            raise IrrigationPermissionError("Permesso Home Assistant insufficiente per questa zona.")

    def configuration_for_user(self, user: User | None) -> dict[str, Any]:
        """Return configuration filtered through the authenticated HA identity."""
        result = deepcopy({key: self.document[key] for key in (
            "schema", "version", "revision", "updatedAt", "updatedByUserId", "mode",
            "settings", "sources", "zones", "programs", "legacyAutomations",
        )})
        if user is None or user.is_admin:
            migration = self.document.get("legacyMigration", {})
            if (migration.get("status") in {"pending", "failed"}
                    and migration.get("baseRevision") == self.revision
                    and isinstance(migration.get("configuration"), dict)):
                result["legacyMigrationProposal"] = deepcopy(migration["configuration"])
            return result
        result["zones"] = [zone for zone in result["zones"] if self._can_read(user, zone["entityId"])]
        result["programs"] = [program for program in result["programs"] if self._program_visible(program, user)]
        readable_ids = {
            entity_id for entity_id in result["sources"].values()
            if entity_id and self._can_read(user, entity_id)
        }
        result["sources"] = {
            key: entity_id if entity_id in readable_ids else ""
            for key, entity_id in result["sources"].items()
        }
        rain_id = result["settings"].get("rainSensorEntityId", "")
        if rain_id and not self._can_read(user, rain_id):
            result["settings"]["rainSensorEntityId"] = ""
        result["legacyAutomations"] = []
        return result

    def state_for_user(self, user: User | None) -> dict[str, Any]:
        """Build the push snapshot consumed by Domus UI."""
        visible_zone_ids = {
            zone["id"] for zone in self.document["zones"]
            if self._can_read(user, zone["entityId"])
        }
        sessions = [
            deepcopy(session) for session in self.document.get("sessions", [])
            if isinstance(session, dict)
            and session.get("state") in VISIBLE_SESSION_STATES
            and session.get("zoneId") in visible_zone_ids
        ]
        registry = er.async_get(self.hass)
        legacy_automations = [
            entity_id
            for entity_id in self.document.get("legacyAutomations", [])
            if registry.async_get(entity_id) is not None
        ]
        legacy_entries = [registry.async_get(entity_id) for entity_id in legacy_automations]
        legacy_visible = [
            entry.entity_id
            for entry in legacy_entries
            if entry is not None and entry.disabled_by is None
        ]
        legacy_missing_states = [
            entity_id
            for entity_id in legacy_visible
            if self.hass.states.get(entity_id) is None
        ]
        return {
            "available": True,
            "legacyMigrationRequired": not self._legacy_safe(),
            "legacyMigrationStatus": self.document.get("legacyMigration", {}).get("status"),
            "legacyAutomationsManualRecovery": [item["entityId"] for item in self._legacy_inventory()
                                                if item["disabledBy"] is not None]
                if user is None or user.is_admin else [],
            "revision": self.revision,
            "mode": self.document["mode"],
            "rain": self._rain_status(),
            "sessions": sessions,
            "programRuns": [deepcopy(run) for run in self.document["programRuns"]
                            if self._run_visible(run, user)],
            "nextRuns": self._next_program_runs(user),
            "skips": [deepcopy(item) for item in self.document["skips"]
                      if (program := self._program(str(item.get("programId", "")))) is not None
                      and self._program_visible(program, user)],
            "history": [
                deepcopy(item) for item in self.document.get("history", [])[-50:]
                if (
                    (user is None or user.is_admin
                     or ((program := self._program(str(item["programId"]))) is not None
                         and self._program_visible(program, user)))
                    if item.get("programId")
                    else item.get("zoneId") in visible_zone_ids or item.get("zoneId") is None
                )
            ],
            "serverTime": utc_now_iso(),
            "legacyAutomations": deepcopy(legacy_automations) if user is None or user.is_admin else [],
            "legacyAutomationsReadyForRemoval": (
                bool(legacy_automations)
                and len(legacy_visible) == len(legacy_automations)
                and not legacy_missing_states
            ) if user is None or user.is_admin else False,
            "legacyAutomationsRequireRestart": False,
        }

    def async_subscribe(self, subscriber: Callable[[dict[str, Any]], None]) -> Callable[[], None]:
        self._subscribers.add(subscriber)

        @callback
        def unsubscribe() -> None:
            self._subscribers.discard(subscriber)

        return unsubscribe

    @callback
    def _notify_subscribers(self) -> None:
        for subscriber in tuple(self._subscribers):
            subscriber({"changed": True})

    async def async_save_configuration(
        self,
        configuration: Any,
        expected_revision: int | None,
        user: User,
        *,
        migrate_legacy: bool = False,
    ) -> dict[str, Any]:
        """Validate and persist configuration with optimistic concurrency."""
        if not user.is_admin:
            raise IrrigationPermissionError("Solo Owner e Admin possono configurare l’irrigazione.")
        if migrate_legacy:
            raise IrrigationOperationError("Apri l’anteprima e conferma la migrazione in Irrigazione. Aggiorna Domus UI.")
        normalized = normalize_configuration(configuration)
        async with self._lock:
            if (not isinstance(configuration, dict) or "programs" not in configuration) and (
                self.document["programs"] != legacy_programs_from_zones(self.document["zones"])
            ):
                raise IrrigationConflictError("Aggiorna Domus UI prima di modificare i programmi irrigazione.")
            if expected_revision is None:
                if self.revision != 0:
                    raise IrrigationConflictError("La configurazione è già stata modificata.")
            elif expected_revision != self.revision:
                raise IrrigationConflictError("È disponibile una configurazione più recente.")
            self._assert_configuration_safe_during_sessions(normalized)
            next_document = deepcopy(self.document)
            next_document.update(normalized)
            next_document["revision"] = self.revision + 1
            next_document["updatedAt"] = utc_now_iso()
            next_document["updatedByUserId"] = user.id
            zone_ids = {zone["id"] for zone in normalized["zones"]}
            program_ids = {program["id"] for program in normalized["programs"]}
            next_document["sessions"] = [session for session in self.document.get("sessions", [])
                                         if isinstance(session, dict) and session.get("zoneId") in zone_ids]
            next_document["skips"] = [item for item in self.document["skips"] if item.get("programId") in program_ids]
            await self._async_commit_document(next_document)
            self._install_runtime_listeners()
        self._notify_subscribers()
        return self.configuration_for_user(user)

    # Kept as they are by a fresh start: they record what Domus did to the old automations.
    _LEGACY_KEYS = ("legacyAutomations", "legacyMigrationCompleted", "legacyMigration", "legacyRegistryDisables")

    def export_for_reset(self) -> dict[str, Any]:
        document = deepcopy(self.document)
        document["sessions"] = []
        document["programRuns"] = []
        return document

    async def _async_replace_document(self, document: dict[str, Any], user: User, expected_revision: int | None) -> None:
        if user is None or not user.is_admin:
            raise IrrigationPermissionError("Solo Owner e Admin possono ripartire da zero con l’irrigazione.")
        # Every open valve is closed first; the stop is recorded in the history being replaced.
        await self.async_stop_all(user, reason="function_reset")
        async with self._lock:
            if expected_revision is not None and expected_revision != self.revision:
                raise IrrigationConflictError("È disponibile una configurazione più recente.")
            if any(isinstance(item, dict) and item.get("state") in VISIBLE_SESSION_STATES
                   for item in self.document.get("sessions", [])):
                raise IrrigationActiveSessionConflictError("Una zona sta ancora annaffiando: riprova fra poco.")
            next_document = deepcopy(document)
            for key in self._LEGACY_KEYS:
                next_document[key] = deepcopy(self.document.get(key, default_document()[key]))
            next_document["sessions"] = []
            next_document["programRuns"] = []
            if next_document.get("mode") == "fault":
                next_document["mode"] = "stopped"
            next_document["revision"] = self.revision + 1
            next_document["updatedAt"] = utc_now_iso()
            next_document["updatedByUserId"] = user.id
            await self._async_commit_document(next_document)
            self._install_runtime_listeners()
        self._notify_subscribers()

    async def async_reset(self, user: User, expected_revision: int | None) -> None:
        """Close the valves, then start from an empty, stopped garden."""
        await self._async_replace_document(default_document(), user, expected_revision)

    async def async_restore(self, document: Any, user: User) -> None:
        """Put a kept garden back; its valves stay closed until the next program."""
        await self._async_replace_document(normalize_stored_document(document), user, None)

    def _assert_configuration_safe_during_sessions(
        self, normalized: dict[str, Any]
    ) -> None:
        """Allow harmless edits while protecting every server-owned session."""
        if self.document["mode"] == "fault":
            next_zones = {zone["id"]: zone for zone in normalized["zones"]}
            if any(zone["id"] not in next_zones or next_zones[zone["id"]]["entityId"] != zone["entityId"]
                   for zone in self.document["zones"]):
                raise IrrigationOperationError("Risolvi il guasto prima di rimuovere zone o cambiare gli attuatori.")
        sessions = [
            session
            for session in self.document.get("sessions", [])
            if isinstance(session, dict)
            and session.get("state") in VISIBLE_SESSION_STATES
        ]
        if not sessions:
            return

        current_settings = self.document["settings"]
        next_settings = normalized["settings"]
        concurrency_fields = {"maxConcurrentZones", "parallelSafetyAcknowledged"}
        if any(current_settings.get(field) != next_settings.get(field) for field in concurrency_fields):
            raise IrrigationActiveSessionConflictError(
                "Arresta o completa i cicli in corso prima di modificare il numero di zone simultanee."
            )

        rain_safety_fields = {
            "rainSensorEnabled",
            "rainSensorEntityId",
            "blockOnRainSensorUnavailable",
            "rainDuringCycle",
        }
        if any(current_settings.get(field) != next_settings.get(field) for field in rain_safety_fields):
            raise IrrigationActiveSessionConflictError(
                "Arresta o completa i cicli in corso prima di modificare le protezioni pioggia."
            )

        current_zones = {zone["id"]: zone for zone in self.document["zones"]}
        next_zones = {zone["id"]: zone for zone in normalized["zones"]}
        for run in self.document["programRuns"]:
            for step in run.get("zones", []):
                zone_id = str(step.get("zoneId", ""))
                current_zone = current_zones.get(zone_id)
                next_zone = next_zones.get(zone_id)
                if next_zone is None or (current_zone is not None and (
                    current_zone.get("entityId") != next_zone.get("entityId")
                    or current_zone.get("enabled") != next_zone.get("enabled")
                )):
                    raise IrrigationActiveSessionConflictError(
                        "Completa o ferma i programmi in corso prima di rimuovere, disabilitare o cambiare le loro zone."
                    )
        for session in sessions:
            zone_id = str(session.get("zoneId", ""))
            current_zone = current_zones.get(zone_id)
            next_zone = next_zones.get(zone_id)
            zone_name = str((current_zone or {}).get("name") or zone_id or "Zona")
            if next_zone is None:
                raise IrrigationActiveSessionConflictError(
                    f"Non puoi rimuovere {zone_name} mentre è attiva, in coda o in pausa."
                )
            if current_zone is not None and current_zone.get("entityId") != next_zone.get("entityId"):
                raise IrrigationActiveSessionConflictError(
                    f"Non puoi cambiare la valvola o lo switch di {zone_name} mentre la zona è attiva, in coda o in pausa."
                )

    async def async_set_mode(self, mode: str, user: User | None) -> dict[str, Any]:
        if mode not in {"enabled", "paused", "stopped"}:
            raise IrrigationValidationError("Modalità irrigazione non valida.")
        if mode == "paused":
            await self.async_pause(user)
        elif mode == "stopped":
            await self.async_stop_all(user)
        else:
            await self.async_resume(user)
        return self.state_for_user(user)

    async def async_start_zone(
        self,
        zone_id: str,
        duration_min: int | None,
        user: User | None,
        *,
        source: str = "manual",
        request_id: str | None = None,
        occurrence_id: str | None = None,
    ) -> dict[str, Any]:
        """Start or queue a bounded irrigation session."""
        self._assert_recovery_complete()
        zone = self._zone(zone_id)
        if zone is None or not zone["enabled"]:
            raise IrrigationOperationError("Zona non configurata o disabilitata.")
        self._assert_control(user, zone["entityId"])
        request_id = (request_id or "")[:160]
        occurrence_id = (occurrence_id or "")[:160]
        if self.document["mode"] != "enabled":
            raise IrrigationOperationError("Il sistema di irrigazione è fermo o in pausa.")
        rain = self._rain_status()
        if rain["blocked"]:
            raise IrrigationOperationError(self._rain_block_message(rain))
        maximum = int(self.document["settings"]["maximumManualDurationMin"])
        requested_duration = zone["baseDuration"] if duration_min is None else duration_min
        if isinstance(requested_duration, bool):
            raise IrrigationValidationError("Durata non valida.")
        try:
            duration = int(requested_duration)
        except (TypeError, ValueError) as err:
            raise IrrigationValidationError("Durata non valida.") from err
        if duration < 1 or duration > maximum:
            raise IrrigationValidationError(f"La durata deve essere compresa tra 1 e {maximum} minuti.")
        session = {
            "id": uuid4().hex,
            "requestId": request_id,
            "occurrenceId": occurrence_id,
            "zoneId": zone_id,
            "entityId": zone["entityId"],
            "source": source if source in {"manual", "schedule", "service", "resume"} else "manual",
            "state": "queued",
            "createdAt": utc_now_iso(),
            "startedAt": None,
            "deadline": None,
            "durationMin": duration,
            "remainingSeconds": duration * 60,
            "reason": None,
            "requestedByUserId": user.id if user is not None else "",
        }
        async with self._lock:
            self._assert_recovery_complete()
            self._assert_legacy_safe()
            if self.document["mode"] != "enabled":
                raise IrrigationOperationError("Il sistema di irrigazione è fermo o in pausa.")
            rain = self._rain_status()
            if rain["blocked"]:
                raise IrrigationOperationError(self._rain_block_message(rain))
            if request_id and request_id in self.document["processedRequests"]:
                existing = next(
                    (item for item in self.document["sessions"] if item.get("requestId") == request_id),
                    None,
                )
                if existing is not None:
                    return deepcopy(existing)
                raise IrrigationOperationError("Richiesta già elaborata.")
            existing_zone_session = next(
                (
                    item
                    for item in self.document["sessions"]
                    if item.get("zoneId") == zone_id
                    and item.get("state") in VISIBLE_SESSION_STATES
                ),
                None,
            )
            if existing_zone_session is not None:
                raise IrrigationOperationError("Questa zona ha già un ciclo attivo o in coda.")
            if occurrence_id and occurrence_id in self.document["processedOccurrences"]:
                raise IrrigationOperationError("Occorrenza già elaborata.")
            if occurrence_id:
                self.document["processedOccurrences"] = (
                    [*self.document["processedOccurrences"], occurrence_id][-MAX_OCCURRENCES:]
                )
            self.document["sessions"].append(session)
            if request_id:
                self.document["processedRequests"] = (
                    [*self.document["processedRequests"], request_id][-MAX_OCCURRENCES:]
                )
            await self._async_persist()
        await self._async_fill_capacity()
        self._notify_subscribers()
        return deepcopy(next(
            (item for item in self.document["sessions"] if item["id"] == session["id"]),
            session,
        ))

    def _program_session(self, run: dict[str, Any]) -> dict[str, Any]:
        index = int(run["zoneIndex"])
        step = run["zones"][index]
        zone = self._zone(step["zoneId"])
        if zone is None:
            raise IrrigationOperationError("Zona del programma non disponibile.")
        return {
            "id": uuid4().hex,
            "requestId": "",
            "occurrenceId": run["occurrenceId"],
            "zoneId": step["zoneId"],
            "entityId": zone["entityId"],
            "source": run["source"],
            "state": "queued",
            "createdAt": utc_now_iso(),
            "startedAt": None,
            "deadline": None,
            "durationMin": step["minutes"],
            "baseDurationMin": step["baseMinutes"],
            "remainingSeconds": step["minutes"] * 60,
            "reason": None,
            "requestedByUserId": run["requestedByUserId"],
            "programRunId": run["id"],
            "programId": run["programId"],
            "programName": run["programName"],
            "programZoneIndex": index + 1,
            "programZoneCount": len(run["zones"]),
        }

    async def async_start_program(
        self,
        program_id: str,
        user: User | None,
        *,
        source: str = "program",
        request_id: str | None = None,
        occurrence_id: str | None = None,
    ) -> dict[str, Any]:
        """Reserve a named run, then use the existing valve and FIFO safeguards."""
        request_id = (request_id or "")[:160]
        occurrence_id = (occurrence_id or "")[:160]
        async with self._lock:
            self._assert_recovery_complete()
            self._assert_legacy_safe()
            if request_id and request_id in self.document["processedRequests"]:
                existing = next((run for run in self.document["programRuns"]
                                 if run.get("requestId") == request_id), None)
                if existing is not None:
                    return deepcopy(existing)
                raise IrrigationOperationError("Richiesta già elaborata.")
            if occurrence_id and occurrence_id in self.document["processedOccurrences"]:
                raise IrrigationOperationError("Occorrenza già elaborata.")
            program = self._program(program_id)
            if program is None or not program["enabled"]:
                raise IrrigationOperationError("Programma non configurato o disabilitato.")
            for step in program["zones"]:
                zone = self._zone(step["zoneId"])
                if zone is None or not zone["enabled"]:
                    raise IrrigationOperationError("Una zona del programma è disabilitata o non disponibile.")
                self._assert_control(user, zone["entityId"])
            if self.document["mode"] != "enabled":
                raise IrrigationOperationError("Il sistema di irrigazione è fermo o in pausa.")
            rain = self._rain_status()
            if rain["blocked"]:
                raise IrrigationOperationError(self._rain_block_message(rain))
            if any(run["programId"] == program_id for run in self.document["programRuns"]):
                raise IrrigationOperationError("Questo programma è già in esecuzione.")
            run = {
                "id": uuid4().hex,
                "programId": program_id,
                "programName": program["name"],
                "source": source if source in {"program", "schedule", "service"} else "program",
                "state": "queued",
                "zoneIndex": 0,
                "zones": [{"zoneId": step["zoneId"], "baseMinutes": step["minutes"],
                           "minutes": self._effective_minutes(step["minutes"])}
                          for step in program["zones"]],
                "createdAt": utc_now_iso(),
                "requestId": request_id,
                "occurrenceId": occurrence_id,
                "requestedByUserId": user.id if user is not None else "",
            }
            self.document["programRuns"].append(run)
            self.document["sessions"].append(self._program_session(run))
            if request_id:
                self.document["processedRequests"] = (
                    [*self.document["processedRequests"], request_id][-MAX_OCCURRENCES:]
                )
            if occurrence_id:
                self.document["processedOccurrences"] = (
                    [*self.document["processedOccurrences"], occurrence_id][-MAX_OCCURRENCES:]
                )
            await self._async_persist()
        await self._async_fill_capacity()
        self._notify_subscribers()
        return deepcopy(run)

    async def async_skip_next(self, program_id: str | None, user: User | None) -> dict[str, Any]:
        """Skip exactly one future local wall-clock occurrence."""
        async with self._lock:
            candidates = self._next_program_runs(user)
            if program_id:
                candidates = [item for item in candidates if item["programId"] == program_id]
            else:
                candidates = [item for item in candidates
                              if (program := self._program(item["programId"])) is not None
                              and self._program_controllable(program, user)]
            if not candidates:
                raise IrrigationOperationError("Nessun prossimo ciclo da saltare.")
            target = candidates[0]
            program = self._program(target["programId"])
            if program is None:
                raise IrrigationOperationError("Programma non disponibile.")
            for step in program["zones"]:
                zone = self._zone(step["zoneId"])
                if zone is not None:
                    self._assert_control(user, zone["entityId"])
            skip = {
                "id": uuid4().hex,
                "programId": target["programId"],
                "programName": target["programName"],
                "occurrenceId": target["occurrenceId"],
                "scheduledAt": target["scheduledAt"],
                "createdAt": utc_now_iso(),
                "createdByUserId": user.id if user is not None else "",
            }
            self.document["skips"].append(skip)
            await self._async_persist()
        self._notify_subscribers()
        return deepcopy(skip)

    async def async_cancel_skip(self, skip_id: str, user: User | None) -> dict[str, Any]:
        async with self._lock:
            skip = next((item for item in self.document["skips"] if item.get("id") == skip_id), None)
            if skip is None:
                raise IrrigationOperationError("Salto non trovato.")
            scheduled_at = dt_util.parse_datetime(str(skip.get("scheduledAt") or ""))
            if scheduled_at is None or scheduled_at <= dt_util.utcnow():
                raise IrrigationOperationError("Il ciclo è già passato.")
            program = self._program(str(skip["programId"]))
            if program is not None:
                for step in program["zones"]:
                    zone = self._zone(step["zoneId"])
                    if zone is not None:
                        self._assert_control(user, zone["entityId"])
            self.document["skips"].remove(skip)
            await self._async_persist()
        self._notify_subscribers()
        return deepcopy(skip)

    async def async_stop_zone(self, zone_id: str, user: User | None, *, reason: str = "user_stop") -> None:
        zone = self._zone(zone_id)
        if zone is None:
            raise IrrigationOperationError("Zona non configurata.")
        self._assert_control(user, zone["entityId"])
        async with self._lock:
            sessions = [item for item in self.document["sessions"]
                        if item.get("zoneId") == zone_id
                        and (reason not in {"deadline_reached", "actuator_closed_externally"}
                             or item.get("state") in ACTIVE_SESSION_STATES)]
            for session in sessions:
                await self._async_finish_session(session, reason, close_actuator=session.get("state") in ACTIVE_SESSION_STATES)
            await self._async_persist()
        await self._async_fill_capacity()
        self._notify_subscribers()

    async def async_pause(self, user: User | None) -> None:
        self._assert_all_active_control(user)
        async with self._lock:
            if self.document["mode"] != "fault":
                self.document["mode"] = "paused"
            now = dt_util.utcnow()
            for session in list(self.document["sessions"]):
                state = session.get("state")
                if state in ACTIVE_SESSION_STATES:
                    deadline = dt_util.parse_datetime(str(session.get("deadline") or ""))
                    if deadline is not None:
                        session["remainingSeconds"] = max(1, int((deadline - now).total_seconds()))
                    self._cancel_timer(str(session.get("id")))
                    zone = self._zone(str(session.get("zoneId", "")))
                    # Mark the transition before issuing the close command. The
                    # actuator listener must not mistake this intentional close
                    # for an external cancellation and delete the paused session.
                    session["state"] = "closing"
                    if zone is not None and await self._async_close_with_watchdog(zone, user, "paused"):
                        session["state"] = "paused"
                        session["deadline"] = None
                        session["reason"] = "paused"
                        self._set_program_run_state(session, "paused")
                    else:
                        session["state"] = "failed"
                        self._record_history(session, "failed", "close_not_confirmed")
                        self._cancel_program_run(session)
                        self.document["sessions"].remove(session)
                elif state == "queued":
                    self._record_history(session, "skipped", "system_paused")
                    self._cancel_program_run(session)
                    self.document["sessions"].remove(session)
            await self._async_persist()
        self._notify_subscribers()

    async def async_resume(self, user: User | None) -> None:
        async with self._lock:
            self._assert_recovery_complete()
            recovering_fault = self.document["mode"] == "fault"
            self._assert_legacy_safe()
            if recovering_fault and (user is None or not user.is_admin or not user.id):
                raise IrrigationPermissionError("Solo un amministratore autenticato può risolvere il guasto irrigazione.")
            self._assert_all_enabled_control(user)
            self._assert_recovery_actuators_closed()
            next_document = deepcopy(self.document)
            next_document["mode"] = "enabled"
            if recovering_fault:
                for session in next_document["sessions"]:
                    self._record_history(session, "interrupted", "fault_recovery", document=next_document)
                next_document["sessions"] = []
                next_document["programRuns"] = []
            paused = [item for item in next_document["sessions"] if item.get("state") == "paused"]
            for session in paused:
                session["state"] = "queued"
                session["source"] = "resume"
                session["durationMin"] = max(1, int((int(session.get("remainingSeconds", 60)) + 59) / 60))
                for run in next_document["programRuns"]:
                    if run.get("id") == session.get("programRunId"):
                        run["state"] = "queued"
            # Publish enabled only after the durable save AND a second check.
            # Keep self.document latched while Store yields to HA state events.
            await self.store.async_save(deepcopy(next_document))
            try:
                self._assert_recovery_complete()
                self._assert_legacy_safe()
                self._assert_recovery_actuators_closed()
                if not recovering_fault and self.document["mode"] == "fault":
                    raise IrrigationOperationError("Un nuovo guasto ha interrotto la riattivazione.")
            except Exception:
                self.document["mode"] = "fault"
                await self._async_persist()
                raise
            self.document = next_document
            if recovering_fault:
                self._cancel_all_timers()
                for zone in self.document["zones"]:
                    ir.async_delete_issue(self.hass, DOMAIN, f"irrigation_close_{zone['id']}")
        await self._async_fill_capacity()
        self._notify_subscribers()

    async def async_stop_all(self, user: User | None, *, reason: str = "user_stop_all") -> None:
        self._assert_all_active_control(user)
        async with self._lock:
            if self.document["mode"] != "fault":
                self.document["mode"] = "stopped"
            for session in list(self.document.get("sessions", [])):
                await self._async_finish_session(
                    session,
                    reason,
                    close_actuator=session.get("state") in ACTIVE_SESSION_STATES,
                )
            self.document["sessions"] = []
            self.document["programRuns"] = []
            await self._async_persist()
        self._notify_subscribers()

    def _assert_all_active_control(self, user: User | None) -> None:
        for session in self.document.get("sessions", []):
            if session.get("state") in VISIBLE_SESSION_STATES:
                zone = self._zone(str(session.get("zoneId", "")))
                if zone is not None:
                    self._assert_control(user, zone["entityId"])

    def _assert_all_enabled_control(self, user: User | None) -> None:
        """Require control permission for every zone enabled by a global resume."""
        for zone in self.document.get("zones", []):
            if zone.get("enabled") and zone.get("entityId"):
                self._assert_control(user, zone["entityId"])

    async def _async_fill_capacity(self) -> None:
        """Open queued sessions in FIFO order up to the configured capacity."""
        async with self._lock:
            if self._recovering or self.document["mode"] != "enabled" or self._rain_status()["blocked"]:
                return
            self._assert_legacy_safe()
            capacity = int(self.document["settings"]["maxConcurrentZones"])
            active_count = sum(
                item.get("state") in ACTIVE_SESSION_STATES for item in self.document["sessions"]
            )
            active_zone_ids = {str(item.get("zoneId")) for item in self.document["sessions"]
                               if item.get("state") in ACTIVE_SESSION_STATES}
            queued = [item for item in self.document["sessions"] if item.get("state") == "queued"]
            for session in queued:
                if self._recovering or self.document["mode"] != "enabled":
                    break
                if active_count >= capacity:
                    break
                if str(session.get("zoneId")) in active_zone_ids:
                    continue
                zone = self._zone(str(session.get("zoneId", "")))
                if zone is None or not zone["enabled"]:
                    self._record_history(session, "skipped", "zone_unavailable")
                    self._cancel_program_run(session)
                    self.document["sessions"].remove(session)
                    continue
                requested_user = None
                requested_user_id = str(session.get("requestedByUserId") or "")
                if requested_user_id:
                    requested_user = await self.hass.auth.async_get_user(requested_user_id)
                    if requested_user is None:
                        self._record_history(session, "skipped", "requesting_user_missing")
                        self._cancel_program_run(session)
                        self.document["sessions"].remove(session)
                        continue
                    try:
                        self._assert_control(requested_user, zone["entityId"])
                    except IrrigationPermissionError:
                        self._record_history(session, "skipped", "permission_revoked")
                        self._cancel_program_run(session)
                        self.document["sessions"].remove(session)
                        continue
                session["state"] = "opening"
                await self._async_persist()
                self._assert_legacy_safe()
                if self.document["mode"] != "enabled":
                    return
                if not await self._async_set_actuator(
                    zone,
                    True,
                    requested_user,
                ):
                    session["state"] = "failed"
                    safely_closed = await self._async_close_with_watchdog(
                        zone, None, "open_not_confirmed"
                    )
                    reason = (
                        "open_not_confirmed_safely_closed"
                        if safely_closed
                        else "open_not_confirmed_close_failed"
                    )
                    session["reason"] = reason
                    self._record_history(session, "failed", reason)
                    self._cancel_program_run(session)
                    self.document["sessions"].remove(session)
                    continue
                now = dt_util.utcnow()
                remaining = max(1, int(session.get("remainingSeconds", int(session["durationMin"]) * 60)))
                session["state"] = "running"
                session["startedAt"] = now.isoformat()
                session["deadline"] = (now + timedelta(seconds=remaining)).isoformat()
                session["reason"] = None
                self._schedule_session_stop(session)
                self._set_program_run_state(session, "running")
                active_zone_ids.add(str(session["zoneId"]))
                active_count += 1
            await self._async_persist()
        self._notify_subscribers()

    def _schedule_session_stop(self, session: dict[str, Any]) -> None:
        session_id = str(session["id"])
        self._cancel_timer(session_id)
        seconds = max(1, int(session.get("remainingSeconds", 60)))

        async def stop_after_deadline(_now: datetime) -> None:
            current = next((item for item in self.document["sessions"] if item.get("id") == session_id), None)
            if current is None or current.get("state") != "running":
                return
            await self.async_stop_zone(str(current["zoneId"]), None, reason="deadline_reached")

        self._session_timers[session_id] = async_call_later(self.hass, seconds, stop_after_deadline)

    def _cancel_timer(self, session_id: str) -> None:
        cancel = self._session_timers.pop(session_id, None)
        if cancel is not None:
            cancel()

    def _cancel_all_timers(self) -> None:
        for cancel in self._session_timers.values():
            cancel()
        self._session_timers.clear()

    async def _async_finish_session(self, session: dict[str, Any], reason: str, *, close_actuator: bool) -> None:
        self._cancel_timer(str(session.get("id", "")))
        zone = self._zone(str(session.get("zoneId", "")))
        final_state = "interrupted" if reason in {"integration_unload", "home_assistant_restart"} else "completed"
        if close_actuator and zone is not None:
            # Suppress the external-close path while Domus Core itself is
            # deliberately closing the actuator.
            session["state"] = "closing"
            if not await self._async_close_with_watchdog(zone, None, reason):
                final_state = "failed"
        self._record_history(session, final_state, reason)
        if session in self.document["sessions"]:
            self.document["sessions"].remove(session)
        run = self._program_run_for_session(session)
        if run is not None:
            if reason == "deadline_reached" and final_state == "completed" and not self._rain_status()["blocked"]:
                next_index = int(run["zoneIndex"]) + 1
                if next_index < len(run["zones"]):
                    run["zoneIndex"] = next_index
                    run["state"] = "queued"
                    self.document["sessions"].append(self._program_session(run))
                else:
                    self.document["programRuns"].remove(run)
            else:
                if reason == "deadline_reached" and self._rain_status()["blocked"]:
                    self._record_history({"programId": run["programId"], "programName": run["programName"],
                                          "source": run["source"]}, "skipped",
                                         self._rain_status()["reason"] or "rain_detected")
                self.document["programRuns"].remove(run)

    def _program_run_for_session(self, session: dict[str, Any]) -> dict[str, Any] | None:
        run_id = session.get("programRunId")
        return next((run for run in self.document["programRuns"] if run.get("id") == run_id), None) if run_id else None

    def _set_program_run_state(self, session: dict[str, Any], state: str) -> None:
        run = self._program_run_for_session(session)
        if run is not None:
            run["state"] = state

    def _cancel_program_run(self, session: dict[str, Any]) -> None:
        run = self._program_run_for_session(session)
        if run is not None:
            self.document["programRuns"].remove(run)

    def _record_history(
        self, session: dict[str, Any], state: str, reason: str,
        *, document: dict[str, Any] | None = None,
    ) -> None:
        target = self.document if document is None else document
        target["history"] = [*target.get("history", []), {
            "sessionId": session.get("id"),
            "zoneId": session.get("zoneId"),
            "programId": session.get("programId"),
            "programName": session.get("programName"),
            "programRunId": session.get("programRunId"),
            "programZoneIndex": session.get("programZoneIndex"),
            "programZoneCount": session.get("programZoneCount"),
            "source": session.get("source"),
            "state": state,
            "reason": reason,
            "at": utc_now_iso(),
        }][-MAX_HISTORY:]

    async def _async_set_actuator(
        self,
        zone: dict[str, Any],
        turn_on: bool,
        user: User | None,
        *,
        context_user_id: str | None = None,
    ) -> bool:
        entity_id = zone["entityId"]
        if turn_on:
            self._assert_recovery_complete()
            self._assert_legacy_safe()
            if self.document["mode"] != "enabled":
                raise IrrigationOperationError("Il guasto o l'arresto irrigazione impedisce l'apertura.")
            running = set()
            for session in self.document["sessions"]:
                zone_entity = (self._zone(str(session.get("zoneId", ""))) or {}).get("entityId", "")
                running_entity = session.get("entityId") or zone_entity
                if session.get("state") == "running" and self._actuator_matches(self.hass.states.get(running_entity), True):
                    running.add(running_entity)
            if set(self._unsafe_recovery_actuators()) - running:
                self.document["mode"] = "fault"
                self._record_history({}, "failed", "unowned_actuator_not_closed")
                await self._async_persist()
                return False
        domain = entity_id.split(".", 1)[0]
        self._assert_control(user, entity_id)
        state = self.hass.states.get(entity_id)
        if state is None or state.state in {STATE_UNAVAILABLE, STATE_UNKNOWN}:
            return False
        service = (
            "open_valve" if turn_on else "close_valve"
        ) if domain == "valve" else ("turn_on" if turn_on else "turn_off")
        audit_user_id = user.id if user is not None else context_user_id
        context = Context(user_id=audit_user_id) if audit_user_id else None
        try:
            await self.hass.services.async_call(
                domain,
                service,
                {ATTR_ENTITY_ID: entity_id},
                blocking=True,
                context=context,
            )
        except Exception:  # Home Assistant integrations expose heterogeneous errors.
            _LOGGER.exception("Irrigation actuator command failed for %s", entity_id)
            return False
        return await self._async_wait_for_actuator(entity_id, turn_on)

    async def _async_wait_for_actuator(self, entity_id: str, turn_on: bool) -> bool:
        if self._actuator_matches(self.hass.states.get(entity_id), turn_on):
            return True
        future: asyncio.Future[bool] = self.hass.loop.create_future()

        @callback
        def state_changed(event: Event) -> None:
            new_state = event.data.get("new_state")
            if self._actuator_matches(new_state, turn_on) and not future.done():
                future.set_result(True)

        unsubscribe = async_track_state_change_event(self.hass, [entity_id], state_changed)
        try:
            async with asyncio.timeout(ACTUATOR_CONFIRM_TIMEOUT):
                return await future
        except TimeoutError:
            return False
        finally:
            unsubscribe()

    @staticmethod
    def _actuator_matches(state: State | None, turn_on: bool) -> bool:
        if state is None:
            return False
        normalized = state.state.lower()
        if turn_on:
            return normalized in {"on", "open"}
        return normalized in {"off", "closed"}

    async def _async_close_with_watchdog(
        self,
        zone: dict[str, Any],
        user: User | None,
        reason: str,
    ) -> bool:
        for delay in CLOSE_RETRY_DELAYS:
            if delay:
                await asyncio.sleep(delay)
            if await self._async_set_actuator(zone, False, user):
                ir.async_delete_issue(self.hass, DOMAIN, f"irrigation_close_{zone['id']}")
                return True
        self.document["mode"] = "fault"
        ir.async_create_issue(
            self.hass,
            DOMAIN,
            f"irrigation_close_{zone['id']}",
            is_fixable=False,
            is_persistent=True,
            severity=ir.IssueSeverity.ERROR,
            translation_key="irrigation_close_failed",
            translation_placeholders={"zone": zone["name"], "reason": reason},
        )
        _LOGGER.error("Unable to confirm closure of irrigation zone %s", zone["id"])
        return False

    def _rain_status(self) -> dict[str, Any]:
        settings = self.document["settings"]
        if not settings["rainSensorEnabled"]:
            return {"enabled": False, "active": False, "available": True, "blocked": False, "reason": None}
        entity_id = settings["rainSensorEntityId"]
        state = self.hass.states.get(entity_id)
        available = state is not None and state.state not in {STATE_UNKNOWN, STATE_UNAVAILABLE}
        active = available and state.state.lower() in RAIN_ACTIVE_STATES
        blocked = active or (not available and settings["blockOnRainSensorUnavailable"])
        reason = "rain_detected" if active else "rain_sensor_unavailable" if blocked else None
        return {"enabled": True, "active": active, "available": available, "blocked": blocked, "reason": reason}

    @staticmethod
    def _rain_block_message(rain: dict[str, Any]) -> str:
        if rain.get("reason") == "rain_sensor_unavailable":
            return "Avvio bloccato: il sensore pioggia non è disponibile."
        if rain.get("reason") == "rain_detected":
            return "Avvio bloccato: è stata rilevata pioggia."
        return "Avvio bloccato dalla protezione pioggia."

    def _clear_runtime_listeners(self) -> None:
        for unsubscribe in self._listeners:
            unsubscribe()
        self._listeners.clear()

    def _install_runtime_listeners(self) -> None:
        self._clear_runtime_listeners()
        self._listeners.append(self.hass.bus.async_listen("state_changed", self._on_legacy_change))
        self._listeners.append(self.hass.bus.async_listen("entity_registry_updated", self._on_legacy_change))
        entity_ids = [zone["entityId"] for zone in self.document["zones"]]
        rain_id = self.document["settings"].get("rainSensorEntityId", "")
        if entity_ids:
            self._listeners.append(async_track_state_change_event(self.hass, entity_ids, self._on_actuator_change))
        if rain_id:
            self._listeners.append(async_track_state_change_event(self.hass, [rain_id], self._on_rain_change))
        for start_time in sorted({program["startTime"] for program in self.document["programs"]}):
            hour, minute = (int(part) for part in start_time.split(":"))
            self._listeners.append(async_track_time_change(self.hass, self._on_schedule_time, hour=hour, minute=minute, second=0))

    @callback
    def _on_schedule_time(self, now: datetime) -> None:
        local_now = dt_util.as_local(now)
        day = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")[local_now.weekday()]
        current_time = local_now.strftime("%H:%M")
        for program in self.document["programs"]:
            if not program["enabled"] or day not in program["days"] or current_time != program["startTime"]:
                continue
            occurrence_id = self._occurrence_id(program, local_now.date().isoformat())
            self.hass.async_create_task(self._async_start_scheduled_program(program["id"], occurrence_id))

    async def _async_start_scheduled_program(self, program_id: str, occurrence_id: str) -> None:
        async with self._lock:
            if occurrence_id in self.document["processedOccurrences"]:
                return
            skip = next((item for item in self.document["skips"]
                         if item.get("occurrenceId") == occurrence_id), None)
            if skip is not None:
                self.document["skips"].remove(skip)
                self.document["processedOccurrences"] = (
                    [*self.document["processedOccurrences"], occurrence_id][-MAX_OCCURRENCES:]
                )
                self._record_history({"programId": program_id, "programName": skip["programName"],
                                      "source": "schedule"}, "skipped", "user_skip")
                await self._async_persist()
                self._notify_subscribers()
                return
        try:
            await self.async_start_program(program_id, None, source="schedule", occurrence_id=occurrence_id)
        except IrrigationError as err:
            async with self._lock:
                if occurrence_id in self.document["processedOccurrences"]:
                    return
                self.document["processedOccurrences"] = (
                    [*self.document["processedOccurrences"], occurrence_id][-MAX_OCCURRENCES:]
                )
                program = self._program(program_id)
                reason = (
                    "system_stopped" if self.document["mode"] == "stopped" else
                    "system_paused" if self.document["mode"] == "paused" else
                    "system_fault" if self.document["mode"] == "fault" else
                    self._rain_status()["reason"] or err.code
                )
                self._record_history({"programId": program_id,
                                      "programName": program["name"] if program else program_id,
                                      "source": "schedule"}, "skipped", reason)
                await self._async_persist()
            self._notify_subscribers()

    async def _async_persist_and_notify(self) -> None:
        async with self._lock:
            await self._async_persist()
        self._notify_subscribers()

    @callback
    def _on_rain_change(self, _event: Event) -> None:
        rain = self._rain_status()
        self._notify_subscribers()
        if not rain["blocked"]:
            return
        self.hass.async_create_task(self._async_interrupt_for_rain(
            stop_active=(
                rain["reason"] == "rain_sensor_unavailable"
                or self.document["settings"]["rainDuringCycle"] == "stop_immediately"
            )
        ))

    async def _async_interrupt_for_rain(self, *, stop_active: bool) -> None:
        rain_reason = self._rain_status()["reason"] or "rain_detected"
        async with self._lock:
            for session in list(self.document["sessions"]):
                if stop_active and session.get("state") in ACTIVE_SESSION_STATES:
                    await self._async_finish_session(session, rain_reason, close_actuator=True)
                elif session.get("state") == "queued":
                    self._record_history(session, "skipped", rain_reason)
                    self._cancel_program_run(session)
                    self.document["sessions"].remove(session)
            await self._async_persist()
        self._notify_subscribers()

    @callback
    def _on_actuator_change(self, event: Event) -> None:
        entity_id = str(event.data.get("entity_id", ""))
        zone = self._zone_for_entity(entity_id)
        if zone is None:
            return
        active = next((
            item for item in self.document["sessions"]
            if item.get("zoneId") == zone["id"] and item.get("state") in ACTIVE_SESSION_STATES
        ), None)
        new_state = event.data.get("new_state")
        if active is not None and active.get("state") == "running" and self._actuator_matches(new_state, False):
            self.hass.async_create_task(self.async_stop_zone(zone["id"], None, reason="actuator_closed_externally"))
        elif (
            active is not None
            and active.get("state") == "running"
            and (
                new_state is None
                or new_state.state in {STATE_UNKNOWN, STATE_UNAVAILABLE}
            )
        ):
            self.hass.async_create_task(
                self._async_handle_actuator_unavailable(zone, active)
            )
        self._notify_subscribers()

    async def _async_handle_actuator_unavailable(
        self, zone: dict[str, Any], session: dict[str, Any]
    ) -> None:
        """Fail closed when an actuator disappears during a managed cycle."""
        async with self._lock:
            if session not in self.document["sessions"] or session.get("state") != "running":
                return
            self._cancel_timer(str(session.get("id", "")))
            session["state"] = "failed"
            session["reason"] = "actuator_unavailable"
            self._record_history(session, "failed", "actuator_unavailable")
            self._cancel_program_run(session)
            self.document["sessions"].remove(session)
            # The state is unknown, so closure cannot be proven. The regular
            # watchdog retries and creates the persistent Repair issue.
            await self._async_close_with_watchdog(
                zone, None, "actuator_unavailable"
            )
            await self._async_persist()
        self._notify_subscribers()

    async def _async_persist(self) -> None:
        snapshot = deepcopy(self.document)
        await self.store.async_save(snapshot)
        if self.document["mode"] == "fault" and snapshot["mode"] != "fault":
            await self.store.async_save(deepcopy(self.document))

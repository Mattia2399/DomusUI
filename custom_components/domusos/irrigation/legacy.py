"""Explicit legacy handover. No registry re-enable or global automation reload."""

from __future__ import annotations

from copy import deepcopy
from time import monotonic
from uuid import uuid4

from homeassistant.components.automation import entities_in_automation
from homeassistant.core import Context, callback
from homeassistant.helpers import entity_registry as er

from .models import (
    IrrigationConflictError,
    IrrigationOperationError,
    IrrigationPermissionError,
    normalize_configuration,
    utc_now_iso,
)


class LegacyMigrationMixin:
    """Shared lock/document belong to IrrigationManager, including all handovers."""

    def _legacy_inventory(self):
        registry = er.async_get(self.hass)
        known = set(self.document.get("legacyAutomations", []))
        known.update(item["entityId"] for item in self.document.get("legacyMigration", {}).get("automations", [])
                     if isinstance(item, dict) and isinstance(item.get("entityId"), str))
        entries = [entry for entry in registry.entities.values()
                   if entry.entity_id.startswith("automation.") and (
                       str(entry.unique_id or "").startswith("irrigation_")
                       or entry.entity_id in known)]
        result = []
        for entry in entries:
            state = self.hass.states.get(entry.entity_id)
            result.append({
                "entityId": entry.entity_id,
                "registryId": entry.id,
                "uniqueId": str(entry.unique_id or ""),
                "name": (state.attributes.get("friendly_name") if state else None)
                        or entry.name or entry.original_name or entry.entity_id,
                "disabledBy": str(entry.disabled_by) if entry.disabled_by is not None else None,
                "state": state.state if state else None,
            })
        for entity_id in known - {item["entityId"] for item in result}:
            state = self.hass.states.get(entity_id)
            if state is not None:
                # Registry deletion is not proof that a still-loaded automation
                # has stopped. Keep this orphan in the safety inventory.
                result.append({"entityId": entity_id, "registryId": None, "uniqueId": "",
                               "name": state.attributes.get("friendly_name") or entity_id,
                               "disabledBy": None, "state": state.state})
        return sorted(result, key=lambda item: item["entityId"])

    @staticmethod
    def _legacy_inactive(item):
        # A registry-disabled entity may have no runtime state at all. An enabled
        # entry without a state is unknown, never proof that its triggers are off.
        return item["state"] == "off" or (
            item["disabledBy"] is not None and item["state"] != "on"
        )

    @staticmethod
    def _unverifiable_legacy(inventory):
        return [item["entityId"] for item in inventory if item["registryId"] is None
                or (item["disabledBy"] is None and item["state"] not in {"on", "off"})]

    def _legacy_safe(self):
        if self.document.get("legacyMigration", {}).get("status") in {"pending", "failed"}:
            return False
        inventory = self._legacy_inventory()
        if not inventory:
            return True
        known = set(self.document.get("legacyAutomations", []))
        durable_handover = self.document.get("legacyMigration", {}).get("status") == "verified"
        return self.document.get("legacyMigrationCompleted", False) and all(
            item["entityId"] in known and self._legacy_inactive(item)
            and (not durable_handover or item["disabledBy"] is not None) for item in inventory
        )

    def _assert_legacy_safe(self):
        if not self._legacy_safe():
            if self.document["mode"] == "enabled":
                self._latch_legacy_conflict()
            raise IrrigationOperationError(
                "Il Core resta fermo. Un amministratore deve verificare e confermare "
                "la migrazione delle automazioni precedenti in Irrigazione."
            )

    async def _async_commit_document(self, document):
        """Do not expose a new configuration/revision before its durable save."""
        if self.document["mode"] == "fault":
            document["mode"] = "fault"
        await self.store.async_save(deepcopy(document))
        if self.document["mode"] == "fault" and document["mode"] != "fault":
            document["mode"] = "fault"
            await self.store.async_save(deepcopy(document))
        self.document = document

    @staticmethod
    def _require_migration_admin(user):
        if user is None or not user.is_admin or not user.id:
            raise IrrigationPermissionError("La migrazione richiede un amministratore autenticato.")

    def _migration_actuator_ids(self, configuration):
        entity_ids = {zone["entityId"] for zone in [*self.document["zones"], *configuration["zones"]]
                      if zone.get("entityId")}
        entity_ids.update(entity_id for entity_id in self.document.get("legacyMigration", {}).get("actuatorIds", [])
                          if isinstance(entity_id, str) and entity_id.startswith(("switch.", "valve.")))
        for item in self._legacy_inventory():
            entity_ids.update(entity_id for entity_id in entities_in_automation(self.hass, item["entityId"])
                              if entity_id.startswith(("switch.", "valve.")))
        return sorted(entity_ids)

    def _migration_open_actuators(self, configuration):
        return sorted(entity_id for entity_id in self._migration_actuator_ids(configuration)
                      if not self._actuator_matches(self.hass.states.get(entity_id), False))

    async def async_preview_legacy_migration(self, configuration, expected_revision, user):
        self._require_migration_admin(user)
        normalized = normalize_configuration(configuration)
        async with self._lock:
            self._require_migration_admin(user)
            if expected_revision != self.revision:
                raise IrrigationConflictError("La configurazione è cambiata. Riapri l’anteprima.")
            inventory = self._legacy_inventory()
            token = uuid4().hex
            # Preview is read-only and expires, including when the page is closed.
            self._migration_previews = {key: value for key, value in self._migration_previews.items()
                                        if value["expires"] > monotonic()}
            if len(self._migration_previews) >= 32:
                self._migration_previews.pop(next(iter(self._migration_previews)))
            self._migration_previews[token] = {
                "userId": user.id, "revision": self.revision, "configuration": normalized,
                "inventory": inventory, "actuatorIds": self._migration_actuator_ids(normalized),
                "expires": monotonic() + 300,
            }
            return {
                "token": token, "revision": self.revision, "automations": inventory,
                "blockingActuators": self._migration_open_actuators(normalized),
                "unverifiableAutomations": self._unverifiable_legacy(inventory),
                "activeSessions": bool(self.document["sessions"]),
            }

    def _legacy_entry_matches(self, item):
        entry = er.async_get(self.hass).async_get(item["entityId"])
        return entry is not None and entry.id == item["registryId"] and entry.unique_id == item["uniqueId"]

    async def _async_disable_owned_registry_entry(self, entity_id, operation_id, expected):
        registry = er.async_get(self.hass)
        entry = registry.async_get(entity_id)
        if not self._legacy_entry_matches(expected):
            raise IrrigationConflictError("L’identità dell’automazione è cambiata durante la migrazione.")
        if entry.disabled_by is not None:
            return  # Preserve every external disable, including historical INTEGRATION.
        record = {
            "entityId": entity_id, "registryId": entry.id, "uniqueId": entry.unique_id,
            "operationId": operation_id, "previousDisabledBy": None,
            "disabledByUserId": self.document.get("legacyMigration", {}).get("confirmedByUserId", ""),
            "appliedDisabledBy": "user", "status": "intent", "recordedAt": utc_now_iso(),
        }
        next_document = deepcopy(self.document)
        next_document.setdefault("legacyRegistryDisables", []).append(record)
        await self._async_commit_document(next_document)
        # There was an await: never overwrite a disable/identity changed meanwhile.
        current = registry.async_get(entity_id)
        if not self._legacy_entry_matches(expected):
            raise IrrigationConflictError("L’identità dell’automazione è cambiata durante la migrazione.")
        if current.disabled_by is not None:
            return
        registry.async_update_entity(entity_id, disabled_by=er.RegistryEntryDisabler.USER)
        next_document = deepcopy(self.document)
        next_document["legacyRegistryDisables"][-1]["status"] = "applied"
        await self._async_commit_document(next_document)

    async def async_confirm_legacy_migration(self, token, user, *, confirmed=False):
        self._require_migration_admin(user)
        if confirmed is not True:
            raise IrrigationPermissionError("Conferma esplicita della migrazione necessaria.")
        async with self._lock:
            self._require_migration_admin(user)
            preview = self._migration_previews.pop(token, None)
            if (preview is None or preview["userId"] != user.id or preview["expires"] <= monotonic()
                    or preview["revision"] != self.revision
                    or preview["inventory"] != self._legacy_inventory()):
                raise IrrigationConflictError("Anteprima scaduta o modificata. Riaprila prima di confermare.")
            configuration = preview["configuration"]
            if preview["actuatorIds"] != self._migration_actuator_ids(configuration):
                raise IrrigationConflictError("I dispositivi coinvolti sono cambiati. Riapri l’anteprima.")
            if self._unverifiable_legacy(preview["inventory"]):
                raise IrrigationOperationError("Verifica in Home Assistant le automazioni assenti o non caricate prima di riprovare.")
            if self.document["sessions"] or self._migration_open_actuators(configuration):
                raise IrrigationOperationError(
                    "Prima della migrazione ferma i cicli e verifica in Home Assistant "
                    "che tutte le valvole siano chiuse e raggiungibili."
                )
            self._assert_configuration_safe_during_sessions(configuration)
            self._migration_previews.clear()
            operation_id = uuid4().hex
            next_document = deepcopy(self.document)
            next_document["mode"] = "stopped"
            next_document["legacyMigrationCompleted"] = False
            next_document["legacyMigration"] = {
                "status": "pending", "operationId": operation_id,
                "baseRevision": self.revision,
                "confirmedByUserId": user.id, "startedAt": utc_now_iso(),
                "automations": deepcopy(preview["inventory"]),
                "actuatorIds": deepcopy(preview["actuatorIds"]),
                "configuration": deepcopy(configuration),
            }
            await self._async_commit_document(next_document)
            try:
                for item in preview["inventory"]:
                    entity_id = item["entityId"]
                    if not self._legacy_entry_matches(item):
                        raise IrrigationConflictError("L’automazione è cambiata dopo la conferma.")
                    if item["disabledBy"] is None or item["state"] == "on":
                        if item["state"] is None:
                            raise IrrigationOperationError(f"Automazione non caricata: {entity_id}.")
                        try:
                            await self.hass.services.async_call(
                                "automation", "turn_off", {"entity_id": entity_id, "stop_actions": True},
                                blocking=True, context=Context(user_id=user.id),
                            )
                        except Exception:
                            # Persist ownership before the emergency registry disable.
                            await self._async_disable_owned_registry_entry(entity_id, operation_id, item)
                            raise
                        state = self.hass.states.get(entity_id)
                        if state is None or state.state != "off":
                            await self._async_disable_owned_registry_entry(entity_id, operation_id, item)
                            raise IrrigationOperationError(f"Spegnimento non confermato: {entity_id}.")
                        # A durable USER disable also prevents initial_state:true
                        # from re-arming the old scheduler on reload/restart.
                        await self._async_disable_owned_registry_entry(entity_id, operation_id, item)
                current_inventory = self._legacy_inventory()
                if ({(item["registryId"], item["uniqueId"]) for item in current_inventory}
                        != {(item["registryId"], item["uniqueId"]) for item in preview["inventory"]}
                        or not all(self._legacy_inactive(item) for item in current_inventory)
                        or self._migration_open_actuators(configuration)):
                    raise IrrigationOperationError("Verifica finale non riuscita. Il Core resta fermo.")
                next_document = deepcopy(self.document)
                next_document.update(configuration)
                next_document["revision"] = self.revision + 1
                next_document["updatedAt"] = utc_now_iso()
                next_document["updatedByUserId"] = user.id
                next_document["legacyAutomations"] = [item["entityId"] for item in current_inventory]
                next_document["legacyMigrationCompleted"] = True
                next_document["legacyMigration"]["status"] = "verified"
                await self._async_commit_document(next_document)
                self._install_runtime_listeners()
            except Exception as err:
                next_document = deepcopy(self.document)
                next_document["mode"] = "stopped"
                next_document["legacyMigration"]["status"] = "failed"
                # A failed durable save leaves the already-durable pending journal.
                await self._async_commit_document(next_document)
                self._notify_subscribers()
                raise IrrigationOperationError(
                    "Migrazione incompleta. Il Core resta fermo; verifica automazioni e valvole "
                    "e riapri l’anteprima per riprovare."
                ) from err
        self._notify_subscribers()
        return self.configuration_for_user(user)

    async def async_prepare_legacy_automation_removal(self, user):
        """Verify only: clearing a registry flag can re-arm initial_state:true."""
        self._require_migration_admin(user)
        async with self._lock:
            self._assert_legacy_safe()
            return self.state_for_user(user)

    @callback
    def _on_legacy_change(self, event):
        if not str(event.data.get("entity_id", "")).startswith("automation."):
            return
        if self.document["mode"] == "enabled" and not self._legacy_safe():
            self._latch_legacy_conflict()
        self._notify_subscribers()

    def _latch_legacy_conflict(self):
        # Latch synchronously, before another task can open a queued valve.
        self.document["mode"] = "fault"
        migration = deepcopy(self.document.get("legacyMigration", {}))
        migration.update({"status": "failed", "reason": "legacy_scheduler_conflict"})
        self.document["legacyMigration"] = migration
        self.hass.async_create_task(self._async_stop_for_legacy_conflict())

    async def _async_stop_for_legacy_conflict(self):
        await self.async_stop_all(None, reason="legacy_scheduler_conflict")
        async with self._lock:
            next_document = deepcopy(self.document)
            next_document.setdefault("legacyMigration", {}).update({"status": "failed", "reason": "legacy_scheduler_conflict"})
            await self._async_commit_document(next_document)
        self._notify_subscribers()

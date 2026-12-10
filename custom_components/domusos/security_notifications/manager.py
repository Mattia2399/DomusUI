"""Opt-in, server-owned alerts for observed Home Assistant security states.

Only a real state transition can create an alarm alert. A door/window alert
requires an away or vacation alarm and a continuous five-minute open state.
The Notification Router resolves selected people to their own devices.
"""

from __future__ import annotations

import asyncio
import hashlib
import logging
import re
from collections.abc import Callable
from copy import deepcopy
from datetime import datetime
from typing import Any

from homeassistant.auth.models import User
from homeassistant.const import EVENT_STATE_CHANGED, STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import Event, HomeAssistant, State, callback
from homeassistant.helpers.event import async_call_later
from homeassistant.helpers.storage import Store

from ..const import DOMAIN
from ..notifications import (
    DATA_NOTIFICATION_ROUTER,
    NotificationAppearance,
    NotificationRequest,
    NotificationRouter,
    overall_status,
    person_summary,
)

_LOGGER = logging.getLogger(__name__)

STORAGE_KEY = "domusos.security_notifications.v1"
STORAGE_VERSION = 1
SCHEMA = "domusos-security-notifications"
DOOR_DELAY_SECONDS = 5 * 60
AWAY_STATES = frozenset({"armed_away", "armed_vacation"})
ARMED_STATES = frozenset({"armed_home", "armed_away", "armed_night", "armed_vacation", "armed_custom_bypass"})
PERSON_ID = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
SENSOR_CLASSES = frozenset({"door", "window", "garage_door", "opening"})
EVENT_APPEARANCE = {
    "alarm": NotificationAppearance("mdi:alarm-light", "#dc2626"),
    "armed": NotificationAppearance("mdi:shield-check", "#22c55e"),
    "disarmed": NotificationAppearance("mdi:shield-off", "#64748b"),
    "door": NotificationAppearance("mdi:door-open", "#f59e0b"),
    "test": NotificationAppearance("mdi:shield-check", "#64748b"),
}


class SecurityNotificationError(Exception):
    code = "security_notification_error"


class InvalidConfigError(SecurityNotificationError):
    code = "invalid_config"


class RevisionConflictError(SecurityNotificationError):
    code = "revision_conflict"


class NotificationUnavailableError(SecurityNotificationError):
    code = "notification_router_unavailable"


def default_document() -> dict[str, Any]:
    return {
        "schema": SCHEMA,
        "version": 1,
        "revision": 0,
        "enabled": False,
        "alarmTriggered": False,
        "alarmStateChanges": False,
        "doorLeftOpen": False,
        "recipients": [],
    }


def normalize_configuration(value: Any) -> dict[str, Any]:
    """Accept only the public fields; no notify targets or device identifiers."""
    if not isinstance(value, dict) or set(value) != {"enabled", "alarmTriggered", "alarmStateChanges", "doorLeftOpen", "recipients"}:
        raise InvalidConfigError("Configurazione degli avvisi Sicurezza non valida.")
    for key in ("enabled", "alarmTriggered", "alarmStateChanges", "doorLeftOpen"):
        if not isinstance(value[key], bool):
            raise InvalidConfigError(f"{key} deve essere un interruttore.")
    raw_recipients = value["recipients"]
    if not isinstance(raw_recipients, list) or len(raw_recipients) > 32:
        raise InvalidConfigError("Seleziona al massimo 32 persone.")
    recipients: list[str] = []
    for person_id in raw_recipients:
        if not isinstance(person_id, str) or not PERSON_ID.fullmatch(person_id):
            raise InvalidConfigError("Destinatario non valido.")
        if person_id not in recipients:
            recipients.append(person_id)
    if value["enabled"] and (not recipients or not (value["alarmTriggered"] or value["alarmStateChanges"] or value["doorLeftOpen"])):
        raise InvalidConfigError("Per attivare gli avvisi scegli almeno una persona e un evento.")
    return {key: value[key] for key in ("enabled", "alarmTriggered", "alarmStateChanges", "doorLeftOpen")} | {"recipients": recipients}


def _event_key(kind: str, entity_id: str, changed: datetime, armed_since: datetime | None = None) -> str:
    identity = f"{kind}|{entity_id}|{changed.isoformat()}|{armed_since.isoformat() if armed_since else ''}"
    return f"security:{kind}:{hashlib.sha256(identity.encode()).hexdigest()}"


def _friendly(state: State) -> str:
    value = state.attributes.get("friendly_name")
    return value.strip()[:160] if isinstance(value, str) and value.strip() else state.entity_id


def _is_opening(state: State) -> bool:
    return state.entity_id.startswith("binary_sensor.") and state.attributes.get("device_class") in SENSOR_CLASSES


def _text(kind: str, name: str, language: str | None, mode: str | None = None) -> tuple[str, str]:
    lang = (language or "it").split("-", 1)[0].lower()
    if kind == "alarm":
        if lang == "en":
            return "Domus UI · Security alarm", f"Alarm triggered: {name}. Check Home Assistant."
        if lang == "fr":
            return "Domus UI · Alarme de sécurité", f"Alarme déclenchée : {name}. Vérifiez Home Assistant."
        return "Domus UI · Allarme Sicurezza", f"Allarme scattato: {name}. Controlla Home Assistant."
    if kind == "armed":
        labels = {
            "it": {"armed_home": "in casa", "armed_away": "fuori casa", "armed_night": "di notte", "armed_vacation": "vacanza", "armed_custom_bypass": "parziale"},
            "en": {"armed_home": "home", "armed_away": "away", "armed_night": "night", "armed_vacation": "vacation", "armed_custom_bypass": "custom bypass"},
            "fr": {"armed_home": "à domicile", "armed_away": "en absence", "armed_night": "de nuit", "armed_vacation": "vacances", "armed_custom_bypass": "partiel"},
        }
        label = labels.get(lang, labels["it"]).get(mode or "", mode or "")
        if lang == "en":
            return "Domus UI · Security", f"Alarm armed ({label}): {name}."
        if lang == "fr":
            return "Domus UI · Sécurité", f"Alarme activée ({label}) : {name}."
        return "Domus UI · Sicurezza", f"Allarme inserito ({label}): {name}."
    if kind == "disarmed":
        if lang == "en":
            return "Domus UI · Security", f"Alarm disarmed: {name}."
        if lang == "fr":
            return "Domus UI · Sécurité", f"Alarme désactivée : {name}."
        return "Domus UI · Sicurezza", f"Allarme disinserito: {name}."
    if kind == "door":
        if lang == "en":
            return "Domus UI · Security", f"Open for 5 minutes while the alarm is armed away: {name}."
        if lang == "fr":
            return "Domus UI · Sécurité", f"Ouvert depuis 5 minutes avec l’alarme activée en absence : {name}."
        return "Domus UI · Sicurezza", f"Aperta da 5 minuti con l’allarme inserito fuori casa: {name}."
    if lang == "en":
        return "Domus UI · Security test", "Security notification test. This message is not an alarm."
    if lang == "fr":
        return "Domus UI · Test de sécurité", "Test des notifications de sécurité. Ce message n’est pas une alarme."
    return "Domus UI · Test Sicurezza", "Prova delle notifiche di Sicurezza. Questo messaggio non è un allarme."


class SecurityNotificationManager:
    """House-wide alert choices; nothing sends before an administrator opts in."""

    def __init__(self, hass: HomeAssistant, router: Callable[[], NotificationRouter | None] | None = None) -> None:
        self.hass = hass
        self.store: Store[dict[str, Any]] = Store(hass, STORAGE_VERSION, STORAGE_KEY)
        self.document = default_document()
        self._router = router or (lambda: hass.data.get(DOMAIN, {}).get(DATA_NOTIFICATION_ROUTER))
        self._lock = asyncio.Lock()
        self._unsubscribe: Callable[[], None] | None = None
        self._pending_doors: dict[str, tuple[str, Callable[[], None]]] = {}
        self._tasks: set[asyncio.Task[Any]] = set()

    async def async_setup(self) -> None:
        stored = await self.store.async_load()
        if stored is not None:
            try:
                if not isinstance(stored, dict) or stored.get("schema") != SCHEMA or stored.get("version") != 1:
                    raise InvalidConfigError("Configurazione salvata non valida.")
                config = normalize_configuration({
                    key: stored.get(key) for key in ("enabled", "alarmTriggered", "doorLeftOpen", "recipients")
                } | {"alarmStateChanges": stored.get("alarmStateChanges", False)})
                revision = stored.get("revision")
                if type(revision) is not int or revision < 0:
                    raise InvalidConfigError("Revisione non valida.")
                self.document = default_document() | config | {"revision": revision}
            except InvalidConfigError:
                _LOGGER.exception("Invalid Security notification configuration; alerts remain off")
                self.document = default_document()
        self._unsubscribe = self.hass.bus.async_listen(EVENT_STATE_CHANGED, self._on_state_change)
        if self.document["enabled"] and self.document["doorLeftOpen"]:
            self._sync_doors_for_arming()

    async def async_shutdown(self) -> None:
        if self._unsubscribe:
            self._unsubscribe()
            self._unsubscribe = None
        self._cancel_all_doors()
        for task in tuple(self._tasks):
            task.cancel()
        if self._tasks:
            await asyncio.gather(*self._tasks, return_exceptions=True)

    def configuration_for_user(self, user: User) -> dict[str, Any]:
        if not user.is_admin:
            raise SecurityNotificationError("Solo Owner e Admin possono leggere gli avvisi Sicurezza.")
        return deepcopy(self.document)

    async def async_save_configuration(self, value: Any, expected_revision: int | None, user: User) -> dict[str, Any]:
        if not user.is_admin:
            raise SecurityNotificationError("Solo Owner e Admin possono configurare gli avvisi Sicurezza.")
        config = normalize_configuration(value)
        async with self._lock:
            if expected_revision is not None and expected_revision != self.document["revision"]:
                raise RevisionConflictError("La configurazione è cambiata. Ricarica e riprova.")
            next_document = default_document() | config | {"revision": self.document["revision"] + 1}
            await self.store.async_save(deepcopy(next_document))
            self.document = next_document
            if not next_document["enabled"] or not next_document["doorLeftOpen"]:
                self._cancel_all_doors()
            else:
                self._sync_doors_for_arming()
        return self.configuration_for_user(user)

    def export_for_reset(self) -> dict[str, Any]:
        return deepcopy(self.document)

    async def _async_replace_config(self, config: dict[str, Any], user: User, expected_revision: int | None) -> None:
        if user is None or not user.is_admin:
            raise SecurityNotificationError("Solo Owner e Admin possono ripartire da zero con gli avvisi Sicurezza.")
        async with self._lock:
            if expected_revision is not None and expected_revision != self.document["revision"]:
                raise RevisionConflictError("La configurazione è cambiata. Ricarica e riprova.")
            next_document = default_document() | config | {"revision": self.document["revision"] + 1}
            await self.store.async_save(deepcopy(next_document))
            self.document = next_document
            if not next_document["enabled"] or not next_document["doorLeftOpen"]:
                self._cancel_all_doors()
            else:
                self._sync_doors_for_arming()

    async def async_reset(self, user: User, expected_revision: int | None) -> None:
        """Domus stops sending alerts; the alarm itself is not touched."""
        await self._async_replace_config({}, user, expected_revision)

    async def async_restore(self, document: Any, user: User) -> None:
        if not isinstance(document, dict):
            raise InvalidConfigError("Copia non valida.")
        config = normalize_configuration({
            key: document.get(key) for key in ("enabled", "alarmTriggered", "doorLeftOpen", "recipients")
        } | {"alarmStateChanges": document.get("alarmStateChanges", False)})
        await self._async_replace_config(config, user, None)

    async def async_send_test(self, user: User) -> dict[str, Any]:
        if not user.is_admin:
            raise SecurityNotificationError("Solo Owner e Admin possono inviare una prova.")
        recipients = self.document["recipients"]
        if not recipients:
            raise InvalidConfigError("Seleziona prima almeno una persona.")
        router = self._router()
        if router is None:
            raise NotificationUnavailableError("Le notifiche Domus non sono disponibili.")
        title, message = _text("test", "", self.hass.config.language)
        result = await router.async_send(NotificationRequest.create(
            recipients=recipients, source="security", category="security", title=title, message=message,
            appearance=EVENT_APPEARANCE["test"],
        ))
        return {"status": overall_status(result), "recipients": person_summary(result)}

    @callback
    def _on_state_change(self, event: Event) -> None:
        config = self.document
        if not config["enabled"] or not config["recipients"]:
            return
        old = event.data.get("old_state")
        new = event.data.get("new_state")
        entity_id = event.data.get("entity_id")
        if not isinstance(entity_id, str):
            return
        if entity_id.startswith("alarm_control_panel."):
            if (
                config["alarmTriggered"] and isinstance(old, State) and isinstance(new, State)
                and old.state not in {"triggered", STATE_UNKNOWN, STATE_UNAVAILABLE}
                and new.state == "triggered"
            ):
                self._launch(self._async_send("alarm", new, _event_key("alarm", entity_id, new.last_changed)))
            if (
                config["alarmStateChanges"] and isinstance(old, State) and isinstance(new, State)
                and old.state not in {STATE_UNKNOWN, STATE_UNAVAILABLE} and old.state != new.state
                and (
                    new.state in ARMED_STATES
                    or (new.state == "disarmed" and old.state in ARMED_STATES | {"arming", "pending", "triggered"})
                )
            ):
                kind = "disarmed" if new.state == "disarmed" else "armed"
                self._launch(self._async_send(kind, new, _event_key(kind, entity_id, new.last_changed)))
            if config["doorLeftOpen"] and (
                old.state if isinstance(old, State) else None
            ) != (new.state if isinstance(new, State) else None):
                self._sync_doors_for_arming()
            return
        if entity_id in self._pending_doors and (not isinstance(new, State) or new.state != "on"):
            self._cancel_door(entity_id)
        if not config["doorLeftOpen"] or not isinstance(new, State) or not _is_opening(new):
            return
        if new.state == "on" and (not isinstance(old, State) or old.state != "on") and self._armed_since() is not None:
            self._schedule_door(new)

    def _armed_since(self) -> datetime | None:
        armed = [state.last_changed for state in self.hass.states.async_all() if state.entity_id.startswith("alarm_control_panel.") and state.state in AWAY_STATES]
        return min(armed) if armed else None

    @callback
    def _sync_doors_for_arming(self) -> None:
        if self._armed_since() is None:
            self._cancel_all_doors()
            return
        for state in self.hass.states.async_all():
            if state.state == "on" and _is_opening(state):
                self._schedule_door(state)

    @callback
    def _schedule_door(self, state: State) -> None:
        armed_since = self._armed_since()
        if armed_since is None:
            return
        key = _event_key("door", state.entity_id, state.last_changed, armed_since)
        existing = self._pending_doors.get(state.entity_id)
        if existing and existing[0] == key:
            return
        self._cancel_door(state.entity_id)

        @callback
        def due(_now: datetime) -> None:
            pending = self._pending_doors.pop(state.entity_id, None)
            current = self.hass.states.get(state.entity_id)
            if (
                pending is None or pending[0] != key or current is None or current.state != "on" or not _is_opening(current)
                or self._armed_since() is None or not self.document["enabled"] or not self.document["doorLeftOpen"]
            ):
                return
            self._launch(self._async_send("door", current, key))

        self._pending_doors[state.entity_id] = (key, async_call_later(self.hass, DOOR_DELAY_SECONDS, due))

    @callback
    def _cancel_door(self, entity_id: str) -> None:
        pending = self._pending_doors.pop(entity_id, None)
        if pending:
            pending[1]()

    @callback
    def _cancel_all_doors(self) -> None:
        for entity_id in tuple(self._pending_doors):
            self._cancel_door(entity_id)

    @callback
    def _launch(self, coroutine: Any) -> None:
        task = asyncio.create_task(coroutine)
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    async def _async_send(self, kind: str, state: State, key: str) -> None:
        config = self.document
        flag = "doorLeftOpen" if kind == "door" else "alarmTriggered" if kind == "alarm" else "alarmStateChanges"
        if not config["enabled"] or not config["recipients"] or not config[flag]:
            return
        router = self._router()
        if router is None:
            _LOGGER.warning("Security alert could not be sent: Notification Router unavailable")
            return
        title, message = _text(kind, _friendly(state), self.hass.config.language, state.state)
        try:
            result = await router.async_send(NotificationRequest.create(
                recipients=config["recipients"], source="security", category="security",
                title=title, message=message, dedupe_key=key, appearance=EVENT_APPEARANCE[kind],
            ))
        except Exception:
            _LOGGER.exception("Security alert delivery failed")
            return
        _LOGGER.info("Security %s alert: %s for %d people", kind, overall_status(result), len(result.results))

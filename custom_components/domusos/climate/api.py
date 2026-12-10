"""Closed WebSocket APIs for Climate configuration, intent and manual execution."""

from __future__ import annotations

from typing import Any

import voluptuous as vol
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant

from ..access.instrumentation import register_websocket_commands
from ..const import DOMAIN
from ..function_backups import function_backups
from .manager import DATA_CLIMATE_MANAGER, ClimateManager
from .models import ClimateError, InvalidFormat, StoreUnavailable
from .state_manager import DATA_CLIMATE_STATE_MANAGER, ClimateStateManager

WS_PREFIX = f"{DOMAIN}/climate"


def _manager(hass: HomeAssistant) -> ClimateManager:
    manager = hass.data.get(DOMAIN, {}).get(DATA_CLIMATE_MANAGER)
    if not isinstance(manager, ClimateManager):
        raise StoreUnavailable("Climate configuration is not running")
    return manager


def _state_manager(hass: HomeAssistant) -> ClimateStateManager:
    manager = hass.data.get(DOMAIN, {}).get(DATA_CLIMATE_STATE_MANAGER)
    if not isinstance(manager, ClimateStateManager):
        raise StoreUnavailable("Climate intent is not running")
    return manager


def _error(connection: websocket_api.ActiveConnection, message_id: int, err: ClimateError) -> None:
    connection.send_error(message_id, err.code, str(err))


@websocket_api.websocket_command({vol.Required("type"): f"{WS_PREFIX}/get_config"})
@websocket_api.async_response
async def websocket_get_config(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    try:
        if set(msg) != {"id", "type"}:
            raise InvalidFormat("Unexpected WebSocket fields")
        connection.send_result(msg["id"], await _manager(hass).async_get_config_for_user(connection.user))
    except ClimateError as err:
        _error(connection, msg["id"], err)


@websocket_api.websocket_command({
    vol.Required("type"): f"{WS_PREFIX}/save_config",
    vol.Required("config"): dict,
    vol.Required("expected_revision"): vol.All(int, vol.Range(min=0)),
})
@websocket_api.require_admin
@websocket_api.async_response
async def websocket_save_config(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    try:
        if set(msg) != {"id", "type", "config", "expected_revision"}:
            raise InvalidFormat("Unexpected WebSocket fields")
        manager = _manager(hass)
        await manager.async_save_config(msg["config"], msg["expected_revision"], connection.user)
        connection.send_result(msg["id"], await manager.async_get_config_for_user(connection.user))
    except ClimateError as err:
        _error(connection, msg["id"], err)


@websocket_api.websocket_command({vol.Required("type"): f"{WS_PREFIX}/get_state"})
@websocket_api.async_response
async def websocket_get_state(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    try:
        if set(msg) != {"id", "type"}:
            raise InvalidFormat("Unexpected WebSocket fields")
        result = await _state_manager(hass).async_get_state()
        result["houseContext"] = await _manager(hass).async_get_house_context(connection.user)
        connection.send_result(msg["id"], result)
    except ClimateError as err:
        _error(connection, msg["id"], err)


@websocket_api.websocket_command({vol.Required("type"): f"{WS_PREFIX}/get_house_rooms"})
@websocket_api.require_admin
@websocket_api.async_response
async def websocket_get_house_rooms(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Room selector facts only; the House topology never crosses this API."""
    try:
        if set(msg) != {"id", "type"}:
            raise InvalidFormat("Unexpected WebSocket fields")
        connection.send_result(msg["id"], await _manager(hass).async_get_room_choices())
    except ClimateError as err:
        _error(connection, msg["id"], err)


@websocket_api.websocket_command({
    vol.Required("type"): f"{WS_PREFIX}/set_house_intent",
    vol.Required("operating_mode"): str,
    vol.Required("control_mode"): str,
    vol.Required("expected_revision"): vol.All(int, vol.Range(min=0)),
})
@websocket_api.async_response
async def websocket_set_house_intent(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    try:
        if set(msg) != {"id", "type", "operating_mode", "control_mode", "expected_revision"}:
            raise InvalidFormat("Unexpected WebSocket fields")
        result = await _state_manager(hass).async_set_house_intent(msg["operating_mode"], msg["control_mode"], msg["expected_revision"], connection.user)
        connection.send_result(msg["id"], result)
    except ClimateError as err:
        _error(connection, msg["id"], err)


@websocket_api.websocket_command({
    vol.Required("type"): f"{WS_PREFIX}/set_zone_intent",
    vol.Required("zone_id"): str,
    vol.Required("mode"): str,
    vol.Required("target_temperature"): vol.Any(None, int, float),
    vol.Required("expected_revision"): vol.All(int, vol.Range(min=0)),
})
@websocket_api.async_response
async def websocket_set_zone_intent(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    try:
        if set(msg) != {"id", "type", "zone_id", "mode", "target_temperature", "expected_revision"}:
            raise InvalidFormat("Unexpected WebSocket fields")
        result = await _state_manager(hass).async_set_zone_intent(msg["zone_id"], msg["mode"], msg["target_temperature"], msg["expected_revision"], connection.user)
        connection.send_result(msg["id"], result)
    except ClimateError as err:
        _error(connection, msg["id"], err)


@websocket_api.websocket_command({
    vol.Required("type"): f"{WS_PREFIX}/set_zone_override",
    vol.Required("zone_id"): str,
    vol.Required("target_temperature"): vol.Any(int, float),
    vol.Required("expiry_mode"): str,
    vol.Optional("duration_minutes"): int,
    vol.Optional("until_time"): str,
    vol.Required("expected_revision"): vol.All(int, vol.Range(min=0)),
})
@websocket_api.async_response
async def websocket_set_zone_override(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    try:
        if not {"id", "type", "zone_id", "target_temperature", "expiry_mode", "expected_revision"} <= set(msg) or not set(msg) <= {"id", "type", "zone_id", "target_temperature", "expiry_mode", "duration_minutes", "until_time", "expected_revision"}:
            raise InvalidFormat("Unexpected WebSocket fields")
        result = await _state_manager(hass).async_set_zone_override(
            msg["zone_id"], msg["target_temperature"], msg["expiry_mode"], msg["expected_revision"], connection.user,
            duration_minutes=msg.get("duration_minutes"), until_time=msg.get("until_time"))
        connection.send_result(msg["id"], result)
    except ClimateError as err:
        _error(connection, msg["id"], err)


@websocket_api.websocket_command({
    vol.Required("type"): f"{WS_PREFIX}/clear_zone_override",
    vol.Required("zone_id"): str,
    vol.Required("expected_revision"): vol.All(int, vol.Range(min=0)),
})
@websocket_api.async_response
async def websocket_clear_zone_override(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    try:
        if set(msg) != {"id", "type", "zone_id", "expected_revision"}:
            raise InvalidFormat("Unexpected WebSocket fields")
        result = await _state_manager(hass).async_clear_zone_override(msg["zone_id"], msg["expected_revision"], connection.user)
        connection.send_result(msg["id"], result)
    except ClimateError as err:
        _error(connection, msg["id"], err)


@websocket_api.websocket_command({
    vol.Required("type"): f"{WS_PREFIX}/execute_plan",
    vol.Required("zone_id"): str,
    vol.Required("expected_plan_token"): str,
    vol.Required("expected_config_revision"): vol.All(int, vol.Range(min=0)),
    vol.Required("expected_state_revision"): vol.All(int, vol.Range(min=0)),
})
@websocket_api.async_response
async def websocket_execute_plan(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    try:
        if set(msg) != {"id", "type", "zone_id", "expected_plan_token", "expected_config_revision", "expected_state_revision"}:
            raise InvalidFormat("Unexpected WebSocket fields")
        result = await _state_manager(hass).async_execute_plan(
            msg["zone_id"], msg["expected_plan_token"], msg["expected_config_revision"],
            msg["expected_state_revision"], connection.user)
        connection.send_result(msg["id"], result)
    except ClimateError as err:
        _error(connection, msg["id"], err)


# --- Start again from zero, with a copy kept for 30 days ------------------------------


class _ClimateReset:
    """Configuration and intent go together: after a fresh start the house is off."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.config = _manager(hass)
        state = hass.data.get(DOMAIN, {}).get(DATA_CLIMATE_STATE_MANAGER)
        self.state = state if isinstance(state, ClimateStateManager) else None

    def export(self) -> tuple[dict[str, Any], int]:
        intent = self.state.export_for_reset() if self.state is not None else None
        return {"config": self.config.export_for_reset(), "intent": intent}, self.config.revision

    async def async_reset(self, user: Any, revision: int) -> None:
        await self.config.async_reset(user, revision)
        if self.state is not None:
            await self.state.async_replace_intent(None)

    async def async_restore(self, documents: dict[str, Any], user: Any) -> None:
        if documents.get("config") is None:
            await self.config.async_reset(user, None)
        else:
            await self.config.async_restore(documents["config"], user)
        if self.state is not None:
            await self.state.async_replace_intent(documents.get("intent"))

    def summary(self, documents: dict[str, Any]) -> dict[str, int]:
        config = documents.get("config") or {}
        return {"rooms": len(config.get("zones", [])), "profiles": len(config.get("profiles", []))}


async def _reset_reply(connection: websocket_api.ActiveConnection, msg: dict[str, Any], work: Any) -> None:
    try:
        connection.send_result(msg["id"], await work)
    except Exception as err:  # every manager error carries its own code
        connection.send_error(msg["id"], getattr(err, "code", "function_reset_error"), str(err))


@websocket_api.websocket_command({vol.Required("type"): f"{WS_PREFIX}/get_backup"})
@websocket_api.require_admin
@websocket_api.async_response
async def websocket_get_backup(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    await _reset_reply(connection, msg, function_backups(hass).async_info("climate"))


@websocket_api.websocket_command({vol.Required("type"): f"{WS_PREFIX}/reset_config"})
@websocket_api.require_admin
@websocket_api.async_response
async def websocket_reset_config(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    async def work() -> Any:
        return await function_backups(hass).async_reset("climate", _ClimateReset(hass), connection.user)
    await _reset_reply(connection, msg, work())


@websocket_api.websocket_command({vol.Required("type"): f"{WS_PREFIX}/restore_backup"})
@websocket_api.require_admin
@websocket_api.async_response
async def websocket_restore_backup(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    async def work() -> Any:
        return await function_backups(hass).async_restore("climate", _ClimateReset(hass), connection.user)
    await _reset_reply(connection, msg, work())


WEBSOCKET_COMMANDS = (websocket_get_config, websocket_save_config, websocket_get_state, websocket_get_house_rooms, websocket_set_house_intent, websocket_set_zone_intent,
                      websocket_set_zone_override, websocket_clear_zone_override, websocket_execute_plan, websocket_get_backup, websocket_reset_config, websocket_restore_backup
)


async def async_register_climate_api(hass: HomeAssistant) -> None:
    register_websocket_commands(hass, WEBSOCKET_COMMANDS)

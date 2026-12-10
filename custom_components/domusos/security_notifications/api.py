"""Administrator websocket API for shared Security notification choices."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant

from ..access.instrumentation import register_websocket_commands
from ..const import DOMAIN
from ..function_backups import function_backups
from .manager import SecurityNotificationManager

WS_PREFIX = f"{DOMAIN}/security_notifications"


def _manager(hass: HomeAssistant) -> SecurityNotificationManager:
    manager = hass.data.get(DOMAIN, {}).get("security_notification_manager")
    if not isinstance(manager, SecurityNotificationManager):
        raise RuntimeError("Gli avvisi Sicurezza non sono disponibili.")
    return manager


def _error(connection: websocket_api.ActiveConnection, message_id: int, err: Exception) -> None:
    connection.send_error(message_id, getattr(err, "code", "security_notification_error"), str(err))


@websocket_api.websocket_command({vol.Required("type"): f"{WS_PREFIX}/get_config"})
@websocket_api.require_admin
@websocket_api.async_response
async def websocket_get_config(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    try:
        connection.send_result(msg["id"], _manager(hass).configuration_for_user(connection.user))
    except Exception as err:
        _error(connection, msg["id"], err)


@websocket_api.websocket_command({
    vol.Required("type"): f"{WS_PREFIX}/save_config",
    vol.Required("config"): dict,
    vol.Optional("expected_revision", default=None): vol.Any(None, vol.Coerce(int)),
})
@websocket_api.require_admin
@websocket_api.async_response
async def websocket_save_config(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    try:
        connection.send_result(msg["id"], await _manager(hass).async_save_configuration(
            msg["config"], msg["expected_revision"], connection.user,
        ))
    except Exception as err:
        _error(connection, msg["id"], err)


@websocket_api.websocket_command({vol.Required("type"): f"{WS_PREFIX}/test_notification"})
@websocket_api.require_admin
@websocket_api.async_response
async def websocket_test_notification(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    try:
        connection.send_result(msg["id"], await _manager(hass).async_send_test(connection.user))
    except Exception as err:
        _error(connection, msg["id"], err)


# --- Start again from zero, with a copy kept for 30 days ------------------------------


class _SecurityReset:
    def __init__(self, hass: HomeAssistant) -> None:
        self.manager = _manager(hass)

    def export(self) -> tuple[dict[str, Any], int]:
        document = self.manager.export_for_reset()
        return {"document": document}, int(document.get("revision", 0))

    async def async_reset(self, user: Any, revision: int) -> None:
        await self.manager.async_reset(user, revision)

    async def async_restore(self, documents: dict[str, Any], user: Any) -> None:
        await self.manager.async_restore(documents.get("document"), user)

    def summary(self, documents: dict[str, Any]) -> dict[str, int]:
        document = documents.get("document") or {}
        return {"people": len(document.get("recipients", [])), "enabled": 1 if document.get("enabled") else 0}


async def _reset_reply(connection: websocket_api.ActiveConnection, msg: dict[str, Any], work: Any) -> None:
    try:
        connection.send_result(msg["id"], await work)
    except Exception as err:  # every manager error carries its own code
        connection.send_error(msg["id"], getattr(err, "code", "function_reset_error"), str(err))


@websocket_api.websocket_command({vol.Required("type"): f"{WS_PREFIX}/get_backup"})
@websocket_api.require_admin
@websocket_api.async_response
async def websocket_get_backup(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    await _reset_reply(connection, msg, function_backups(hass).async_info("security"))


@websocket_api.websocket_command({vol.Required("type"): f"{WS_PREFIX}/reset_config"})
@websocket_api.require_admin
@websocket_api.async_response
async def websocket_reset_config(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    async def work() -> Any:
        return await function_backups(hass).async_reset("security", _SecurityReset(hass), connection.user)
    await _reset_reply(connection, msg, work())


@websocket_api.websocket_command({vol.Required("type"): f"{WS_PREFIX}/restore_backup"})
@websocket_api.require_admin
@websocket_api.async_response
async def websocket_restore_backup(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    async def work() -> Any:
        return await function_backups(hass).async_restore("security", _SecurityReset(hass), connection.user)
    await _reset_reply(connection, msg, work())


WEBSOCKET_COMMANDS = (websocket_get_config, websocket_save_config, websocket_test_notification, websocket_get_backup, websocket_reset_config, websocket_restore_backup)


async def async_register_security_notification_api(hass: HomeAssistant) -> None:
    register_websocket_commands(hass, WEBSOCKET_COMMANDS)

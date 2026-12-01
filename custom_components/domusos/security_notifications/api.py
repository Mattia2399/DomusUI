"""Administrator websocket API for shared Security notification choices."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant

from ..access.instrumentation import register_websocket_commands
from ..const import DOMAIN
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


WEBSOCKET_COMMANDS = (websocket_get_config, websocket_save_config, websocket_test_notification)


async def async_register_security_notification_api(hass: HomeAssistant) -> None:
    register_websocket_commands(hass, WEBSOCKET_COMMANDS)

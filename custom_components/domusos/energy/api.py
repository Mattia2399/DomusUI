"""Websocket API for Energy Profile discovery, confirmation and display.

Discovery and profile commands are reserved to administrators. ``get_state``
returns only the read-only Energy projection to any authenticated user, the
same data every Home Assistant user can already read from sensor states, and
``get_history`` the energy history of the same meters from the Recorder
statistics any user can read in the Energy dashboard. No energy control exists
and the generic Domus context registry stays internal.
"""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant

from ..access.instrumentation import register_websocket_commands
from ..const import DOMAIN
from ..function_backups import function_backups
from .context import async_energy_state
from .discovery import EnergyDiscoveryService
from .appliances import async_appliances
from .history import EnergyHistoryService
from .manager import EnergyProfileManager
from .models import EnergyError, EnergyUnavailableError, EnergyValidationError

WS_PREFIX = f"{DOMAIN}/energy"


def _manager(hass: HomeAssistant) -> EnergyProfileManager:
    manager = hass.data.get(DOMAIN, {}).get("energy_manager")
    if not isinstance(manager, EnergyProfileManager) or not manager.loaded:
        raise EnergyUnavailableError(
            "Domus Energy is not running. Reload the Domus UI integration."
        )
    return manager


def _send_error(
    connection: websocket_api.ActiveConnection, message_id: int, err: Exception
) -> None:
    if isinstance(err, EnergyError):
        connection.send_error(message_id, err.code, str(err))
    else:
        connection.send_error(message_id, "unknown_error", "Domus Energy request failed")


@websocket_api.websocket_command({vol.Required("type"): f"{WS_PREFIX}/get_profile"})
@websocket_api.require_admin
@websocket_api.async_response
async def websocket_get_profile(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Return the confirmed profile and the condition of every module."""
    try:
        # ``profile`` keeps the v1 shape for current clients and is null when v1
        # cannot hold the profile; ``profile_v2`` is always the full v2 document.
        connection.send_result(msg["id"], await _manager(hass).async_profile_result())
    except Exception as err:  # Converted into a stable websocket error contract.
        _send_error(connection, msg["id"], err)


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{WS_PREFIX}/save_profile",
        # Exactly one of: a v1 client profile (``modules``) or a whole v2 profile (``plant``).
        vol.Optional("profile"): dict,
        vol.Optional("profile_v2"): dict,
        vol.Optional("expected_revision", default=None): vol.Any(
            None, vol.Coerce(int)
        ),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def websocket_save_profile(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Validate and persist user-confirmed or corrected bindings."""
    try:
        if ("profile" in msg) == ("profile_v2" in msg):
            raise EnergyValidationError("Send either profile (v1) or profile_v2")
        manager = _manager(hass)
        if "profile_v2" in msg:
            result = await manager.async_save_profile(
                msg["profile_v2"], msg["expected_revision"], version=2
            )
        else:
            result = await manager.async_save_profile(msg["profile"], msg["expected_revision"])
        connection.send_result(msg["id"], result)
    except Exception as err:
        _send_error(connection, msg["id"], err)


@websocket_api.websocket_command({vol.Required("type"): f"{WS_PREFIX}/discover"})
@websocket_api.require_admin
@websocket_api.async_response
async def websocket_discover(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Return proposals only; nothing is saved."""
    try:
        service = EnergyDiscoveryService(hass)
        manager = hass.data.get(DOMAIN, {}).get("energy_manager")
        if isinstance(manager, EnergyProfileManager) and manager.loaded:
            # The profile is read to tell configured devices from new ones.
            result = await service.async_discover(
                manager.profile_v2, manager.meters, load_error=manager.load_error
            )
        else:
            result = await service.async_discover()
        connection.send_result(msg["id"], result)
    except Exception as err:
        _send_error(connection, msg["id"], err)


@websocket_api.websocket_command({vol.Required("type"): f"{WS_PREFIX}/get_state"})
@websocket_api.async_response
async def websocket_get_state(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Return normalized values of configured modules; never configuration."""
    try:
        connection.send_result(msg["id"], await async_energy_state(_manager(hass)))
    except Exception as err:
        _send_error(connection, msg["id"], err)


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{WS_PREFIX}/get_history",
        # Checked by the history service, which answers with its own error codes.
        vol.Optional("range"): object,
        vol.Optional("start"): object,
        vol.Optional("end"): object,
        vol.Optional("bucket"): object,
        vol.Optional("include_devices"): object,
        vol.Optional("compare"): object,
    }
)
@websocket_api.async_response
async def websocket_get_history(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Return the energy history of the confirmed profile; nothing is stored."""
    try:
        manager = _manager(hass)
        request = {key: value for key, value in msg.items() if key not in ("id", "type")}
        result = await EnergyHistoryService(hass, manager.meters).async_history(manager.profile_v2, request)
        connection.send_result(msg["id"], result)
    except Exception as err:
        _send_error(connection, msg["id"], err)


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{WS_PREFIX}/get_appliances",
        # Checked by the ranking, which answers with its own error code.
        vol.Optional("days", default=7): object,
    }
)
@websocket_api.async_response
async def websocket_get_appliances(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Return what uses the most among the chosen appliances; nothing is stored."""
    try:
        manager = _manager(hass)
        result = await async_appliances(EnergyHistoryService(hass, manager.meters), manager.profile_v2, msg["days"])
        connection.send_result(msg["id"], result)
    except Exception as err:
        _send_error(connection, msg["id"], err)


# --- Start again from zero, with a copy kept for 30 days ------------------------------


class _EnergyReset:
    def __init__(self, hass: HomeAssistant) -> None:
        self.manager = _manager(hass)

    def export(self) -> tuple[dict[str, Any], int]:
        document, revision = self.manager.export_for_reset()
        return {"profile": document}, revision

    async def async_reset(self, user: Any, revision: int) -> None:
        # Energy only reads Home Assistant: nothing to make safe before clearing it.
        await self.manager.async_reset(revision)

    async def async_restore(self, documents: dict[str, Any], user: Any) -> None:
        await self.manager.async_restore(documents.get("profile"))

    def summary(self, documents: dict[str, Any]) -> dict[str, int]:
        plant = (documents.get("profile") or {}).get("plant") or {}
        return {"devices": sum(len((plan or {}).get("devices") or []) for plan in plant.values())}


async def _reset_reply(connection: websocket_api.ActiveConnection, msg: dict[str, Any], work: Any) -> None:
    try:
        connection.send_result(msg["id"], await work)
    except Exception as err:  # every error carries its own code
        connection.send_error(msg["id"], getattr(err, "code", "function_reset_error"), str(err))


@websocket_api.websocket_command({vol.Required("type"): f"{WS_PREFIX}/get_backup"})
@websocket_api.require_admin
@websocket_api.async_response
async def websocket_get_backup(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    await _reset_reply(connection, msg, function_backups(hass).async_info("energy"))


@websocket_api.websocket_command({vol.Required("type"): f"{WS_PREFIX}/reset_config"})
@websocket_api.require_admin
@websocket_api.async_response
async def websocket_reset_config(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    async def work() -> Any:
        return await function_backups(hass).async_reset("energy", _EnergyReset(hass), connection.user)
    await _reset_reply(connection, msg, work())


@websocket_api.websocket_command({vol.Required("type"): f"{WS_PREFIX}/restore_backup"})
@websocket_api.require_admin
@websocket_api.async_response
async def websocket_restore_backup(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    async def work() -> Any:
        return await function_backups(hass).async_restore("energy", _EnergyReset(hass), connection.user)
    await _reset_reply(connection, msg, work())


WEBSOCKET_COMMANDS = (
    websocket_get_backup,
    websocket_reset_config,
    websocket_restore_backup,
    websocket_get_state,
    websocket_get_appliances,
    websocket_get_history,
    websocket_get_profile,
    websocket_save_profile,
    websocket_discover,
)


async def async_register_energy_api(hass: HomeAssistant) -> None:
    """Register the Energy websocket commands once."""
    register_websocket_commands(hass, WEBSOCKET_COMMANDS)

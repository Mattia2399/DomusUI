"""Home Assistant API surface for Domus Core Irrigation."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, ServiceCall, callback

from ..access.instrumentation import register_service, register_websocket_commands
from ..const import DOMAIN
from ..function_backups import function_backups
from .manager import IrrigationManager
from .models import IrrigationError, IrrigationOperationError

WS_PREFIX = f"{DOMAIN}/irrigation"


def _manager(hass: HomeAssistant) -> IrrigationManager:
    manager = hass.data.get(DOMAIN, {}).get("irrigation_manager")
    if not isinstance(manager, IrrigationManager):
        raise IrrigationOperationError(
            "Domus Core Irrigation non è disponibile. Ricarica l'integrazione Domus UI."
        )
    return manager


def _send_error(connection: websocket_api.ActiveConnection, message_id: int, err: Exception) -> None:
    code = err.code if isinstance(err, IrrigationError) else "unknown_error"
    connection.send_error(message_id, code, str(err))


@websocket_api.websocket_command({vol.Required("type"): f"{WS_PREFIX}/get_config"})
@websocket_api.async_response
async def websocket_get_config(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Return the irrigation configuration visible to the current user."""
    try:
        connection.send_result(msg["id"], _manager(hass).configuration_for_user(connection.user))
    except Exception as err:  # Converted into a stable websocket error contract.
        _send_error(connection, msg["id"], err)


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{WS_PREFIX}/save_config",
        vol.Required("config"): dict,
        vol.Optional("expected_revision", default=None): vol.Any(None, vol.Coerce(int)),
        vol.Optional("migrate_legacy", default=False): bool,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def websocket_save_config(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Validate and atomically save irrigation configuration."""
    try:
        result = await _manager(hass).async_save_configuration(
            msg["config"],
            msg["expected_revision"],
            connection.user,
            migrate_legacy=msg["migrate_legacy"],
        )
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
    """Return the current server-owned irrigation state."""
    try:
        connection.send_result(msg["id"], _manager(hass).state_for_user(connection.user))
    except Exception as err:
        _send_error(connection, msg["id"], err)


@websocket_api.websocket_command({vol.Required("type"): f"{WS_PREFIX}/subscribe"})
@websocket_api.async_response
async def websocket_subscribe(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Push state, countdown anchors and faults to every connected client."""
    try:
        manager = _manager(hass)

        @callback
        def forward_update(_event: dict[str, Any]) -> None:
            connection.send_event(msg["id"], manager.state_for_user(connection.user))

        connection.subscriptions[msg["id"]] = manager.async_subscribe(forward_update)
        connection.send_result(msg["id"])
        forward_update({"initial": True})
    except Exception as err:
        _send_error(connection, msg["id"], err)


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{WS_PREFIX}/start_zone",
        vol.Required("zone_id"): str,
        vol.Optional("duration_min"): vol.Any(None, vol.Coerce(int)),
        vol.Optional("request_id"): str,
    }
)
@websocket_api.async_response
async def websocket_start_zone(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Start or queue one zone."""
    try:
        result = await _manager(hass).async_start_zone(
            msg["zone_id"],
            msg.get("duration_min"),
            connection.user,
            request_id=msg.get("request_id"),
        )
        connection.send_result(msg["id"], result)
    except Exception as err:
        _send_error(connection, msg["id"], err)


@websocket_api.websocket_command({
    vol.Required("type"): f"{WS_PREFIX}/start_program",
    vol.Required("program_id"): str,
    vol.Optional("request_id"): str,
})
@websocket_api.async_response
async def websocket_start_program(hass: HomeAssistant, connection: websocket_api.ActiveConnection,
                                  msg: dict[str, Any]) -> None:
    try:
        result = await _manager(hass).async_start_program(
            msg["program_id"], connection.user, request_id=msg.get("request_id")
        )
        connection.send_result(msg["id"], result)
    except Exception as err:
        _send_error(connection, msg["id"], err)


@websocket_api.websocket_command({
    vol.Required("type"): f"{WS_PREFIX}/skip_next",
    vol.Optional("program_id"): str,
})
@websocket_api.async_response
async def websocket_skip_next(hass: HomeAssistant, connection: websocket_api.ActiveConnection,
                              msg: dict[str, Any]) -> None:
    try:
        connection.send_result(msg["id"], await _manager(hass).async_skip_next(
            msg.get("program_id"), connection.user
        ))
    except Exception as err:
        _send_error(connection, msg["id"], err)


@websocket_api.websocket_command({
    vol.Required("type"): f"{WS_PREFIX}/cancel_skip",
    vol.Required("skip_id"): str,
})
@websocket_api.async_response
async def websocket_cancel_skip(hass: HomeAssistant, connection: websocket_api.ActiveConnection,
                                msg: dict[str, Any]) -> None:
    try:
        connection.send_result(msg["id"], await _manager(hass).async_cancel_skip(
            msg["skip_id"], connection.user
        ))
    except Exception as err:
        _send_error(connection, msg["id"], err)


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{WS_PREFIX}/stop_zone",
        vol.Required("zone_id"): str,
    }
)
@websocket_api.async_response
async def websocket_stop_zone(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Stop one active or queued zone."""
    try:
        await _manager(hass).async_stop_zone(msg["zone_id"], connection.user)
        connection.send_result(msg["id"], _manager(hass).state_for_user(connection.user))
    except Exception as err:
        _send_error(connection, msg["id"], err)


def _simple_command(command: str):
    """Build a websocket handler for global irrigation commands."""
    schema = {vol.Required("type"): f"{WS_PREFIX}/{command}"}

    @websocket_api.websocket_command(schema)
    @websocket_api.async_response
    async def handler(
        hass: HomeAssistant,
        connection: websocket_api.ActiveConnection,
        msg: dict[str, Any],
    ) -> None:
        try:
            manager = _manager(hass)
            if command == "pause":
                await manager.async_pause(connection.user)
            elif command == "resume":
                await manager.async_resume(connection.user)
            else:
                await manager.async_stop_all(connection.user)
            connection.send_result(msg["id"], manager.state_for_user(connection.user))
        except Exception as err:
            _send_error(connection, msg["id"], err)

    return handler


websocket_pause = _simple_command("pause")
websocket_resume = _simple_command("resume")
websocket_stop_all = _simple_command("stop_all")


@websocket_api.websocket_command(
    {vol.Required("type"): f"{WS_PREFIX}/prepare_legacy_removal"}
)
@websocket_api.require_admin
@websocket_api.async_response
async def websocket_prepare_legacy_removal(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
) -> None:
    """Make legacy automations visible in HA while keeping them disabled."""
    try:
        result = await _manager(hass).async_prepare_legacy_automation_removal(
            connection.user
        )
        connection.send_result(msg["id"], result)
    except Exception as err:
        _send_error(connection, msg["id"], err)


@websocket_api.websocket_command({
    vol.Required("type"): f"{WS_PREFIX}/preview_legacy_migration",
    vol.Required("config"): dict,
    vol.Required("expected_revision"): vol.All(int, vol.Range(min=0)),
})
@websocket_api.require_admin
@websocket_api.async_response
async def websocket_preview_legacy_migration(hass, connection, msg):
    """Read-only inventory bound to the authenticated administrator."""
    try:
        connection.send_result(msg["id"], await _manager(hass).async_preview_legacy_migration(
            msg["config"], msg["expected_revision"], connection.user,
        ))
    except Exception as err:
        _send_error(connection, msg["id"], err)


@websocket_api.websocket_command({
    vol.Required("type"): f"{WS_PREFIX}/confirm_legacy_migration",
    vol.Required("token"): vol.All(str, vol.Length(min=32, max=32)),
    vol.Required("confirmed"): vol.In([True]),
})
@websocket_api.require_admin
@websocket_api.async_response
async def websocket_confirm_legacy_migration(hass, connection, msg):
    """Only an explicit confirmation can hand over a legacy scheduler."""
    try:
        connection.send_result(msg["id"], await _manager(hass).async_confirm_legacy_migration(
            msg["token"], connection.user, confirmed=msg["confirmed"],
        ))
    except Exception as err:
        _send_error(connection, msg["id"], err)


# --- Start again from zero, with a copy kept for 30 days ------------------------------


class _IrrigationReset:
    def __init__(self, hass: HomeAssistant) -> None:
        self.manager = _manager(hass)

    def export(self) -> tuple[dict[str, Any], int]:
        return {"document": self.manager.export_for_reset()}, self.manager.revision

    async def async_reset(self, user: Any, revision: int) -> None:
        await self.manager.async_reset(user, revision)

    async def async_restore(self, documents: dict[str, Any], user: Any) -> None:
        await self.manager.async_restore(documents.get("document"), user)

    def summary(self, documents: dict[str, Any]) -> dict[str, int]:
        document = documents.get("document") or {}
        return {"zones": len(document.get("zones", [])), "programs": len(document.get("programs", []))}


async def _reset_reply(connection: websocket_api.ActiveConnection, msg: dict[str, Any], work: Any) -> None:
    try:
        connection.send_result(msg["id"], await work)
    except Exception as err:  # every manager error carries its own code
        connection.send_error(msg["id"], getattr(err, "code", "function_reset_error"), str(err))


@websocket_api.websocket_command({vol.Required("type"): f"{WS_PREFIX}/get_backup"})
@websocket_api.require_admin
@websocket_api.async_response
async def websocket_get_backup(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    await _reset_reply(connection, msg, function_backups(hass).async_info("irrigation"))


@websocket_api.websocket_command({vol.Required("type"): f"{WS_PREFIX}/reset_config"})
@websocket_api.require_admin
@websocket_api.async_response
async def websocket_reset_config(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    async def work() -> Any:
        return await function_backups(hass).async_reset("irrigation", _IrrigationReset(hass), connection.user)
    await _reset_reply(connection, msg, work())


@websocket_api.websocket_command({vol.Required("type"): f"{WS_PREFIX}/restore_backup"})
@websocket_api.require_admin
@websocket_api.async_response
async def websocket_restore_backup(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    async def work() -> Any:
        return await function_backups(hass).async_restore("irrigation", _IrrigationReset(hass), connection.user)
    await _reset_reply(connection, msg, work())


WEBSOCKET_COMMANDS = (
    websocket_preview_legacy_migration,
    websocket_confirm_legacy_migration,
    websocket_get_config,
    websocket_save_config,
    websocket_get_state,
    websocket_subscribe,
    websocket_start_zone,
    websocket_start_program,
    websocket_skip_next,
    websocket_cancel_skip,
    websocket_stop_zone,
    websocket_pause,
    websocket_resume,
    websocket_stop_all,
    websocket_prepare_legacy_removal,
    websocket_get_backup,
    websocket_reset_config,
    websocket_restore_backup,
)


async def _service_user(hass: HomeAssistant, call: ServiceCall):
    if call.context.user_id is None:
        return None
    user = await hass.auth.async_get_user(call.context.user_id)
    if user is None:
        raise IrrigationOperationError("Utente Home Assistant non più disponibile.")
    return user


async def async_register_irrigation_api(hass: HomeAssistant) -> None:
    """Register websocket commands and Home Assistant actions once."""
    register_websocket_commands(hass, WEBSOCKET_COMMANDS)

    async def handle_start(call: ServiceCall) -> None:
        await _manager(hass).async_start_zone(
            call.data["zone_id"],
            call.data.get("duration_min"),
            await _service_user(hass, call),
            source="service",
            request_id=call.data.get("request_id"),
        )

    async def handle_stop(call: ServiceCall) -> None:
        await _manager(hass).async_stop_zone(
            call.data["zone_id"], await _service_user(hass, call), reason="service_stop"
        )

    async def handle_start_program(call: ServiceCall) -> None:
        await _manager(hass).async_start_program(
            call.data["program_id"], await _service_user(hass, call),
            source="service", request_id=call.data.get("request_id"),
        )

    async def handle_skip_next(call: ServiceCall) -> None:
        await _manager(hass).async_skip_next(call.data.get("program_id"), await _service_user(hass, call))

    async def handle_cancel_skip(call: ServiceCall) -> None:
        await _manager(hass).async_cancel_skip(call.data["skip_id"], await _service_user(hass, call))

    async def handle_pause(call: ServiceCall) -> None:
        await _manager(hass).async_pause(await _service_user(hass, call))

    async def handle_resume(call: ServiceCall) -> None:
        await _manager(hass).async_resume(await _service_user(hass, call))

    async def handle_stop_all(call: ServiceCall) -> None:
        await _manager(hass).async_stop_all(
            await _service_user(hass, call), reason="service_stop_all"
        )

    register_service(
        hass,
        "start_irrigation_zone",
        handle_start,
        schema=vol.Schema(
            {
                vol.Required("zone_id"): str,
                vol.Optional("duration_min"): vol.All(vol.Coerce(int), vol.Range(min=1, max=60)),
                vol.Optional("request_id"): str,
            }
        ),
    )
    register_service(
        hass, "stop_irrigation_zone", handle_stop, schema=vol.Schema({vol.Required("zone_id"): str})
    )
    register_service(hass, "start_irrigation_program", handle_start_program, schema=vol.Schema({
        vol.Required("program_id"): str, vol.Optional("request_id"): str,
    }))
    register_service(hass, "skip_next_irrigation", handle_skip_next, schema=vol.Schema({
        vol.Optional("program_id"): str,
    }))
    register_service(hass, "cancel_irrigation_skip", handle_cancel_skip, schema=vol.Schema({
        vol.Required("skip_id"): str,
    }))
    register_service(hass, "pause_irrigation", handle_pause)
    register_service(hass, "resume_irrigation", handle_resume)
    register_service(hass, "stop_all_irrigation", handle_stop_all)

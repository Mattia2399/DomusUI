"""What uses the most: the energy of the appliances the user chose to count.

The user picks energy meters of single appliances (smart plugs, appliance
sensors) in the Energy settings; Domus never guesses them. For the last 7 or
30 days each one is read from the Recorder hour by hour, like the history, and
priced with the tariff saved today. The rest of the house is the home
consumption of the same days minus what the chosen meters counted.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from datetime import UTC, timedelta
from typing import Any

from homeassistant.util import dt as dt_util

from .cost import estimate_cost
from .models import EnergyValidationError

MAX_APPLIANCES = 30
APPLIANCE_DAYS = (7, 30)
_APPLIANCE_ID = re.compile(r"^sensor\.[a-z0-9_]+$")


class InvalidAppliancesRequestError(EnergyValidationError):
    """The request asks for an unknown period."""

    code = "invalid_request"


def parse_appliances(raw: Any) -> tuple[str, ...]:
    """Strictly validate the chosen appliance meters; ``None`` means none."""
    if raw is None:
        return ()
    if not isinstance(raw, list):
        raise EnergyValidationError("Appliances must be a list of energy sensors")
    if len(raw) > MAX_APPLIANCES:
        raise EnergyValidationError(f"At most {MAX_APPLIANCES} appliances")
    if not all(isinstance(item, str) and _APPLIANCE_ID.fullmatch(item) for item in raw):
        raise EnergyValidationError("Each appliance must be a sensor entity id")
    if len(set(raw)) != len(raw):
        raise EnergyValidationError("An appliance is listed twice")
    return tuple(raw)


def _points(starts: Any, changes: Mapping[int, float | None]) -> list[dict[str, Any]]:
    return [
        {"start": start.isoformat(), "value": changes.get(round(start.astimezone(UTC).timestamp()))}
        for start in starts
    ]


def rank_appliances(
    hours: Any,
    appliances: tuple[str, ...],
    changes: Mapping[str, Mapping[int, float | None]],
    readable: set[str],
    tariff: Any,
    home_kwh: float | None,
) -> dict[str, Any]:
    """The ranking from hourly changes; separated from the Recorder for tests."""
    rows: list[dict[str, Any]] = []
    unavailable: list[str] = []
    counted = 0.0
    for entity_id in appliances:
        if entity_id not in readable:
            unavailable.append(entity_id)
            continue
        points = _points(hours, changes.get(entity_id, {}))
        values = [point["value"] for point in points if point["value"] is not None]
        if not values:
            unavailable.append(entity_id)
            continue
        kwh = round(max(0.0, sum(values)), 3)
        counted += kwh
        cost = estimate_cost(tariff, points, None, hourly=True) if tariff is not None else None
        rows.append({
            "entity_id": entity_id,
            "kwh": kwh,
            "cost": cost["import_cost"] if cost else None,
            "complete": len(values) == len(points),
        })
    rows.sort(key=lambda row: (-row["kwh"], row["entity_id"]))
    rest = None if home_kwh is None else round(max(0.0, home_kwh - counted), 3)
    return {
        "unit": "kWh",
        "home_kwh": None if home_kwh is None else round(home_kwh, 3),
        "counted_kwh": round(counted, 3),
        "rest_kwh": rest,
        "appliances": rows,
        "unavailable": unavailable,
        "currency": "EUR" if tariff is not None else None,
        "estimated": True,
    }


async def async_appliances(service: Any, profile: Any, days: Any) -> dict[str, Any]:
    """The ranking of the last ``days`` days, today included."""
    # History reads profiles: imported here, so profile_v2 can import this module.
    from .history import READABLE, RecorderUnavailableError, _changes, _read_statistics, resolve_range  # noqa: PLC0415
    from .meters import _recorder_instance  # noqa: PLC0415

    if isinstance(days, bool) or days not in APPLIANCE_DAYS:
        raise InvalidAppliancesRequestError("days must be 7 or 30")
    appliances: tuple[str, ...] = profile.appliances
    base = {"days": days, "configured": bool(appliances)}
    tz = dt_util.get_default_time_zone()
    now = dt_util.now()
    first = (now.astimezone(tz) - timedelta(days=days - 1)).replace(hour=0, minute=0, second=0, microsecond=0)
    hours = resolve_range(
        {"start": first.isoformat(), "end": now.isoformat(), "bucket": "hour"},
        now,
        tz,
        service.hass.config.time_zone,
    )
    try:
        history = await service.async_history(profile, {"range": f"{days}d"})
        home = (history.get("summary") or {}).get("consumption") or {}
        # Days without readings leave only a partial total: still the best measure of the house.
        value = home.get("value") if home.get("value") is not None else home.get("partial_value")
        home_kwh = float(value) if isinstance(value, (int, float)) and not isinstance(value, bool) else None
    except Exception:  # noqa: BLE001 - the ranking stands without the home total
        home_kwh = None
    if not appliances:
        return {**base, **rank_appliances(hours.starts, (), {}, set(), profile.tariff, home_kwh)}
    instance = _recorder_instance(service.hass)
    if instance is None:
        raise RecorderUnavailableError(
            "The Home Assistant Recorder is not running or still starting: history is not available yet"
        )
    report = await service.resolver.async_resolve(set(appliances))
    readable = {item for item in appliances if report.meters[item].status in READABLE}
    rows: Mapping[str, Any] = {}
    if readable:
        rows = await instance.async_add_executor_job(
            _read_statistics,
            service.hass,
            hours.start.astimezone(UTC),
            (hours.end - timedelta(microseconds=1)).astimezone(UTC),
            readable,
            "hour",
        )
    return {**base, **rank_appliances(hours.starts, appliances, _changes(rows), readable, profile.tariff, home_kwh)}

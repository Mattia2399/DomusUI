"""Contract power of the supply ("potenza impegnata") and how close the house is to it.

Italian meters tolerate 10% above the contract power indefinitely and disconnect
after a few minutes beyond it. Domus warns from 80%: "near" from 80%, "over"
beyond 110%. Only the power taken from the grid counts: solar and battery
supply the house behind the meter.
"""

from __future__ import annotations

import math
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

from .models import EnergyValidationError

CONTRACT_KEYS = frozenset({"power_kw", "warn"})
MIN_CONTRACT_KW = 0.5
MAX_CONTRACT_KW = 100.0
NEAR_RATIO = 0.8
OVER_RATIO = 1.1


@dataclass(frozen=True, slots=True)
class EnergyContract:
    """Validated contract power in kW and whether Domus warns before it."""

    power_kw: float
    warn: bool = True

    def as_document(self) -> dict[str, Any]:
        """Return the JSON-compatible stored representation."""
        return {"power_kw": self.power_kw, "warn": self.warn}


def parse_contract(raw: Any) -> EnergyContract | None:
    """Strictly validate a contract document; ``None`` means not set."""
    if raw is None:
        return None
    if not isinstance(raw, Mapping):
        raise EnergyValidationError("The contract must be an object")
    unknown = set(raw) - CONTRACT_KEYS
    if unknown:
        raise EnergyValidationError(f"Unknown contract keys: {', '.join(sorted(map(str, unknown)))}")
    power = raw.get("power_kw")
    if isinstance(power, bool) or not isinstance(power, (int, float)) or not math.isfinite(power):
        raise EnergyValidationError("Contract power must be a number")
    if not MIN_CONTRACT_KW <= power <= MAX_CONTRACT_KW:
        raise EnergyValidationError(
            f"Contract power must be between {MIN_CONTRACT_KW:g} and {MAX_CONTRACT_KW:g} kW"
        )
    warn = raw.get("warn", True)
    if not isinstance(warn, bool):
        raise EnergyValidationError("Contract warn must be true or false")
    return EnergyContract(power_kw=round(float(power), 3), warn=warn)


def contract_state(contract: EnergyContract | None, grid: Mapping[str, Any] | None) -> dict[str, Any] | None:
    """The contract with the power taken from the grid now and its level.

    ``grid`` is the grid module state; its ``net_power`` is positive when the
    house takes power. Without a valid reading the level is ``unknown``.
    """
    if contract is None:
        return None
    reading = None
    if isinstance(grid, Mapping):
        quantity = (grid.get("quantities") or {}).get("net_power")
        if isinstance(quantity, Mapping) and quantity.get("status") == "ok":
            value = quantity.get("value")
            if isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value):
                reading = float(value)
    level = "unknown"
    ratio = None
    if reading is not None:
        ratio = max(0.0, reading) / (contract.power_kw * 1000)
        level = "over" if ratio > OVER_RATIO else "near" if ratio >= NEAR_RATIO else "ok"
    return {
        "power_kw": contract.power_kw,
        "warn": contract.warn,
        "grid_power_w": None if reading is None else round(max(0.0, reading), 1),
        "ratio": None if ratio is None else round(ratio, 4),
        "level": level,
    }

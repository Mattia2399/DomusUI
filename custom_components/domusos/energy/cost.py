"""Estimated cost of a history period with the tariff saved today.

The tariff in force at each past moment is not stored, so the cost is always
an estimate with the current prices: every hour of grid import is priced in its
ARERA band (F1, F2, F3), the energy given to the grid is credited at the export
price, and VAT is added when the tariff has a rate. Fixed monthly fees are not
part of it. An hour without a reading is left out and the estimate says so.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from datetime import datetime
from typing import Any

from .tariff import EnergyTariff, TariffScheme, arera_band


def _money(value: float) -> float:
    return round(value, 2)


def _price(tariff: EnergyTariff, start: datetime) -> float:
    _, price = tariff.price_for(arera_band(start))
    return price


def estimate_cost(
    tariff: EnergyTariff,
    imports: Sequence[Mapping[str, Any]],
    exports: Sequence[Mapping[str, Any]] | None,
    *,
    hourly: bool,
) -> dict[str, Any] | None:
    """The estimate from the import (and export) points of one period.

    ``hourly`` points are priced in their band; other buckets only with a single
    price, since their band split is unknown. ``None`` when the prices of the
    buckets cannot be told.
    """
    if not hourly and tariff.scheme is not TariffScheme.SINGLE:
        return None
    vat = 1 + (tariff.vat_percent or 0) / 100
    complete = True
    imported = 0.0
    cost = 0.0
    for point in imports:
        value = point.get("value")
        if value is None:
            complete = False
            continue
        start = datetime.fromisoformat(point["start"])
        imported += value
        cost += value * _price(tariff, start)
    credit = None
    if exports is not None and tariff.export_price is not None:
        given = 0.0
        for point in exports:
            value = point.get("value")
            if value is None:
                complete = False
                continue
            given += value
        credit = _money(given * tariff.export_price)
    import_cost = _money(cost * vat)
    return {
        "currency": "EUR",
        "estimated": True,
        "basis": "current_tariff",
        "scheme": tariff.scheme.value,
        "import_kwh": round(imported, 3),
        "import_cost": import_cost,
        "export_credit": credit,
        "net": _money(import_cost - (credit or 0.0)),
        "vat_included": tariff.vat_percent is not None,
        "complete": complete,
    }

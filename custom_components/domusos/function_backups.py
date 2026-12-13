"""Start a function again from zero, keeping a copy for 30 days (decided 10/12/2026).

Each function (Climate, Irrigation, Security alerts, Waste collection, Energy) hands over
its stored documents through a small adapter. The copy is written before the
function is cleared, so a failure never loses the configuration. Restoring puts
the documents back through the function's own manager and removes the copy.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from copy import deepcopy
from datetime import UTC, datetime, timedelta
from typing import Any, Protocol

from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

from .const import DOMAIN

STORAGE_KEY = "domusos.function_backups.v1"
STORAGE_VERSION = 1
RETENTION = timedelta(days=30)
DATA_FUNCTION_BACKUPS = "function_backups"
FUNCTIONS = frozenset({"climate", "irrigation", "security", "waste", "energy"})


class FunctionResetError(Exception):
    code = "function_reset_error"


class BackupMissing(FunctionResetError):
    code = "backup_missing"


class ResetPermissionError(FunctionResetError):
    code = "unauthorized"


class FunctionAdapter(Protocol):
    def export(self) -> tuple[dict[str, Any], int]:
        """The documents to keep and the revision they were read at."""

    async def async_reset(self, user: Any, revision: int) -> None:
        """Make the house safe, then clear the function."""

    async def async_restore(self, documents: dict[str, Any], user: Any) -> None:
        """Put the kept documents back."""

    def summary(self, documents: dict[str, Any]) -> dict[str, int]:
        """A few counts the app shows next to the copy."""


def require_admin(user: Any) -> None:
    if user is None or getattr(user, "is_active", True) is not True or getattr(user, "is_admin", False) is not True:
        raise ResetPermissionError("Solo Owner e Admin possono ripartire da zero o ripristinare.")


class FunctionBackups:
    def __init__(self, hass: HomeAssistant, *, store: Any = None, clock: Callable[[], datetime] | None = None) -> None:
        self.store: Store[dict[str, Any]] = store if store is not None else Store(hass, STORAGE_VERSION, STORAGE_KEY)
        self._clock = clock or (lambda: datetime.now(UTC))
        self._lock = asyncio.Lock()
        self._loaded = False
        self.backups: dict[str, dict[str, Any]] = {}

    async def _async_load(self) -> None:
        if self._loaded:
            return
        raw = await self.store.async_load()
        backups = raw.get("backups") if isinstance(raw, dict) else None
        self.backups = {
            key: value for key, value in (backups or {}).items()
            if key in FUNCTIONS and isinstance(value, dict) and isinstance(value.get("documents"), dict)
            and isinstance(value.get("savedAt"), str) and isinstance(value.get("expiresAt"), str)
        }
        self._loaded = True

    def _prune(self) -> bool:
        now = self._clock()
        expired = [key for key, value in self.backups.items() if _parse(value["expiresAt"]) <= now]
        for key in expired:
            del self.backups[key]
        return bool(expired)

    async def _async_save(self) -> None:
        await self.store.async_save({"version": STORAGE_VERSION, "backups": deepcopy(self.backups)})

    @staticmethod
    def _info(entry: dict[str, Any] | None) -> dict[str, Any] | None:
        if entry is None:
            return None
        return {"savedAt": entry["savedAt"], "expiresAt": entry["expiresAt"], "summary": deepcopy(entry.get("summary", {}))}

    async def async_info(self, function: str) -> dict[str, Any] | None:
        async with self._lock:
            await self._async_load()
            if self._prune():
                await self._async_save()
            return self._info(self.backups.get(function))

    async def async_reset(self, function: str, adapter: FunctionAdapter, user: Any) -> dict[str, Any] | None:
        require_admin(user)
        async with self._lock:
            await self._async_load()
            self._prune()
            documents, revision = adapter.export()
            now = self._clock()
            self.backups[function] = {
                "savedAt": now.isoformat(),
                "expiresAt": (now + RETENTION).isoformat(),
                "summary": adapter.summary(documents),
                "documents": deepcopy(documents),
            }
            await self._async_save()
            await adapter.async_reset(user, revision)
            return self._info(self.backups[function])

    async def async_restore(self, function: str, adapter: FunctionAdapter, user: Any) -> dict[str, Any]:
        require_admin(user)
        async with self._lock:
            await self._async_load()
            self._prune()
            entry = self.backups.get(function)
            if entry is None:
                raise BackupMissing("Non c'è una copia da ripristinare.")
            await adapter.async_restore(deepcopy(entry["documents"]), user)
            del self.backups[function]
            await self._async_save()
            return {"restored": True}


def _parse(value: str) -> datetime:
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError:
        return datetime.min.replace(tzinfo=UTC)
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)


def function_backups(hass: HomeAssistant) -> FunctionBackups:
    """One shared store, created on first use."""
    data = hass.data.setdefault(DOMAIN, {})
    backups = data.get(DATA_FUNCTION_BACKUPS)
    if not isinstance(backups, FunctionBackups):
        backups = FunctionBackups(hass)
        data[DATA_FUNCTION_BACKUPS] = backups
    return backups

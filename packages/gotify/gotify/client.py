from __future__ import annotations

import httpx

from .exceptions import NotificationError

_LEVELS: dict[str, tuple[str, int]] = {
    "info": ("INFO", 3),
    "success": ("SUCCESS", 4),
    "warning": ("WARNING", 7),
    "error": ("ERROR", 10),
}


class _BaseGotify:
    """Shared configuration and payload helpers for Gotify clients."""

    def __init__(self, server: str, token: str, timeout: float = 5.0) -> None:
        server = (server or "").strip().rstrip("/")
        token = (token or "").strip()

        if not server.startswith(("http://", "https://")):
            raise NotificationError(
                "Gotify server URL is required and must start with http:// or https://."
            )
        if not token:
            raise NotificationError("Gotify token is required.")

        self.url = f"{server}/message"
        self.timeout = timeout
        self.headers = {
            "Authorization": f"Bearer {token}",
            "Accept": "application/json",
        }

    @staticmethod
    def _build_payload(title: str, message: str, priority: int) -> dict[str, str | int]:
        return {"title": title, "message": message, "priority": priority}

    @staticmethod
    def _level_args(level: str, title: str, message: str) -> tuple[str, str, int]:
        prefix, priority = _LEVELS[level]
        return title, f"[{prefix}]: {message}", priority


class SyncGotify(_BaseGotify):
    """Synchronous Gotify client backed by httpx.Client."""

    def __init__(
        self,
        server: str,
        token: str,
        timeout: float = 5.0,
        client: httpx.Client | None = None,
    ) -> None:
        super().__init__(server, token, timeout)
        self._client = client
        self._owns_client = False

    def __enter__(self) -> SyncGotify:
        if self._client is None:
            self._client = httpx.Client(headers=self.headers, timeout=self.timeout)
            self._owns_client = True
        return self

    def __exit__(self, *args: object) -> None:
        self.close()

    def close(self) -> None:
        """Close the underlying httpx.Client if owned by this instance."""
        if self._client is not None and self._owns_client:
            self._client.close()
            self._client = None
            self._owns_client = False

    def send(self, title: str, message: str, priority: int = 5) -> None:
        """Send a notification message synchronously."""
        payload = self._build_payload(title, message, priority)
        try:
            if self._client is not None:
                response = self._client.post(
                    self.url,
                    json=payload,
                    headers=self.headers,
                    timeout=self.timeout,
                )
            else:
                with httpx.Client(headers=self.headers, timeout=self.timeout) as client:
                    response = client.post(self.url, json=payload)
            response.raise_for_status()
        except httpx.HTTPError as exc:
            raise NotificationError(f"Failed to send Gotify notification: {exc}") from exc

    def success(self, title: str, message: str) -> None:
        """Send a success notification (priority 4)."""
        self.send(*self._level_args("success", title, message))

    def info(self, title: str, message: str) -> None:
        """Send an informational notification (priority 3)."""
        self.send(*self._level_args("info", title, message))

    def warning(self, title: str, message: str) -> None:
        """Send a warning notification (priority 7)."""
        self.send(*self._level_args("warning", title, message))

    def error(self, title: str, message: str) -> None:
        """Send an error notification (priority 10)."""
        self.send(*self._level_args("error", title, message))


class AsyncGotify(_BaseGotify):
    """Asynchronous Gotify client backed by httpx.AsyncClient."""

    def __init__(
        self,
        server: str,
        token: str,
        timeout: float = 5.0,
        client: httpx.AsyncClient | None = None,
    ) -> None:
        super().__init__(server, token, timeout)
        self._client = client
        self._owns_client = False

    async def __aenter__(self) -> AsyncGotify:
        if self._client is None:
            self._client = httpx.AsyncClient(headers=self.headers, timeout=self.timeout)
            self._owns_client = True
        return self

    async def __aexit__(self, *args: object) -> None:
        await self.aclose()

    async def aclose(self) -> None:
        """Close the underlying httpx.AsyncClient if owned by this instance."""
        if self._client is not None and self._owns_client:
            await self._client.aclose()
            self._client = None
            self._owns_client = False

    async def send(self, title: str, message: str, priority: int = 5) -> None:
        """Send a notification message asynchronously."""
        payload = self._build_payload(title, message, priority)
        try:
            if self._client is not None:
                response = await self._client.post(
                    self.url,
                    json=payload,
                    headers=self.headers,
                    timeout=self.timeout,
                )
            else:
                async with httpx.AsyncClient(headers=self.headers, timeout=self.timeout) as client:
                    response = await client.post(self.url, json=payload)
            response.raise_for_status()
        except httpx.HTTPError as exc:
            raise NotificationError(f"Failed to send Gotify notification: {exc}") from exc

    async def success(self, title: str, message: str) -> None:
        """Send a success notification asynchronously (priority 4)."""
        await self.send(*self._level_args("success", title, message))

    async def info(self, title: str, message: str) -> None:
        """Send an informational notification asynchronously (priority 3)."""
        await self.send(*self._level_args("info", title, message))

    async def warning(self, title: str, message: str) -> None:
        """Send a warning notification asynchronously (priority 7)."""
        await self.send(*self._level_args("warning", title, message))

    async def error(self, title: str, message: str) -> None:
        """Send an error notification asynchronously (priority 10)."""
        await self.send(*self._level_args("error", title, message))


Gotify = SyncGotify

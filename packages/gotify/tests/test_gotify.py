from __future__ import annotations

import io
import json
import os
import unittest
from contextlib import redirect_stderr
from unittest.mock import call, patch

import httpx

from gotify import AsyncGotify, Gotify, NotificationError, SyncGotify
from gotify.gotify_cli import PACKAGE_ENV, main


def make_recording_transport(
    captured: list[httpx.Request],
    status_code: int = 200,
    error: Exception | None = None,
) -> httpx.MockTransport:
    def handler(request: httpx.Request) -> httpx.Response:
        captured.append(request)
        if error is not None:
            raise error
        return httpx.Response(status_code=status_code, request=request)

    return httpx.MockTransport(handler)


class TestSyncGotify(unittest.TestCase):
    def test_alias_and_init_validation(self) -> None:
        self.assertIs(Gotify, SyncGotify)
        client = SyncGotify("https://gotify.example.com/", "app-token")
        self.assertEqual(client.url, "https://gotify.example.com/message")
        self.assertEqual(client.headers["Authorization"], "Bearer app-token")

        with self.assertRaises(NotificationError):
            SyncGotify("", "app-token")
        with self.assertRaises(NotificationError):
            SyncGotify("https://gotify.example.com", "")
        with self.assertRaises(NotificationError):
            SyncGotify("gotify.example.com", "app-token")

    def test_send_and_level_helpers_with_shared_client(self) -> None:
        captured: list[httpx.Request] = []
        http_client = httpx.Client(transport=make_recording_transport(captured))

        with SyncGotify("https://gotify.example.com", "app-token", client=http_client) as client:
            client.send("Backup", "Completed", priority=8)
            client.info("Host", "ok")
            client.success("Host", "ok")
            client.warning("Host", "ok")
            client.error("Host", "ok")

        # External client must remain open after exiting SyncGotify context
        self.assertFalse(http_client.is_closed)
        http_client.close()

        self.assertEqual(len(captured), 5)
        self.assertEqual(str(captured[0].url), "https://gotify.example.com/message")
        self.assertEqual(captured[0].headers["authorization"], "Bearer app-token")
        self.assertEqual(
            [json.loads(req.content) for req in captured],
            [
                {"title": "Backup", "message": "Completed", "priority": 8},
                {"title": "Host", "message": "[INFO]: ok", "priority": 3},
                {"title": "Host", "message": "[SUCCESS]: ok", "priority": 4},
                {"title": "Host", "message": "[WARNING]: ok", "priority": 7},
                {"title": "Host", "message": "[ERROR]: ok", "priority": 10},
            ],
        )

    def test_context_manager_closes_owned_client(self) -> None:
        with SyncGotify("https://gotify.example.com", "app-token") as client:
            underlying = client._client
            self.assertIsNotNone(underlying)
            self.assertFalse(underlying.is_closed)
        self.assertTrue(underlying.is_closed)

    def test_send_wraps_http_status_and_transport_errors(self) -> None:
        captured: list[httpx.Request] = []
        http_500 = httpx.Client(transport=make_recording_transport(captured, status_code=500))
        client = SyncGotify("https://gotify.example.com", "app-token", client=http_500)
        with self.assertRaises(NotificationError):
            client.send("Host", "Down")
        http_500.close()

        http_err = httpx.Client(
            transport=make_recording_transport(captured, error=httpx.ConnectTimeout("timed out"))
        )
        client = SyncGotify("https://gotify.example.com", "app-token", client=http_err)
        with self.assertRaises(NotificationError):
            client.send("Host", "Down")
        http_err.close()

    def test_standalone_send_without_context_manager(self) -> None:
        captured: list[httpx.Request] = []
        transport = make_recording_transport(captured)
        with patch("gotify.client.httpx.Client", return_value=httpx.Client(transport=transport)):
            client = SyncGotify("https://gotify.example.com", "app-token")
            client.send("Backup", "Completed")

        self.assertEqual(len(captured), 1)
        self.assertEqual(
            json.loads(captured[0].content),
            {"title": "Backup", "message": "Completed", "priority": 5},
        )


class TestAsyncGotify(unittest.IsolatedAsyncioTestCase):
    async def test_async_send_and_level_helpers_with_shared_client(self) -> None:
        captured: list[httpx.Request] = []
        http_client = httpx.AsyncClient(transport=make_recording_transport(captured))

        async with AsyncGotify("https://gotify.example.com", "app-token", client=http_client) as client:
            await client.send("Backup", "Completed", priority=8)
            await client.info("Host", "ok")
            await client.success("Host", "ok")
            await client.warning("Host", "ok")
            await client.error("Host", "ok")

        self.assertFalse(http_client.is_closed)
        await http_client.aclose()

        self.assertEqual(len(captured), 5)
        self.assertEqual(str(captured[0].url), "https://gotify.example.com/message")
        self.assertEqual(captured[0].headers["authorization"], "Bearer app-token")
        self.assertEqual(
            [json.loads(req.content) for req in captured],
            [
                {"title": "Backup", "message": "Completed", "priority": 8},
                {"title": "Host", "message": "[INFO]: ok", "priority": 3},
                {"title": "Host", "message": "[SUCCESS]: ok", "priority": 4},
                {"title": "Host", "message": "[WARNING]: ok", "priority": 7},
                {"title": "Host", "message": "[ERROR]: ok", "priority": 10},
            ],
        )

    async def test_async_context_manager_closes_owned_client(self) -> None:
        async with AsyncGotify("https://gotify.example.com", "app-token") as client:
            underlying = client._client
            self.assertIsNotNone(underlying)
            self.assertFalse(underlying.is_closed)
        self.assertTrue(underlying.is_closed)

    async def test_async_send_wraps_http_errors(self) -> None:
        captured: list[httpx.Request] = []
        http_err = httpx.AsyncClient(
            transport=make_recording_transport(captured, error=httpx.ConnectError("refused"))
        )
        client = AsyncGotify("https://gotify.example.com", "app-token", client=http_err)
        with self.assertRaises(NotificationError):
            await client.send("Host", "Down")
        await http_err.aclose()

    async def test_async_standalone_send_without_context_manager(self) -> None:
        captured: list[httpx.Request] = []
        transport = make_recording_transport(captured)
        with patch("gotify.client.httpx.AsyncClient", return_value=httpx.AsyncClient(transport=transport)):
            client = AsyncGotify("https://gotify.example.com", "app-token")
            await client.send("API", "Started")

        self.assertEqual(len(captured), 1)
        self.assertEqual(
            json.loads(captured[0].content),
            {"title": "API", "message": "Started", "priority": 5},
        )


class TestGotifyCLI(unittest.TestCase):
    @patch("gotify.gotify_cli.load_dotenv")
    def test_cli_send_with_env_and_priority(self, mock_dotenv: object) -> None:
        captured: list[httpx.Request] = []
        transport = make_recording_transport(captured)
        with patch.dict(
            os.environ,
            {"GOTIFY_SERVER": "https://gotify.example.com", "GOTIFY_TOKEN": "cli-token"},
            clear=True,
        ), patch("gotify.client.httpx.Client", return_value=httpx.Client(transport=transport)):
            exit_code = main(["-t", "Server", "-m", "Hello", "-p", "7"])

        self.assertEqual(exit_code, 0)
        self.assertEqual(mock_dotenv.call_args_list, [call(), call(PACKAGE_ENV)])
        self.assertEqual(
            json.loads(captured[0].content),
            {"title": "Server", "message": "Hello", "priority": 7},
        )

    @patch("gotify.gotify_cli.load_dotenv")
    def test_cli_level_option(self, _mock_dotenv: object) -> None:
        captured: list[httpx.Request] = []
        transport = make_recording_transport(captured)
        with patch("gotify.client.httpx.Client", return_value=httpx.Client(transport=transport)):
            exit_code = main(
                [
                    "-t",
                    "Storage",
                    "-m",
                    "90% full",
                    "-l",
                    "warning",
                    "--server",
                    "https://gotify.example.com",
                    "--token",
                    "flag-token",
                ]
            )

        self.assertEqual(exit_code, 0)
        self.assertEqual(
            json.loads(captured[0].content),
            {"title": "Storage", "message": "[WARNING]: 90% full", "priority": 7},
        )

    @patch("gotify.gotify_cli.load_dotenv")
    def test_cli_missing_credentials_returns_error(self, _mock_dotenv: object) -> None:
        stderr = io.StringIO()
        with patch.dict(os.environ, {}, clear=True), redirect_stderr(stderr):
            exit_code = main(["-t", "Server", "-m", "Hello"])

        self.assertEqual(exit_code, 1)
        self.assertIn("Error:", stderr.getvalue())

    @patch("gotify.gotify_cli.load_dotenv")
    def test_cli_request_failure_returns_error(self, _mock_dotenv: object) -> None:
        captured: list[httpx.Request] = []
        transport = make_recording_transport(captured, error=httpx.ConnectError("refused"))
        stderr = io.StringIO()
        with patch.dict(
            os.environ,
            {"GOTIFY_SERVER": "https://gotify.example.com", "GOTIFY_TOKEN": "cli-token"},
            clear=True,
        ), patch("gotify.client.httpx.Client", return_value=httpx.Client(transport=transport)), redirect_stderr(
            stderr
        ):
            exit_code = main(["-t", "Server", "-m", "Hello"])

        self.assertEqual(exit_code, 1)
        self.assertIn("Failed to send Gotify notification", stderr.getvalue())


if __name__ == "__main__":
    unittest.main()

from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path
from typing import Sequence

from dotenv import load_dotenv

from .client import SyncGotify
from .exceptions import NotificationError

LEVELS = ("info", "success", "warning", "error")
PACKAGE_ENV = Path(__file__).resolve().parent.parent / ".env"


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Gotify CLI")
    parser.add_argument("-t", "--title", required=True, help="Notification title")
    parser.add_argument("-m", "--message", required=True, help="Notification message")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("-p", "--priority", type=int, default=5, help="Notification priority (default: 5)")
    group.add_argument("-l", "--level", choices=LEVELS, help="Semantic level (sets prefix and priority)")
    parser.add_argument("--server", help="Gotify server URL (overrides GOTIFY_SERVER)")
    parser.add_argument("--token", help="Gotify app token (overrides GOTIFY_TOKEN)")
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    load_dotenv()
    load_dotenv(PACKAGE_ENV)
    args = build_parser().parse_args(argv)

    server = args.server or os.getenv("GOTIFY_SERVER") or ""
    token = args.token or os.getenv("GOTIFY_TOKEN") or ""

    try:
        with SyncGotify(server, token) as client:
            if args.level:
                getattr(client, args.level)(args.title, args.message)
            else:
                client.send(args.title, args.message, priority=args.priority)
    except NotificationError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())

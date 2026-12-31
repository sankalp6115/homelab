import os
import re
import shutil
import subprocess
import argparse
import uvicorn
from pathlib import Path
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from dotenv import load_dotenv
from gotify import Gotify

CONFIG_DIR = Path(__file__).resolve().parents[3] / "config"
load_dotenv(CONFIG_DIR / "ports.env")
load_dotenv(CONFIG_DIR / "secrets.env")

GOTIFY_TOKEN = os.getenv("GOTIFY_TOKEN")
GOTIFY_SERVER = os.getenv("GOTIFY_SERVER")
if not GOTIFY_TOKEN or not GOTIFY_SERVER:
    raise RuntimeError("GOTIFY_TOKEN and GOTIFY_SERVER environment variables are required")
gotify = Gotify(GOTIFY_SERVER, GOTIFY_TOKEN)


@asynccontextmanager
async def lifespan(app: FastAPI):
    gotify.info("Homelab", "Home is Up")
    yield
    gotify.error("Homelab", "Home is Down")


app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

FRONTEND_FOLDER = Path(__file__).parent.parent / "frontend" / "dist"

app.mount("/assets", StaticFiles(directory=FRONTEND_FOLDER / "assets"), name="assets")

ANSI_RE = re.compile(r"\x1b\[[0-9;]*m")


def _find_cli(cmd: str) -> str | None:
    # Prefer the real control-layer CLI over any stale .venv/bin/homelab shim
    candidate = Path.home() / "system_scripts" / "control-layer" / cmd
    if candidate.is_file():
        return str(candidate)
    return shutil.which(cmd)


def _run_cli(args: list[str], timeout: float = 3.0) -> str:
    exe = _find_cli(args[0])
    if not exe:
        return ""
    try:
        out = subprocess.check_output([exe, *args[1:]], text=True, stderr=subprocess.DEVNULL, timeout=timeout)
        return ANSI_RE.sub("", out)
    except Exception:
        return ""


def _parse_kv_lines(text: str) -> dict[str, str]:
    data: dict[str, str] = {}
    for line in text.splitlines():
        if ":" in line:
            k, v = line.split(":", 1)
            data[k.strip()] = v.strip()
    return data


def _read_server_battery() -> dict:
    """Read host server battery via `homelab battery`, with sysfs/psutil/pmset fallbacks."""
    cli_out = _run_cli(["homelab", "battery"])
    if cli_out:
        kv = _parse_kv_lines(cli_out)
        level_str = kv.get("Battery Level", "").rstrip("%").strip()
        if level_str.isdigit():
            plugged = kv.get("Plugged", "")
            status = kv.get("Status", "")
            charging = "charging" in status.lower() and "not charging" not in status.lower()
            return {
                "level": max(0, min(100, int(level_str))),
                "charging": charging or ("PLUGGED" in plugged.upper()),
                "status": status or plugged or "Unknown",
                "plugged": plugged or "Unknown",
                "present": kv.get("Present", "true").lower() == "true",
            }

    power_supply = Path("/sys/class/power_supply")
    if power_supply.exists():
        for bat in sorted(power_supply.glob("BAT*")):
            cap_file = bat / "capacity"
            status_file = bat / "status"
            if cap_file.exists():
                try:
                    level = int(cap_file.read_text().strip())
                    status = status_file.read_text().strip() if status_file.exists() else ""
                    return {
                        "level": max(0, min(100, level)),
                        "charging": status.lower() in ("charging", "full"),
                        "status": status or "Unknown",
                        "plugged": "AC" if status.lower() in ("charging", "full") else "Battery",
                        "present": True,
                    }
                except Exception:
                    pass

    try:
        out = subprocess.check_output(["pmset", "-g", "batt"], text=True, timeout=1)
        m = re.search(r"(\d+)%", out)
        if m:
            charging = "AC Power" in out or "charging" in out.lower()
            return {
                "level": max(0, min(100, int(m.group(1)))),
                "charging": charging,
                "status": "Charging" if charging else "Discharging",
                "plugged": "AC Power" if charging else "Battery",
                "present": True,
            }
    except Exception:
        pass

    return {"level": 100, "charging": True, "status": "AC", "plugged": "AC", "present": False}


def _read_storage() -> dict:
    cli_out = _run_cli(["homelab", "storage"])
    if cli_out:
        kv = _parse_kv_lines(cli_out)
        used_raw = kv.get("Storage Used", "")
        pct_match = re.search(r"\((\d+)%\)", used_raw)
        return {
            "total": kv.get("Total Capacity", "--"),
            "used": used_raw or "--",
            "left": kv.get("Storage Left", "--"),
            "percent": int(pct_match.group(1)) if pct_match else 0,
        }
    usage = shutil.disk_usage("/")
    total_g = round(usage.total / (1024 ** 3))
    used_g = round(usage.used / (1024 ** 3))
    free_g = round(usage.free / (1024 ** 3))
    pct = round((usage.used / usage.total) * 100) if usage.total else 0
    return {"total": f"{total_g}G", "used": f"{used_g}G ({pct}%)", "left": f"{free_g}G", "percent": pct}


def _read_iface_ip(iface: str) -> dict:
    try:
        out = subprocess.check_output(["ip", "-4", "-brief", "addr", "show", iface], text=True, stderr=subprocess.DEVNULL, timeout=1.5)
        parts = out.strip().split()
        if len(parts) >= 3:
            state = parts[1]
            ip_addr = parts[2].split("/")[0]
            return {"interface": iface, "ip": ip_addr, "up": state.upper() == "UP"}
    except Exception:
        pass
    return {"interface": iface, "ip": "N/A", "up": False}


def _read_network() -> dict:
    tailscale = _read_iface_ip("eth0")
    wifi = _read_iface_ip("eth2")

    wifi_cli = _run_cli(["homelab", "wifi"])
    if wifi_cli:
        kv = _parse_kv_lines(wifi_cli)
        wifi["gateway"] = kv.get("Gateway", "")
        wifi["speed"] = kv.get("Link Speed", "")

    return {"tailscale": tailscale, "wifi": wifi}


def _read_app_list() -> list[dict]:
    cli_out = _run_cli(["homelab", "app-list"])
    apps: list[dict] = []
    if not cli_out:
        return apps

    for line in cli_out.splitlines():
        m = re.match(r"^\s*([a-zA-Z0-9_-]+)\s+(\d+)\s+[●○]?\s*(running|stopped)\s*$", line.strip())
        if m:
            apps.append({
                "name": m.group(1),
                "port": int(m.group(2)),
                "status": m.group(3).lower(),
            })
    return apps


def _read_overview() -> dict:
    cli_out = _run_cli(["homelab-status"])
    if cli_out:
        kv = _parse_kv_lines(cli_out)
        return {
            "hostname": kv.get("Hostname", "ROG"),
            "uptime": kv.get("Uptime", "--"),
            "cpu": kv.get("CPU", "--"),
            "ram": kv.get("RAM", "--"),
        }
    return {"hostname": os.uname().nodename, "uptime": "--", "cpu": "--", "ram": "--"}


@app.get("/favicon.svg")
async def favicon():
    return FileResponse(FRONTEND_FOLDER / "favicon.svg")


@app.get("/api/system-status")
async def system_status():
    apps = _read_app_list()
    # Map both raw names (file_server, paper_boy) and frontend IDs (nas, paper-boy)
    alias_map = {
        "file_server": "nas",
        "paper_boy": "paper-boy",
        "yt_downloader": "yt-downloader",
        "idea_inbox": "idea-inbox",
    }
    app_status_map = {}
    for a in apps:
        state = "up" if a["status"] == "running" else "down"
        app_status_map[a["name"]] = state
        if a["name"] in alias_map:
            app_status_map[alias_map[a["name"]]] = state

    return {
        "online": True,
        "overview": _read_overview(),
        "battery": _read_server_battery(),
        "storage": _read_storage(),
        "network": _read_network(),
        "apps": apps,
        "appStatusMap": app_status_map,
    }


@app.get("/{full_path:path}")
async def serve_spa(full_path: str):
    if full_path:
        dist_root = FRONTEND_FOLDER.resolve()
        candidate = (dist_root / full_path).resolve()
        if dist_root in candidate.parents and candidate.is_file():
            return FileResponse(candidate)
    return FileResponse(FRONTEND_FOLDER / "index.html")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Backend Server")
    parser.add_argument("--port", type=int, default=8000, help="Port to bind the server to")
    args = parser.parse_args()

    uvicorn.run("main:app", port=args.port, host="0.0.0.0")

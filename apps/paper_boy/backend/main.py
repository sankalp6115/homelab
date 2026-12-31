import os
import argparse
import asyncio
import random
import uvicorn
import json
from pathlib import Path
from contextlib import asynccontextmanager
from fastapi import FastAPI, WebSocket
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
    gotify.info("Homelab", "Paper Boy is Up")
    yield
    gotify.error("Homelab", "Paper Boy is Down")


app = FastAPI(lifespan=lifespan)

connected_players = []
connected_controllers = []

state = {
    "hud_hidden": False,
    "clock_format": "24",
    "banner_text": "",
    "slideshow": {"enabled": False, "interval_minutes": 5.0},
    "current_media": None,
}

slideshow_task: asyncio.Task | None = None


async def broadcast_to(clients: list[WebSocket], payload: dict):
    message = json.dumps(payload)
    for client in list(clients):
        try:
            await client.send_text(message)
        except Exception:
            if client in clients:
                clients.remove(client)


async def run_slideshow():
    while state["slideshow"]["enabled"]:
        assets = get_assets()
        pool = assets["video"] + assets["image"]
        if pool:
            candidates = [m for m in pool if m != state["current_media"]] or pool
            chosen = random.choice(candidates)
            state["current_media"] = chosen
            await broadcast_to(connected_players, {"type": "switch_video", "video": chosen})
            await broadcast_to(connected_controllers, {"type": "now_playing", "name": chosen})
        interval_sec = max(5.0, float(state["slideshow"]["interval_minutes"]) * 60.0)
        await asyncio.sleep(interval_sec)


def restart_slideshow():
    global slideshow_task
    if slideshow_task and not slideshow_task.done():
        slideshow_task.cancel()
        slideshow_task = None
    if state["slideshow"]["enabled"]:
        slideshow_task = asyncio.create_task(run_slideshow())


async def broadcast_player_count():
    await broadcast_to(connected_players, {
        "type": "stats",
        "players": len(connected_players)
    })

@app.websocket("/ws/player")
async def player_ws(websocket: WebSocket):
    await websocket.accept()
    connected_players.append(websocket)
    await broadcast_player_count()
    await websocket.send_text(json.dumps({"type": "sync_state", **state}))
    
    try: 
        while True:
            data = await websocket.receive_text()
            try:
                msg = json.loads(data)
                if msg.get("type") == "ping":
                    await websocket.send_text(json.dumps({"type": "pong"}))
            except json.JSONDecodeError:
                pass 
    except Exception:
        if websocket in connected_players:
            connected_players.remove(websocket)
        await broadcast_player_count()


@app.websocket("/ws/controller")
async def controller_ws(websocket: WebSocket):
    await websocket.accept()
    connected_controllers.append(websocket)
    await websocket.send_text(json.dumps({"type": "sync_state", **state}))
    try:
        async for message in websocket.iter_text():
            try:
                data = json.loads(message)
            except json.JSONDecodeError:
                data = {
                    "type": "switch_video",
                    "video": message,
                }

            msg_type = data.get("type")
            if msg_type == "hud_visibility":
                state["hud_hidden"] = bool(data.get("hidden", False))
                await broadcast_to(connected_players, data)
                await broadcast_to(connected_controllers, {"type": "sync_state", **state})
            elif msg_type == "clock_format":
                state["clock_format"] = "12" if str(data.get("format")) == "12" else "24"
                await broadcast_to(connected_players, data)
                await broadcast_to(connected_controllers, {"type": "sync_state", **state})
            elif msg_type == "text_banner":
                state["banner_text"] = str(data.get("text", ""))
                await broadcast_to(connected_players, data)
                await broadcast_to(connected_controllers, {"type": "sync_state", **state})
            elif msg_type == "slideshow":
                state["slideshow"]["enabled"] = bool(data.get("enabled", False))
                interval = data.get("interval_minutes", state["slideshow"]["interval_minutes"])
                try:
                    state["slideshow"]["interval_minutes"] = max(0.1, float(interval))
                except (TypeError, ValueError):
                    pass
                restart_slideshow()
                await broadcast_to(connected_controllers, {"type": "sync_state", **state})
            else:
                if msg_type == "switch_video":
                    state["current_media"] = data.get("video")
                await broadcast_to(connected_players, data)
    except Exception:
        pass
    finally:
        if websocket in connected_controllers:
            connected_controllers.remove(websocket)

DIR_PATH = Path(__file__).resolve().parent.parent / "assets"

@app.get("/api/assets")
def get_assets():
    assets = {
        "video": [],
        "image": [],
        "audio": [],
        "overlay": []
    }
    
    exts = {
        "video": {".mp4", ".webm", ".ogg", ".mov"},
        "image": {".png", ".jpg", ".jpeg", ".webp", ".gif"},
        "audio": {".mp3", ".wav", ".ogg", ".m4a", ".aac"},
        "overlay": {".gif", ".png", ".webm"}
    }
    
    for category in assets.keys():
        category_dir = DIR_PATH / category
        if not category_dir.exists():
            print(f"Could not find category directory: {category_dir}")
            continue
            
        for file in os.listdir(category_dir):
            ext = os.path.splitext(file)[1].lower()
            if ext in exts[category]:
                if category in ["video", "image"]:
                    assets[category].append(file)
                else:
                    name = os.path.splitext(file)[0].replace("-", " ").replace("_", " ").title()
                    assets[category].append({
                        "name": name,
                        "file": file
                    })

    assets["video"].sort()
    assets["image"].sort()
    assets["audio"].sort(key=lambda x: x["name"])
    assets["overlay"].sort(key=lambda x: x["name"])
    
    return assets

FRONTEND_DIR = Path(__file__).parent.parent / "frontend" / "dist"

@app.get("/controller")
async def controller():
    return FileResponse(FRONTEND_DIR / "controller.html")

@app.get("/")
async def home():
    return FileResponse(FRONTEND_DIR / "index.html")

if DIR_PATH.exists():
    app.mount("/assets", StaticFiles(directory=str(DIR_PATH)), name="assets")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Backend Server")
    parser.add_argument("--port", type=int, default=8000, help="Port to bind the server to")
    args = parser.parse_args()

    uvicorn.run("main:app", port=args.port, host="0.0.0.0")
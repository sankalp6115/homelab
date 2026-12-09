import os
import argparse
import asyncio
import uvicorn
import json
from pathlib import Path
from fastapi import FastAPI, WebSocket
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from dotenv import load_dotenv, find_dotenv

ENV_FILE = Path(__file__).parent.parent / ".env"
load_dotenv(dotenv_path=ENV_FILE)

try:
    from gotify import Gotify
    GOTIFY_TOKEN = os.getenv("GOTIFY_TOKEN")
    GOTIFY_SERVER = os.getenv("GOTIFY_SERVER")
    gotify = Gotify(GOTIFY_SERVER, GOTIFY_TOKEN) if (GOTIFY_SERVER and GOTIFY_TOKEN) else None
except Exception:
    gotify = None

app = FastAPI()

connected_players = []

async def broadcast_player_count():
    data = json.dumps({
        "type": "stats",
        "players": len(connected_players)
    })

    for player in connected_players:
        await player.send_text(data)

@app.websocket("/ws/player")
async def player_ws(websocket: WebSocket):
    await websocket.accept()
    connected_players.append(websocket)
    await broadcast_player_count()
    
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
    async for message in websocket.iter_text():
        try:
            data = json.loads(message)
        except json.JSONDecodeError:
            data = {
                "type": "switch_video",
                "video": message,
            }

        for player in connected_players:
            try:
                await player.send_text(json.dumps(data))
            except Exception:
                pass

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

    if gotify:
        try:
            gotify.info("Paper Boy Up", f"Paper Boy started on port {args.port}")
        except Exception:
            pass

    uvicorn.run("main:app", port=args.port, host="0.0.0.0")
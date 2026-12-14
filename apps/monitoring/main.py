import os
from pathlib import Path

from fastapi import FastAPI
import subprocess
import uvicorn
import json
from dotenv import load_dotenv

CONFIG_DIR = Path(__file__).resolve().parents[2] / "config"
load_dotenv(CONFIG_DIR / "ports.env")
load_dotenv(CONFIG_DIR / "secrets.env")

app = FastAPI()

@app.get("/battery")
def battery():
    data = subprocess.run(
        ["termux-battery-status"],
        capture_output=True,
        text=True
    )

    return json.loads(data.stdout)

@app.get("/storage")
def storage():
    data = subprocess.run(
        ["df","-h","/data"],
        capture_output=True,
        text=True
    )

    lines = data.stdout.strip().splitlines()
    if len(lines) > 1:
        parts = lines[1].split()
        # parts = [Filesystem, Size, Used, Avail, Use%, Mounted_on]
        size = parts[1]
        used_space = parts[2]
        available_space = parts[3]
        percent_used = parts[4]

    return {
        "Total Space": size,
        "Used Space": used_space,
        "Available": available_space,
        "Used": percent_used
    }

if __name__ == "__main__":
    uvicorn.run("main:app", port=int(os.getenv("MONITORING_PORT") or "8000"), host="0.0.0.0",reload=True)

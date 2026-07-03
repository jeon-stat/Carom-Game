from __future__ import annotations

from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .pooltool_adapter import simulate_request


repo_root = Path(__file__).resolve().parents[2]

app = FastAPI(title="Carom Game Pooltool Server", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/simulate-shot")
def simulate_shot(payload: dict[str, Any]) -> dict[str, Any]:
    try:
        return simulate_request(payload)
    except Exception as exc:  # pragma: no cover - surfaced to the client
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/")
def index() -> FileResponse:
    return FileResponse(repo_root / "index.html")


app.mount("/", StaticFiles(directory=str(repo_root), html=True), name="frontend")

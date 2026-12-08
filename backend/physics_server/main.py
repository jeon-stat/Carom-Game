from __future__ import annotations

from pathlib import Path
from typing import Any
import traceback
import sys

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from .pooltool_adapter import simulate_request, load_pooltool, PROFILE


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
def health() -> dict[str, Any]:
    try:
        load_pooltool()
        return {"status": "ok", "physicsReady": True, "profileId": PROFILE["id"]}
    except Exception:
        traceback.print_exc(file=sys.stderr)
        return {"status": "degraded", "physicsReady": False, "profileId": PROFILE["id"],
                "message": "물리 엔진을 불러오지 못했습니다. 설치 상태와 서버 로그를 확인해 주세요."}


@app.post("/simulate-shot")
def simulate_shot(payload: dict[str, Any]) -> dict[str, Any]:
    try:
        return simulate_request(payload)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:  # pragma: no cover - surfaced to the client
        traceback.print_exc(file=sys.stderr)
        detail = "타구 계산에 실패했습니다. 서버 로그를 확인한 뒤 다시 시도해 주세요."
        raise HTTPException(status_code=500, detail=detail) from exc


@app.get("/")
def index() -> FileResponse:
    return FileResponse(repo_root / "index.html")


FRONTEND_FILES = {"main.js", "styles.css", "shotGeometry.js", "shotRequestBuilder.js", "trajectoryPlayer.js",
                  "pooltoolPhysicsClient.js", "physics-profile.json", "runtime-config.js"}


@app.get("/{asset_path:path}")
def frontend_file(asset_path: str) -> FileResponse:
    if asset_path not in FRONTEND_FILES:
        raise HTTPException(status_code=404)
    return FileResponse(repo_root / asset_path)

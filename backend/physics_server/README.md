# Pooltool Physics Server

This FastAPI app exposes `POST /simulate-shot` and serves the web frontend from
the repository root.

## Install

```bash
pip install -r backend/physics_server/requirements.txt
```

On Windows, the requirements file already enables the Panda3D archive index,
which is needed for `pooltool-billiards` to install correctly.

## Run

```bash
uvicorn backend.physics_server.main:app --reload
```

Open `http://127.0.0.1:8000/` after starting the server.

## Representative Shot Validation

Run a small regression pass over the key shot types:

```bash
python backend/physics_server/validate_representative_shots.py --pretty
```

The report covers:

- a straight single-ball shot
- a head-on two-ball transfer
- a cushion rebound
- a draw shot
- a follow shot

## Deployment

The repository includes a root `Dockerfile` and `render.yaml` so the same FastAPI
service can be deployed as a single web process. The backend serves the frontend
from the repository root, so the deployed site and the `/simulate-shot` API stay
on the same origin.

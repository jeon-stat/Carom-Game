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

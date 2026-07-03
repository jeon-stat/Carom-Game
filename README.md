# Carom Game

This repo now supports a local-first flow:

1. Run `launch_game.cmd` on Windows.
2. It starts the local FastAPI + pooltool backend.
3. It opens the browser to the game automatically.
4. The frontend and backend stay on the same local origin.
5. If the default port is already in use, the launcher picks another free local port and opens that one instead.

## Local Run

Double-click:

- `launch_game.cmd`

Or run from a terminal:

```bash
python launch_game.py
```

## Notes

- The app is still a browser-based game, not a native 3D desktop engine.
- The backend handles the physics simulation.
- The browser window is the game window.
- If you want a true single-file `.exe` later, this launcher is the part we package.

## Physics

The physics backend is `pooltool-billiards`, served by FastAPI from:

- `/simulate-shot`
- `/health`

The frontend replays the trajectory returned by the backend and does not run its own physics while the shot is in motion.

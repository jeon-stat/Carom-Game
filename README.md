# Four Ball Carom Prototype

Python-based 3D four-ball carom prototype built with `pooltool` for physics and Panda3D for rendering, camera, and input.

## Summary

This repo is a playable four-ball training prototype, not a commercial release.

- Pocketless carom table
- White and yellow cue balls plus two red object balls
- Local one-PC, two-player turn flow
- Simplified score and foul handling
- Aim camera and orbit camera modes

## What It Shows

- Cue aiming and power control
- Ball motion, collision, and shot resolution
- A compact rule engine that can be extended later
- A clean launcher flow for Windows

## Project Layout

- `main.py`: entry point and workspace setup
- `game/`: game loop, table setup, physics adapter, camera, and shot logic
- `run.bat`: Windows launcher
- `requirements.txt`: Python dependencies

## Install

```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

The runtime uses the packaged `pooltool-billiards` dependency plus Panda3D.

## Run

```bash
python main.py
```

On Windows, double-click `run.bat` from the project root.

## Controls

- `A` / `D`: aim left and right
- `W` / `S`: power up and down
- Mouse wheel: power adjustment
- `Space` or `Enter`: shoot
- `Tab`: switch between aim and orbit cameras
- `R`: reset the table
- `Esc`: quit

## Rules

- Player 1 uses the white cue ball.
- Player 2 uses the yellow cue ball.
- A shot scores if the active cue ball legally contacts both red balls.
- Hitting the opponent cue ball first ends the turn.
- Failed shots pass the turn.
- Successful shots keep the same player at the table.

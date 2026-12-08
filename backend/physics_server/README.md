# Physics service

Install from `requirements.txt`, then run the repository-root `launch_game.py`.
The service exposes `GET /health` and `POST /simulate-shot` and serves only the web assets.

`/health` includes `physicsReady` and `profileId`; a responsive web server alone does not imply a working physics engine.
Shot requests use Y-up coordinates centered on the table. Positions, directions, linear velocity and angular velocity all use the same proper axis permutation on conversion to pooltool.
Cue offsets are already in pooltool's convention: a positive to the left, b positive up. Frontend conversion belongs in `shotRequestBuilder.js` only.

All ball trajectories, including final positions, are converted back exactly once. Frames include height and angular velocity, with exact event samples inserted between uniform samples.
The last frame is authoritative. `finalBalls` is provided for compatibility and matches that frame.

Physical dimensions and model parameters are in the root `physics-profile.json`.
The adapter chooses an explicit resolver; it does not inherit a per-user resolver.yaml.
Only stopped, nonoverlapping balls and low-elevation shots inside the safe tip circle are accepted.
The 60-second safety horizon must reach a stationary state. A truncated simulation fails instead of being displayed as a stopped shot.

Run `python -m unittest discover -s tests -v` for adapter contracts and `python backend/physics_server/validate_representative_shots.py --pretty` for the real engine.

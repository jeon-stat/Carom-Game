from __future__ import annotations

import importlib.metadata
import json
import math
import os
import sys
from functools import lru_cache
from pathlib import Path
from typing import Any

import numpy as np


POOLTOOL_DISTRIBUTION_NAME = "pooltool-billiards"
STATE_NAMES = {
    0: "stationary",
    1: "spinning",
    2: "sliding",
    3: "rolling",
    4: "pocketed",
    5: "airborne",
}


def _find_local_pooltool_root() -> Path | None:
    env_root = os.environ.get("POOLTOOL_SOURCE_ROOT")
    if env_root:
        root = Path(env_root).expanduser().resolve()
        if root.exists():
            return root

    repo_root = Path(__file__).resolve().parents[2]
    local_root = repo_root / "_pooltool"
    if local_root.exists():
        return local_root

    return None


def _patch_missing_distribution_version() -> None:
    try:
        importlib.metadata.version(POOLTOOL_DISTRIBUTION_NAME)
    except importlib.metadata.PackageNotFoundError:
        original_version = importlib.metadata.version

        def version(name: str) -> str:
            if name == POOLTOOL_DISTRIBUTION_NAME:
                return "0.0.0-local"
            return original_version(name)

        importlib.metadata.version = version  # type: ignore[assignment]


@lru_cache(maxsize=1)
def load_pooltool():
    local_root = _find_local_pooltool_root()
    if local_root is not None:
        sys.path.insert(0, str(local_root))

    _patch_missing_distribution_version()

    import pooltool as pt  # noqa: WPS433 - imported after path setup on purpose

    return pt


def _vec3_from_unity(data: dict[str, Any] | None, default_z: float = 0.0) -> np.ndarray:
    data = data or {}
    return np.array(
        [
            float(data.get("z", 0.0)),
            float(data.get("x", 0.0)),
            float(data.get("y", default_z)),
        ],
        dtype=np.float64,
    )


def _vec3_to_unity(vector: np.ndarray) -> dict[str, float]:
    return {
        "x": float(vector[1]),
        "y": float(vector[2]),
        "z": float(vector[0]),
    }


def _position_from_unity(data: dict[str, Any] | None, request: dict[str, Any], default_y: float = 0.0) -> np.ndarray:
    table_data = request.get("table", {}) or {}
    half_width = float(table_data.get("width", 1.12)) * 0.5
    half_length = float(table_data.get("length", 2.36)) * 0.5
    # Unity uses X for the long axis and Z for the short axis; pooltool uses X for
    # width and Y for length, so the planar axes are swapped here.
    position = _vec3_from_unity(data, default_z=default_y)
    return np.array(
        [
            position[0] + half_width,
            position[1] + half_length,
            position[2],
        ],
        dtype=np.float64,
    )


def _position_to_unity(position: np.ndarray, request: dict[str, Any]) -> dict[str, float]:
    table_data = request.get("table", {}) or {}
    half_width = float(table_data.get("width", 1.12)) * 0.5
    half_length = float(table_data.get("length", 2.36)) * 0.5
    return {
        "x": float(position[1] - half_length),
        "y": float(position[2]),
        "z": float(position[0] - half_width),
    }


def _ball_state_label(state_index: int) -> str:
    return STATE_NAMES.get(int(state_index), "stationary")


def _build_table(pt, request: dict[str, Any]):
    from pooltool.objects.table.specs import BilliardTableSpecs, PocketTableSpecs, SnookerTableSpecs

    table_data = request.get("table", {}) or {}
    table_type = str(table_data.get("tableType", "billiard")).lower()
    length = float(table_data.get("length", 2.36))
    width = float(table_data.get("width", 1.12))
    height = float(table_data.get("height", 0.708))
    pocket_radius = float(table_data.get("pocketRadius", 0.0))

    if table_type == "pocket":
        specs = PocketTableSpecs(
            l=length,
            w=width,
            height=height,
            corner_pocket_radius=pocket_radius,
            side_pocket_radius=pocket_radius,
        )
    elif table_type == "snooker":
        specs = SnookerTableSpecs(l=length, w=width, height=height)
    else:
        specs = BilliardTableSpecs(l=length, w=width, height=height)

    return pt.Table.from_table_specs(specs)


def _build_balls(pt, request: dict[str, Any]) -> dict[str, Any]:
    ball_requests = request.get("balls", []) or []
    if not ball_requests:
        raise ValueError("The shot request must contain at least one ball.")

    first_ball = ball_requests[0]
    radius = float(first_ball.get("radius", 0.03275))
    mass = float(first_ball.get("mass", 0.17))

    balls: dict[str, Any] = {}
    for ball_data in ball_requests:
        ball_id = str(ball_data.get("ballId", ball_data.get("id", "ball")))
        position = _position_from_unity(ball_data.get("position"), request, default_y=radius)
        velocity = _vec3_from_unity(ball_data.get("velocity"))
        angular_velocity = _vec3_from_unity(ball_data.get("angularVelocity"))
        ball_radius = float(ball_data.get("radius", radius))
        ball_mass = float(ball_data.get("mass", mass))

        ball = pt.Ball.create(ball_id, xy=(float(position[0]), float(position[1])), m=ball_mass, R=ball_radius)
        ball.state.rvw[0] = np.array(
            [float(position[0]), float(position[1]), max(ball_radius, float(position[2]))],
            dtype=np.float64,
        )
        ball.state.rvw[1] = velocity
        ball.state.rvw[2] = angular_velocity

        planar_speed = float(np.linalg.norm(velocity[:2]))
        spin_speed = float(np.linalg.norm(angular_velocity))
        if planar_speed > 1e-8:
            ball.state.s = pt.constants.sliding
        elif spin_speed > 1e-8:
            ball.state.s = pt.constants.spinning
        else:
            ball.state.s = pt.constants.stationary

        balls[ball.id] = ball

    return balls


def _compute_phi(direction: dict[str, Any]) -> float:
    vector = _vec3_from_unity(direction)
    x = float(vector[0])
    y = float(vector[1])
    if abs(x) < 1e-12 and abs(y) < 1e-12:
        x = 1.0
    return float(math.degrees(math.atan2(y, x)) % 360.0)


def build_system_from_request(pt, request: dict[str, Any]):
    table = _build_table(pt, request)
    balls = _build_balls(pt, request)

    cue_data = request.get("cue", {}) or {}
    cue_ball_id = str(request.get("cueBallId", "white"))
    if cue_ball_id not in balls:
        raise ValueError(f"Cue ball '{cue_ball_id}' was not present in the request.")

    cue = pt.Cue.default()
    cue.cue_ball_id = cue_ball_id
    cue.V0 = max(0.0, float(cue_data.get("speed", 2.0)))
    cue.phi = _compute_phi(cue_data.get("direction", {}) or {})
    cue.theta = float(cue_data.get("elevation", 0.0))
    cue.a = float(np.clip(float(cue_data.get("tipOffset", {}).get("x", 0.0)), -1.0, 1.0))
    cue.b = float(np.clip(float(cue_data.get("tipOffset", {}).get("y", 0.0)), -1.0, 1.0))

    system = pt.System(cue=cue, table=table, balls=balls)
    return system


def _trajectory_from_ball(ball) -> dict[str, Any]:
    if ball.history_cts.empty:
        history = ball.history
    else:
        history = ball.history_cts

    rvws, states, timestamps = history.vectorize()
    positions = rvws[:, 0, :]
    velocities = rvws[:, 1, :]
    angular_velocities = rvws[:, 2, :]

    samples = []
    for index in range(len(timestamps)):
        samples.append(
            {
                "t": float(timestamps[index]),
                "position": _position_to_unity(positions[index], request),
                "velocity": _vec3_to_unity(velocities[index]),
                "angularVelocity": _vec3_to_unity(angular_velocities[index]),
                "motionState": _ball_state_label(states[index]),
                "pocketed": int(states[index]) == 4,
            }
        )

    return {
        "ballId": ball.id,
        "radius": float(ball.params.R),
        "mass": float(ball.params.m),
        "samples": samples,
    }


def _sample_ball(samples: list[dict[str, Any]], time: float) -> dict[str, Any]:
    if not samples:
        return {
            "t": time,
            "position": {"x": 0.0, "y": 0.0, "z": 0.0},
            "velocity": {"x": 0.0, "y": 0.0, "z": 0.0},
            "angularVelocity": {"x": 0.0, "y": 0.0, "z": 0.0},
            "motionState": "stationary",
            "pocketed": True,
        }

    if time <= float(samples[0]["t"]):
        return samples[0]
    if time >= float(samples[-1]["t"]):
        return samples[-1]

    left = 0
    right = len(samples) - 1
    while left + 1 < right:
        middle = (left + right) // 2
        if float(samples[middle]["t"]) <= time:
            left = middle
        else:
            right = middle

    a = samples[left]
    b = samples[right]
    start = float(a["t"])
    end = float(b["t"])
    if abs(end - start) < 1e-9:
        return a

    alpha = max(0.0, min(1.0, (time - start) / (end - start)))

    def lerp_vec(lhs: dict[str, float], rhs: dict[str, float]) -> dict[str, float]:
        return {
            "x": float(lhs["x"] + (rhs["x"] - lhs["x"]) * alpha),
            "y": float(lhs["y"] + (rhs["y"] - lhs["y"]) * alpha),
            "z": float(lhs["z"] + (rhs["z"] - lhs["z"]) * alpha),
        }

    return {
        "t": float(time),
        "position": lerp_vec(a["position"], b["position"]),
        "velocity": lerp_vec(a["velocity"], b["velocity"]),
        "angularVelocity": lerp_vec(a["angularVelocity"], b["angularVelocity"]),
        "motionState": a.get("motionState", "stationary") if alpha < 0.5 else b.get("motionState", "stationary"),
        "pocketed": bool(a.get("pocketed")) or bool(b.get("pocketed")),
    }


def simulate_request(request: dict[str, Any]) -> dict[str, Any]:
    pt = load_pooltool()
    system = build_system_from_request(pt, request)

    sample_dt = max(0.001, float(request.get("sampleDeltaTime", 0.01)))
    max_time = max(0.0, float(request.get("maxSimulationTime", 12.0)))
    t_final = max_time if max_time > 0.0 else None

    simulated = pt.simulate(
        system,
        continuous=True,
        dt=sample_dt,
        inplace=False,
        t_final=t_final,
    )

    ball_trajectories = [_trajectory_from_ball(ball) for ball in simulated.balls.values()]
    ball_trajectories.sort(key=lambda item: item["ballId"])

    frame_times: list[float] = [0.0]
    if simulated.t > 0.0:
        count = int(math.floor(simulated.t / sample_dt))
        frame_times = [round(index * sample_dt, 10) for index in range(count + 1)]
        if frame_times[-1] < simulated.t - 1e-9:
            frame_times.append(float(simulated.t))

    frames = []
    for time in frame_times:
        frame_balls = []
        for trajectory in ball_trajectories:
            sample = _sample_ball(trajectory["samples"], time)
            position = sample["position"]
            velocity = sample["velocity"]
            angular_velocity = sample["angularVelocity"]
            frame_balls.append(
                {
                    "id": trajectory["ballId"],
                    "x": float(position["x"]),
                    "z": float(position["z"]),
                    "vx": float(velocity["x"]),
                    "vz": float(velocity["z"]),
                    "wx": float(angular_velocity["x"]),
                    "wy": float(angular_velocity["y"]),
                    "wz": float(angular_velocity["z"]),
                }
            )

        frames.append({"t": float(time), "balls": frame_balls})

    final_balls = []
    for trajectory in ball_trajectories:
        sample = trajectory["samples"][-1] if trajectory["samples"] else None
        if sample is None:
            continue
        position = sample["position"]
        unity_position = _position_to_unity(
            np.array([position["x"], position["y"], position["z"]], dtype=np.float64),
            request,
        )
        final_balls.append(
            {
                "id": trajectory["ballId"],
                "x": float(unity_position["x"]),
                "z": float(unity_position["z"]),
            }
        )

    return {
        "shotId": str(request.get("shotId", "")),
        "sampleDeltaTime": sample_dt,
        "duration": float(simulated.t),
        "backend": "pooltool",
        "frames": frames,
        "finalBalls": final_balls,
    }


def main(argv: list[str] | None = None) -> int:
    _ = argv
    raw = sys.stdin.read()
    if not raw.strip():
        raise SystemExit("No JSON request was provided on stdin.")

    request = json.loads(raw)
    response = simulate_request(request)
    json.dump(response, sys.stdout, separators=(",", ":"))
    sys.stdout.write("\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

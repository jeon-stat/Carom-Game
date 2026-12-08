from __future__ import annotations

import argparse
import json
import math
import sys
import urllib.error
import urllib.request
import copy
from dataclasses import dataclass
from pathlib import Path
from typing import Any


if __package__ in {None, ""}:
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from backend.physics_server.pooltool_adapter import simulate_request  # noqa: E402


BALL_RADIUS = 0.03075
BALL_MASS = 0.210


@dataclass(frozen=True)
class Scenario:
    name: str
    description: str
    request: dict[str, Any]


def _ball(ball_id: str, x: float, z: float) -> dict[str, Any]:
    return {
        "ballId": ball_id,
        "position": {"x": x, "y": 0.0, "z": z},
        "velocity": {"x": 0.0, "y": 0.0, "z": 0.0},
        "angularVelocity": {"x": 0.0, "y": 0.0, "z": 0.0},
        "radius": BALL_RADIUS,
        "mass": BALL_MASS,
        "isCueBall": ball_id in {"white", "cue"},
    }


def _base_request() -> dict[str, Any]:
    return {
        "sampleDeltaTime": 0.02,
        "maxSimulationTime": 60.0,
        "table": {
            "tableType": "billiard",
            "length": 2.84,
            "width": 1.42,
            "height": 0.75,
            "pocketRadius": 0.0,
        },
        "rules": {
            "gameType": "four-ball",
            "pocketless": True,
        },
    }


def _prepare_backend_request(request: dict[str, Any]) -> dict[str, Any]:
    backend_request = copy.deepcopy(request)
    cue = backend_request.setdefault("cue", {})
    tip_offset = cue.setdefault("tipOffset", {})

    x = float(tip_offset.get("x", 0.0))
    y = float(tip_offset.get("y", 0.0))
    cue["tipOffset"] = {
        "x": -x,
        "y": y,
    }
    return backend_request


SCENARIOS: list[Scenario] = [
    Scenario(
        name="one-ball-straight",
        description="Single cue ball traveling straight up-table with no object-ball contact.",
        request={
            **_base_request(),
            "cueBallId": "white",
            "cue": {
                "direction": {"x": 0.0, "y": 0.0, "z": 1.0},
                "speed": 2.0,
                "tipOffset": {"x": 0.0, "y": 0.0},
                "elevation": 0.0,
            },
            "balls": [_ball("white", 0.0, -0.35)],
        },
    ),
    Scenario(
        name="two-ball-headon",
        description="Cue ball hits a red ball on the same line to verify momentum transfer.",
        request={
            **_base_request(),
            "cueBallId": "white",
            "cue": {
                "direction": {"x": 0.0, "y": 0.0, "z": 1.0},
                "speed": 2.2,
                "tipOffset": {"x": 0.0, "y": 0.0},
                "elevation": 0.0,
            },
            "balls": [
                _ball("white", 0.0, -0.35),
                _ball("red", 0.0, 0.08),
            ],
        },
    ),
    Scenario(
        name="cushion-rebound",
        description="Cue ball should strike the top cushion and come back with reversed z velocity.",
        request={
            **_base_request(),
            "cueBallId": "white",
            "cue": {
                "direction": {"x": 0.0, "y": 0.0, "z": 1.0},
                "speed": 2.0,
                "tipOffset": {"x": 0.0, "y": 0.0},
                "elevation": 0.0,
            },
            "balls": [_ball("white", 0.0, 0.38)],
        },
    ),
    Scenario(
        name="draw-shot",
        description="Backspin should slow the cue ball and encourage a reverse response after contact.",
        request={
            **_base_request(),
            "cueBallId": "white",
            "cue": {
                "direction": {"x": 0.0, "y": 0.0, "z": 1.0},
                "speed": 2.1,
                "tipOffset": {"x": 0.0, "y": -0.55},
                "elevation": 0.0,
            },
            "balls": [
                _ball("white", 0.0, -0.10),
                _ball("red", 0.0, 0.14),
            ],
        },
    ),
    Scenario(
        name="follow-shot",
        description="Topspin should keep the cue ball traveling forward longer after contact.",
        request={
            **_base_request(),
            "cueBallId": "white",
            "cue": {
                "direction": {"x": 0.0, "y": 0.0, "z": 1.0},
                "speed": 2.1,
                "tipOffset": {"x": 0.0, "y": 0.55},
                "elevation": 0.0,
            },
            "balls": [
                _ball("white", 0.0, -0.10),
                _ball("red", 0.0, 0.14),
            ],
        },
    ),
]

for side in (-1, 1):
    SCENARIOS.append(Scenario(
        name=f"sidespin-{'left' if side < 0 else 'right'}",
        description="Opposite sidespin shots must produce mirrored cushion responses.",
        request={**_base_request(), "cueBallId": "white",
                 "cue": {"direction": {"x": 0, "y": 0, "z": 1}, "speed": 2,
                         "tipOffset": {"x": side * 0.45, "y": 0}, "elevation": 0},
                 "balls": [_ball("white", 0, 0.25)]},
    ))


def _ball_frames(response: dict[str, Any], ball_id: str) -> list[dict[str, Any]]:
    frames: list[dict[str, Any]] = response.get("frames", []) or []
    samples: list[dict[str, Any]] = []
    for frame in frames:
        frame_time = float(frame.get("t", 0.0))
        for ball in frame.get("balls", []) or []:
            if str(ball.get("id")) != ball_id:
                continue
            samples.append(
                {
                    "t": frame_time,
                    "x": float(ball.get("x", 0.0)),
                    "z": float(ball.get("z", 0.0)),
                    "vx": float(ball.get("vx", 0.0)),
                    "vz": float(ball.get("vz", 0.0)),
                    "wy": float(ball.get("wy", 0.0)),
                }
            )
            break
    return samples


def _speed(sample: dict[str, Any]) -> float:
    return math.hypot(float(sample.get("vx", 0.0)), float(sample.get("vz", 0.0)))


def _axis_projection(sample: dict[str, Any]) -> float:
    return float(sample.get("vz", 0.0))


def _summarize_response(response: dict[str, Any], scenario: Scenario) -> dict[str, Any]:
    cue_id = str(scenario.request.get("cueBallId", "white"))
    cue_samples = _ball_frames(response, cue_id)
    red_samples = _ball_frames(response, "red")

    cue_start = cue_samples[0] if cue_samples else {}
    cue_final = cue_samples[-1] if cue_samples else {}
    cue_peak = max(cue_samples, key=_speed) if cue_samples else {}
    cue_min_vz = min((float(sample.get("vz", 0.0)) for sample in cue_samples), default=0.0)
    cue_max_vz = max((float(sample.get("vz", 0.0)) for sample in cue_samples), default=0.0)

    red_peak = max((_speed(sample) for sample in red_samples), default=0.0)
    red_final = red_samples[-1] if red_samples else {}
    contact_time = next((sample["t"] for sample in red_samples if _speed(sample) > 0.02), None)
    after_contact = [sample for sample in cue_samples if contact_time is not None and contact_time + 0.04 <= sample["t"] <= contact_time + 0.10]
    after_contact_vz = sum(sample["vz"] for sample in after_contact) / len(after_contact) if after_contact else None

    return {
        "name": scenario.name,
        "description": scenario.description,
        "duration": float(response.get("duration", 0.0)),
        "cue": {
            "startSpeed": _speed(cue_start) if cue_start else 0.0,
            "peakSpeed": _speed(cue_peak) if cue_peak else 0.0,
            "finalSpeed": _speed(cue_final) if cue_final else 0.0,
            "finalVz": _axis_projection(cue_final) if cue_final else 0.0,
            "minVz": cue_min_vz,
            "maxVz": cue_max_vz,
            "afterContactVz": after_contact_vz,
            "peakSideSpin": max((abs(sample["wy"]) for sample in cue_samples), default=0),
            "finalX": float(cue_final.get("x", 0)),
            "finalZ": float(cue_final.get("z", 0)),
        },
        "red": {
            "peakSpeed": red_peak,
            "finalSpeed": _speed(red_final) if red_final else 0.0,
        },
    }


def _assert_expectations(summary: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    name = summary["name"]
    cue = summary["cue"]
    red = summary["red"]

    if name == "one-ball-straight":
        if cue["peakSpeed"] <= 0.25:
            errors.append("cue ball should move forward in the straight single-ball shot")
        if abs(cue["finalVz"]) > 0.12:
            errors.append("single-ball shot should not drift heavily off the aim axis")

    elif name == "two-ball-headon":
        if red["peakSpeed"] <= 0.1:
            errors.append("object ball should receive visible momentum in the head-on collision")
        if cue["finalSpeed"] > cue["peakSpeed"] + 1e-6:
            errors.append("cue ball speed should not increase after the collision")

    elif name == "cushion-rebound":
        if cue["minVz"] >= -0.03:
            errors.append("cue ball should reverse its z velocity after the cushion hit")

    elif name == "draw-shot":
        if cue["afterContactVz"] is None or cue["afterContactVz"] >= -0.02:
            errors.append("draw must move backward immediately after object-ball contact")

    elif name == "follow-shot":
        if cue["afterContactVz"] is None or cue["afterContactVz"] <= 0.02:
            errors.append("follow must move forward immediately after object-ball contact")

    elif name.startswith("sidespin-"):
        if cue["peakSideSpin"] < 1 or cue["minVz"] >= -0.03:
            errors.append("sidespin shot must have measurable spin and rebound from the cushion")

    return errors


def run_validation() -> dict[str, Any]:
    report = []
    failures: list[dict[str, Any]] = []

    for scenario in SCENARIOS:
        response = simulate_request(_prepare_backend_request(scenario.request))
        summary = _summarize_response(response, scenario)
        report.append(summary)
        errors = _assert_expectations(summary)
        if errors:
            failures.append({"name": scenario.name, "errors": errors})

    _check_mirror(report, failures)
    return {"scenarios": report, "failures": failures}


def _check_mirror(report: list[dict[str, Any]], failures: list[dict[str, Any]]) -> None:
    sides = [item["cue"] for item in report if item["name"].startswith("sidespin-") and "cue" in item]
    if len(sides) == 2:
        left, right = sides
        if abs(left["finalX"] + right["finalX"]) > 0.002 or abs(left["finalZ"] - right["finalZ"]) > 0.002:
            failures.append({"name": "sidespin-mirror", "errors": ["Mirrored sidespin endpoints must agree within 2 mm"]})


def run_validation_via_http(api_base: str) -> dict[str, Any]:
    base = api_base.rstrip("/")
    report = []
    failures: list[dict[str, Any]] = []

    for scenario in SCENARIOS:
        request_body = json.dumps(_prepare_backend_request(scenario.request)).encode("utf-8")
        request = urllib.request.Request(
            f"{base}/simulate-shot",
            data=request_body,
            headers={"Content-Type": "application/json"},
            method="POST",
        )

        try:
            with urllib.request.urlopen(request, timeout=120) as response:
                payload = json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            payload = {"error": exc.read().decode("utf-8", errors="replace"), "status": exc.code}

        if "frames" not in payload:
            report.append(
                {
                    "name": scenario.name,
                    "description": scenario.description,
                    "error": payload.get("error", "backend request failed"),
                }
            )
            failures.append(
                {
                    "name": scenario.name,
                    "errors": [payload.get("error", "backend request failed")],
                }
            )
            continue

        summary = _summarize_response(payload, scenario)
        report.append(summary)
        errors = _assert_expectations(summary)
        if errors:
            failures.append({"name": scenario.name, "errors": errors})

    _check_mirror(report, failures)
    return {"scenarios": report, "failures": failures}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Run representative pooltool shot validations.")
    parser.add_argument("--output", type=Path, help="Optional path to write the JSON report.")
    parser.add_argument("--pretty", action="store_true", help="Pretty-print the output JSON.")
    parser.add_argument("--api-base", help="Optional running backend URL to query instead of simulating locally.")
    args = parser.parse_args(argv)

    report = run_validation_via_http(args.api_base) if args.api_base else run_validation()
    serialized = json.dumps(report, indent=2 if args.pretty else None, separators=None if args.pretty else (",", ":"))

    if args.output is None:
        sys.stdout.write(serialized)
        sys.stdout.write("\n")
    else:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(serialized + "\n", encoding="utf-8")

    return 1 if report["failures"] else 0


if __name__ == "__main__":
    raise SystemExit(main())

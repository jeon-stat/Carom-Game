import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  solvePosture,
  perimeterPoint,
  moveAlongPerimeter,
  onTable,
  handPose,
  ellipsoidDistance,
} from "../src/posture.js";
const load = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const profile = load("../assets/physics-profile.json"),
  human = load("../assets/player-profile.json");
const ball = (x, z, id = "white") => ({
  id,
  radius: profile.ball.radius,
  position: { x, y: profile.ball.radius, z },
});
const solve = (b, e = 5, handedness = 1) =>
  solvePosture({
    ball: b,
    balls: [b],
    direction: { x: 0, z: 1 },
    tip: { x: 0, y: 0 },
    elevation: e,
    profile,
    human,
    handedness,
  });
test("all virtual feet remain outside table and frame, including corners", () => {
  for (let t = 0; t < 12; t += 0.025)
    assert.equal(
      onTable(
        perimeterPoint(t, profile.table, human.footClearance),
        profile.table,
        profile.table.railWidth + human.bodyRadius,
      ),
      false,
    );
});
test("a normal reachable shot has supported bridge and bounded arms", () => {
  const low = solve(ball(0, -0.35), 4);
  if (!low.blocked)
    assert.ok(
      low.bridge.body.forearmClearance >= -0.0005,
      "accepted low closed bridge must clear the rail",
    );
  const result = solve(ball(0, -0.35));
  assert.ok(result.bridge);
  assert.ok(result.bridge.body.reach <= human.armReach);
  assert.ok(result.bridge.body.gripReach <= human.armReach);
  assert.ok(
    result.bridge.body.eye.y < human.standingEyeHeight - profile.table.height,
  );
});
test("handedness changes body while both eyes remain in the cue sagittal plane", () => {
  const b = ball(0, -0.35),
    one = solve(b, 5, 1).bridge,
    two = solve(b, 5, -1).bridge;
  assert.ok(one && two);
  assert.ok(Math.abs(one.body.feet.x - two.body.feet.x) > 0.1);
  assert.equal(one.body.eye.x, two.body.eye.x);
  assert.equal(
    handPose("open", 0.04, 1).palm.x,
    -handPose("open", 0.04, -1).palm.x,
  );
});
test("walking follows perimeter rather than a line through the table", () => {
  let t = 0;
  for (let i = 0; i < 50; i++) {
    t = moveAlongPerimeter(t, 5, 0.06, profile.table, human.footClearance);
    assert.equal(
      onTable(
        perimeterPoint(t, profile.table, human.footClearance),
        profile.table,
        profile.table.railWidth,
      ),
      false,
    );
  }
});
test("overhead support beyond human reach is rejected", () => {
  assert.equal(solve(ball(0, 0), 80).blocked, true);
});

test("ellipsoid distance detects a ball near a flattened palm without treating it as a sphere", () => {
  assert.ok(
    Math.abs(ellipsoidDistance([0, 0.05, 0], [0.036, 0.014, 0.044]) - 0.036) <
      1e-8,
  );
  assert.equal(ellipsoidDistance([0.01, 0.005, 0], [0.036, 0.014, 0.044]), 0);
});

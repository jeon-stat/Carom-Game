// These historical metre-valued layouts use the explicit 61.5mm/dadae fixture profile.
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
const profile = load("./fixtures/carom-615-profile.json"),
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
test("a normal reachable shot has supported bridge and bounded virtual reach", () => {
  const result = solve(ball(0, -0.35));
  assert.ok(result.bridge);
  assert.ok(result.bridge.body.reach <= human.armReach);
  assert.ok(result.bridge.body.gripReach <= human.armReach);
  assert.ok(
    result.bridge.body.eye.y < human.standingEyeHeight - profile.table.height,
  );
});
test("handedness mirrors the virtual body and both eyes follow the neck envelope", () => {
  const b = ball(0, -0.35),
    one = solve(b, 5, 1).bridge,
    two = solve(b, 5, -1).bridge;
  assert.ok(one && two);
  assert.ok(Math.abs(one.body.feet.x - two.body.feet.x) > 0.1);
  assert.ok(Math.abs(one.body.eye.x + two.body.eye.x) < 1e-9);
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
test("elevated reach distinguishes a supported body from a grip behind the chest", () => {
  const supported = solve(ball(0, 0), 60);
  assert.equal(supported.blocked, false);
  assert.ok(supported.bridge.body.reach <= human.armReach);
  const behind = solve(ball(0, 0), 80);
  assert.equal(behind.blocked, true);
  assert.equal(behind.blockedConstraint, "arm");
});

test("ellipsoid distance detects a ball near a flattened palm without treating it as a sphere", () => {
  assert.ok(
    Math.abs(ellipsoidDistance([0, 0.05, 0], [0.036, 0.014, 0.044]) - 0.036) <
      1e-8,
  );
  assert.equal(ellipsoidDistance([0.01, 0.005, 0], [0.036, 0.014, 0.044]), 0);
});

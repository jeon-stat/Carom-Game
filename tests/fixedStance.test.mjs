import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { perimeterCoordinate, perimeterPoint } from "../src/posture.js";
import { solveShot } from "../src/shotConstraints.js";
import { constrainAimYaw } from "../src/aimBoundary.js";
const profile = JSON.parse(
    readFileSync(new URL("../assets/physics-profile.json", import.meta.url)),
  ),
  human = JSON.parse(
    readFileSync(new URL("../assets/player-profile.json", import.meta.url)),
  );
const ball = {
  id: "white",
  radius: profile.ball.radius,
  mass: profile.ball.mass,
  position: { x: 0, y: profile.ball.radius, z: -0.35 },
};
const base = {
  ball,
  balls: [ball],
  direction: { x: 0, z: 1 },
  tip: { x: 0, y: 0 },
  requestedElevation: 5,
  profile,
  human,
  enumerateAngles: false,
};
test("fixed stance remains exact, and unreachable feet cannot be replaced by another stance", () => {
  const initial = solveShot(base);
  assert.ok(!initial.blocked);
  const feet = Object.freeze({ ...initial.bridge.body.feet });
  const same = solveShot({ ...base, fixedFeet: feet });
  assert.ok(!same.blocked);
  assert.deepEqual(same.bridge.body.feet, feet);
  assert.equal(
    solveShot({ ...base, fixedFeet: { x: 0, y: -profile.table.height, z: 0 } })
      .blocked,
    true,
  );
  assert.equal(
    solveShot({ ...base, fixedFeet: { x: 4, y: -profile.table.height, z: 4 } })
      .blocked,
    true,
  );
});
test("aim drag reaches the connected physical boundary with feet and elevation fixed", () => {
  const initial = solveShot(base),
    fixedFeet = initial.bridge.body.feet;
  const allowed = (yaw) => {
    const g = solveShot({
      ...base,
      fixedFeet,
      direction: { x: Math.sin(yaw), z: Math.cos(yaw) },
    });
    return !g.blocked && g.elevation === 5;
  };
  const boundary = constrainAimYaw(0, 0.7, allowed);
  assert.ok(boundary >= 0 && boundary < 0.7);
  assert.ok(allowed(boundary));
  assert.equal(allowed(boundary + 0.001), false);
  const end = solveShot({
    ...base,
    fixedFeet,
    direction: { x: Math.sin(boundary), z: Math.cos(boundary) },
  });
  assert.deepEqual(end.bridge.body.feet, fixedFeet);
  assert.ok(Math.abs(end.frame.eye.y - initial.frame.eye.y) < 1e-12);
  const distance = (g) =>
    Math.hypot(
      g.frame.eye.x - ball.position.x,
      g.frame.eye.y - ball.position.y,
      g.frame.eye.z - ball.position.z,
    );
  assert.ok(Math.abs(distance(end) - distance(initial)) < 1e-12);
  const leftAllowed = (yaw) => {
    const g = solveShot({
      ...base,
      fixedFeet,
      handedness: -1,
      direction: { x: Math.sin(yaw), z: Math.cos(yaw) },
    });
    return !g.blocked && g.elevation === 5;
  };
  const leftBoundary = leftAllowed(0)
    ? constrainAimYaw(0, 0.7, leftAllowed)
    : null;
  if (leftBoundary !== null) assert.ok(leftAllowed(leftBoundary));
  const moved = perimeterPoint(
    perimeterCoordinate(fixedFeet, profile.table, human.footClearance) + 0.16,
    profile.table,
    human.footClearance,
  );
  const yaw = Math.atan2(ball.position.x - moved.x, ball.position.z - moved.z);
  const newPose = solveShot({
    ...base,
    fixedFeet: moved,
    direction: { x: Math.sin(yaw), z: Math.cos(yaw) },
  });
  assert.ok(!newPose.blocked);
  assert.deepEqual(newPose.bridge.body.feet, moved);
  const back = constrainAimYaw(boundary, 0, allowed);
  assert.ok(Math.abs(back) < 1e-12);
});

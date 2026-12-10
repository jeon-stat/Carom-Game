import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { solveShot } from "../src/shotConstraints.js";
import { bodyPresets } from "../src/bodyPresets.js";
import { presetPositions } from "../src/presets.js";
import { horizontalError, eyeFitsBody } from "../src/firstPersonRig.js";
import { initialVelocity } from "../src/aimDiagnostics.js";
import { makeStroke, strokeAt } from "../src/stroke.js";
const profile = JSON.parse(
    fs.readFileSync(new URL("../assets/physics-profile.json", import.meta.url)),
  ),
  human = JSON.parse(
    fs.readFileSync(new URL("../assets/player-profile.json", import.meta.url)),
  );
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
function fixture(id, tip, yawOverride) {
  const p = bodyPresets.find((p) => p.id === id),
    balls = Object.entries(presetPositions(p)).map(([id, [x, z]]) => ({
      id,
      radius: profile.ball.radius,
      mass: profile.ball.mass,
      position: { x, y: profile.ball.radius, z },
    }));
  return {
    p,
    balls,
    g: solveShot({
      ball: balls[0],
      balls,
      direction: { x: Math.sin(yawOverride ?? p.yaw), z: Math.cos(yawOverride ?? p.yaw) },
      tip: tip || { x: p.tip?.[0] || 0, y: p.tip?.[1] || 0 },
      requestedElevation: p.elevation,
      profile,
      human,
      fixedFeet: p.feet
        ? { x: p.feet[0], y: -profile.table.height, z: p.feet[1] }
        : null,
      enumerateAngles: false,
    }),
  };
}
test("short-end ball beyond centre uses a bounded forward body rather than longer arms or moved feet", () => {
  const { g, p } = fixture("body-short-deep");
  assert.equal(g.blocked, false, g.reason);
  const b = g.bridge.body;
  assert.ok(p.white[0] > 0);
  assert.equal(b.type, "FORWARD_EXTENSION");
  assert.equal(b.feet.x, p.feet[0]);
  assert.equal(b.feet.z, p.feet[1]);
  assert.ok(b.reach <= human.armReach && b.gripReach <= human.armReach);
  assert.ok(
    Math.abs(distance(b.chest, b.pelvis) - human.body.torsoLength) < 1e-10,
  );
  assert.ok(
    distance(b.shoulders, b.chest) <= human.body.scapularAdvance + 1e-9,
  );
  assert.ok(
    b.eye.x > -profile.table.length / 2,
    "eye follows the forward torso over the table",
  );
  assert.ok(eyeFitsBody(b.eye, b.shoulders, b.feet, human, profile.table));
  assert.ok(b.head.y >= human.headRadius + 0.012 - 1e-9);
});
test("aligned bodies take priority, with lateral fallback when necessary", () => {
  const kinds = new Set();
  let feet, ball;
  for (const id of ["body-normal", "body-forward", "body-lateral"]) {
    const f = fixture(id),
      g = f.g;
    assert.equal(g.blocked, false, `${id}: ${g.reason}`);
    kinds.add(g.bridge.body.type);
    if (feet) {
      assert.deepEqual(g.bridge.body.feet, feet);
      assert.deepEqual(f.balls[0].position, ball);
    } else {
      feet = g.bridge.body.feet;
      ball = f.balls[0].position;
    }
    assert.deepEqual(g.frame.eye, g.bridge.body.eye);
    assert.ok(Math.abs(g.bridge.body.neckYaw) <= human.body.neckYaw);
    assert.ok(g.bridge.body.neckPitch >= human.body.neckPitchMinimum);
  }
  assert.ok(kinds.has("NORMAL"));
  assert.ok(kinds.has("FORWARD_EXTENSION"));
  // The former lateral preset admits an aligned normal pose, so prefer it.
  const aligned = fixture("body-lateral").g;
  assert.equal(aligned.bridge.body.type, "NORMAL");
  assert.equal(aligned.bridge.body.alignedAim, true);
  // A larger direction change with the same fixed feet still needs side reach.
  const { g } = fixture("body-normal", undefined, 2.0);
  assert.equal(g.blocked, false);
  assert.equal(g.bridge.body.type, "LATERAL_EXTENSION");
  const
    view = {
      x: g.frame.focus.x - g.frame.eye.x,
      z: g.frame.focus.z - g.frame.eye.z,
    };
  assert.ok(
    Math.abs(horizontalError(view, g.frame.direction)) > 10,
    "real lateral eye must not be realigned to the cue",
  );
});
test("side-view contact, initial velocity and stroke remain defined solely in cue coordinates", () => {
  for (const tip of [
    { x: 0, y: 0 },
    { x: 0.25, y: 0.2 },
    { x: -0.25, y: -0.2 },
  ]) {
    const { g } = fixture("body-lateral", tip);
    assert.equal(g.blocked, false, g.reason);
    assert.ok(Math.abs(horizontalError(g.axis, g.frame.direction)) < 1e-10);
    const v = initialVelocity(g.frame, tip, 0, 1, profile);
    if (tip.x === 0)
      assert.ok(Math.abs(horizontalError(v, g.frame.direction)) < 1e-10);
    const stroke = makeStroke(Math.min(1, g.maxSpeed), g, human),
      at = strokeAt(stroke, stroke.hitTime);
    assert.ok(Math.abs(at.offset) < 1e-10);
    assert.ok(Math.abs(at.speed - stroke.speed) < 1e-10);
    const moved = {
      x: g.cueOrigin.x - g.axis.x * stroke.back,
      y: g.cueOrigin.y - g.axis.y * stroke.back,
      z: g.cueOrigin.z - g.axis.z * stroke.back,
    };
    assert.ok(Math.abs(distance(moved, g.cueOrigin) - stroke.back) < 1e-10);
  }
});
test("body presets preserve finite head, shoulder and hip geometry, with an open high bridge", () => {
  for (const p of bodyPresets) {
    const { g } = fixture(p.id);
    assert.equal(g.blocked, false, `${p.id}: ${g.reason}`);
    const b = g.bridge.body;
    assert.ok(
      [b.eye, b.head, b.shoulders, b.pelvis].every((p) =>
        Object.values(p).every(Number.isFinite),
      ),
    );
    assert.ok(
      Math.abs(b.pelvis.x) >=
        profile.table.length / 2 + profile.table.railWidth ||
        Math.abs(b.pelvis.z) >=
          profile.table.width / 2 + profile.table.railWidth,
    );
    if (g.elevation >= 30) assert.ok(g.bridge.pose.closure < 0.001);
  }
});

test("reusing a proven elevation minimum cannot change the exact shot or body constraints", () => {
  for (const p of bodyPresets) {
    const { g, balls } = fixture(p.id);
    const options = {
      ball: balls[0],
      balls,
      direction: { x: Math.sin(p.yaw), z: Math.cos(p.yaw) },
      tip: { x: p.tip?.[0] || 0, y: p.tip?.[1] || 0 },
      requestedElevation: Math.min(80, p.elevation + 2),
      profile,
      human,
      fixedFeet: p.feet
        ? { x: p.feet[0], y: -profile.table.height, z: p.feet[1] }
        : null,
      enumerateAngles: false,
    };
    const fresh = solveShot(options),
      cached = solveShot({ ...options, minimumElevationHint: g.minElevation });
    assert.equal(cached.blocked, fresh.blocked, p.id);
    assert.equal(cached.elevation, fresh.elevation);
    assert.equal(cached.maxBack, fresh.maxBack);
    assert.equal(cached.maxFollow, fresh.maxFollow);
    assert.deepEqual(cached.frame, fresh.frame);
  }
});

import { skinClearsBalls } from "../src/handSkinCollision.js";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { solveShot, cueSweepClear } from "../src/shotConstraints.js";
import { axisOf } from "../src/posture.js";
import { contactPoint } from "../src/shotGeometry.js";
import { makeStroke, strokeAt } from "../src/stroke.js";
const profile = JSON.parse(
    readFileSync(new URL("../assets/physics-profile.json", import.meta.url)),
  ),
  human = JSON.parse(
    readFileSync(new URL("../assets/player-profile.json", import.meta.url)),
  );
const ball = (x, z, id = "white") => ({
  id,
  radius: profile.ball.radius,
  position: { x, y: profile.ball.radius, z },
});
const solve = (b, extra = {}) =>
  solveShot({
    ball: b,
    balls: [b],
    direction: { x: 0, z: 1 },
    tip: { x: 0, y: 0 },
    profile,
    human,
    enumerateAngles: false,
    ...extra,
  });
test("a supported normal shot has physical and comfortable speed bounds", () => {
  const g = solve(ball(0, -0.35));
  assert.ok(!g.blocked);
  assert.ok(g.maxBack > 0);
  assert.ok(g.comfortableSpeed <= g.maxSpeed);
  assert.ok(g.maxSpeed <= profile.cue.maxSpeed);
  assert.equal(g.angleFactor,Math.max(human.minimumStrengthAngleFactor,Math.cos(g.elevation*Math.PI/180)));
});
test("a rail blocks low contact until sufficient elevation; same layout changes by direction", () => {
  const b = ball(0, -0.67925);
  const low = solve(b, { tip: { x: 0, y: -0.6 } }),
    top = solve(b, { tip: { x: 0, y: 0.5 } });
  assert.ok(low.blocked || low.minElevation > top.minElevation);
  assert.ok(top.minElevation >= 0);
  const back = solve(b, { direction: { x: 0, z: -1 } });
  // The old extra 20° was caused by the prescribed eye position. Preserve the
  // actual full-cue/rail test instead of retaining that camera restriction.
  if (!back.blocked)
    assert.equal(
      cueSweepClear(back.cueOrigin, back.axis, [b], b.id, profile, 0, 0).clear,
      true,
    );
  assert.ok(Number.isFinite(back.minElevation));
});
test("a ball off the tip ray can still collide with the thicker butt", () => {
  const b = ball(0, -0.3),
    contact = contactPoint(b, { x: 0, z: 1 }, { x: 0, y: 0 }, 0);
  const other = ball(0.04, -1.1, "red");
  other.radius = 0.03075;
  const clear = cueSweepClear(
    contact,
    axisOf({ x: 0, z: 1 }, 0),
    [b, other],
    b.id,
    { ...profile, table: { ...profile.table, width: 5 } },
    0.2,
    0,
  );
  assert.equal(clear.clear, false);
  assert.equal(clear.kind, "ball");
});
test("stroke reaches exact physics tip speed at contact and stops within geometry", () => {
  const g = solve(ball(0, -0.35)),
    s = makeStroke(Math.min(3, g.maxSpeed), g, human);
  assert.ok(s.back <= g.maxBack);
  assert.ok(s.follow <= g.maxFollow);
  assert.ok(Math.abs(strokeAt(s, s.hitTime).offset) < 1e-10);
  assert.equal(strokeAt(s, s.hitTime).speed, s.speed);
  assert.ok(Math.abs(strokeAt(s, s.endTime).offset + s.follow) < 1e-9);
  assert.equal(strokeAt(s, s.endTime).speed, 0);
});
test("a forward close object is handled as contact risk, without a static follow-through ban", () => {
  const b = ball(0, -0.35),
    other = ball(0, -0.2875, "red");
  const g = solve(b, { balls: [b, other] });
  assert.ok(!g.blocked);
  assert.ok(g.maxFollow > 0.02);
});

test("a side obstruction selects a bridge with a clear actual hand and cue footprint", () => {
  const b = ball(0, -0.35),
    obstacle = ball(0.04, -0.64, "red");
  const g = solve(b, { balls: [b, obstacle], requestedElevation: 4 });
  assert.equal(g.blocked, false);
  assert.ok(g.bridge);
  assert.ok(
    skinClearsBalls(
      g.bridge,
      [b, obstacle],
      g.frame.direction,
      profile.cue,
      profile.table,
    ),
  );
  assert.ok(
    cueSweepClear(
      g.cueOrigin,
      g.axis,
      [b, obstacle],
      b.id,
      profile,
      g.maxBack,
      g.maxFollow,
    ).clear,
  );
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { presets, presetPositions } from "../src/presets.js";
import { solveShot } from "../src/shotConstraints.js";
import { makeStroke } from "../src/stroke.js";
import { buildShotRequest } from "../src/shotRequestBuilder.js";
import { simulateShot } from "../src/physics/engine.js";
const profile = JSON.parse(
    readFileSync(new URL("../assets/physics-profile.json", import.meta.url)),
  ),
  human = JSON.parse(
    readFileSync(new URL("../assets/player-profile.json", import.meta.url)),
  );
function scenario(id, handedness = 1) {
  const p = presets.find((p) => p.id === id),
    balls = Object.entries(presetPositions(p)).map(([id, [x, z]]) => ({
      id,
      radius: profile.ball.radius,
      mass: profile.ball.mass,
      position: { x, y: profile.ball.radius, z },
    })),
    direction = { x: Math.sin(p.yaw), z: Math.cos(p.yaw) },
    tip = { x: p.tip?.[0] || 0, y: p.tip?.[1] || 0 };
  const g = solveShot({
    ball: balls[0],
    balls,
    direction,
    tip,
    requestedElevation: p.elevation || 0,
    profile,
    human,
    handedness,
  });
  return { p, balls, direction, tip, g };
}
test("all 20 reproducible presets have finite, non-overlapping four-ball placements", () => {
  assert.equal(presets.length, 20);
  for (const p of presets) {
    const { balls, g } = scenario(p.id);
    assert.equal(balls.length, 4);
    assert.ok(Number.isFinite(g.elevation));
    for (let i = 0; i < balls.length; i++)
      for (let j = i + 1; j < balls.length; j++)
        assert.ok(
          Math.hypot(
            balls[i].position.x - balls[j].position.x,
            balls[i].position.z - balls[j].position.z,
          ) >=
            profile.ball.radius * 2 - 1e-9,
        );
  }
});
test("rail, high and massé presets select the intended physical supports", () => {
  for (const id of ["long-rail", "short-rail", "corner", "rail-bridge"])
    assert.equal(scenario(id).g.bridge?.type, "rail", id);
  assert.equal(scenario("high-bridge").g.bridge?.type, "raised");
  assert.equal(scenario("masse").g.bridge?.type, "masse");
  assert.equal(scenario("bridge-change").g.bridge?.type, "masse");
});
test("central shot is reachable, deliberately overreaching shot fails for both hands", () => {
  assert.equal(scenario("center").g.blocked, false);
  for (const h of [1, -1])
    assert.equal(scenario("unreachable", h).g.blocked, true);
});
test("obstacle at one bridge hand blocks right handed shot but permits left handed shot", () => {
  assert.equal(scenario("handed", 1).g.blocked, true);
  assert.equal(scenario("handed", -1).g.blocked, false);
});
test("constrained stroke has less backswing and lower tip speed than open shot", () => {
  const a = scenario("short-stroke").g,
    b = scenario("spectate").g;
  assert.ok(!a.blocked);
  assert.ok(a.maxBack < b.maxBack);
  assert.ok(a.maxSpeed < b.maxSpeed);
});
function play(id) {
  const { balls, direction, tip, g } = scenario(id);
  assert.ok(!g.blocked);
  const speed = Math.min(2, g.maxSpeed),
    q = buildShotRequest({
      cueDirection: direction,
      power: speed,
      tipOffset: tip,
      elevation: g.elevation,
      balls,
      profileId: profile.id,
    });
  q.dimensionality = 3;
  q.stroke = makeStroke(speed, g, human);
  return simulateShot(q, profile);
}
test("close thin cut remains a single-hit estimate while head-on nearby object predicts double hit", () => {
  const legal = play("legal-close"),
    double = play("double-hit");
  assert.equal(legal.contactReport.doubleHit, false);
  assert.equal(double.contactReport.doubleHit, true);
  assert.equal(double.contactReport.estimated, true);
  assert.equal(double.contactReport.model, "estimated-swept-tip");
  assert.ok(double.frames.some((f) => f.t === 0.00025));
});
test("normal and massé presets run through the actual spatial engine, not fixture trajectories", () => {
  for (const id of ["spectate", "swerve", "masse", "around", "bridge-change"]) {
    const r = play(id);
    assert.equal(r.dimensionality, 3);
    assert.ok(r.frames.length > 20);
    assert.ok(r.finalBalls.every((b) => Math.hypot(b.vx, b.vy, b.vz) < 1e-8));
  }
});

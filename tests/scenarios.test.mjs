// These historical metre-valued layouts use the explicit 61.5mm/dadae fixture profile.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { presets, presetPositions } from "../src/presets.js";
import { solveShot } from "../src/shotConstraints.js";
import { makeStroke } from "../src/stroke.js";
import { buildShotRequest } from "../src/shotRequestBuilder.js";
import { simulateShot } from "../src/physics/engine.js";
const profile = JSON.parse(
    readFileSync(new URL("./fixtures/carom-615-profile.json", import.meta.url)),
  ),
  human = JSON.parse(
    readFileSync(new URL("../assets/player-profile.json", import.meta.url)),
  );
function scenario(id, handedness = 1, enumerateAngles = false) {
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
    enumerateAngles,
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
test("central and formerly rejected short-end reach are possible without extending the arms", () => {
  assert.equal(scenario("center").g.blocked, false);
  for (const h of [1, -1]) {
    const g = scenario("unreachable", h).g;
    assert.equal(g.blocked, false);
    assert.ok(g.bridge.body.reach <= human.armReach);
  }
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

test("every playable preset includes its selected angle in the displayed feasibility ranges", () => {
  for (const p of presets) {
    const { g } = scenario(p.id, 1, true);
    if (!g.blocked)
      assert.ok(
        g.angleRanges.some(
          ([lo, hi]) => g.elevation >= lo && g.elevation <= hi,
        ),
        p.id,
      );
  }
});

test("next-shot ranges include a feasible short stroke after an actual opening shot", () => {
  const balls = [
    ["white", -0.72, -0.18],
    ["yellow", 0.82, -0.28],
    ["red", 0.32, 0.12],
    ["red2", 0.65, 0.34],
  ].map(([id, x, z]) => ({
    id,
    radius: profile.ball.radius,
    mass: profile.ball.mass,
    position: { x, y: profile.ball.radius, z },
  }));
  const direction = {
      x: 1.04 / Math.hypot(1.04, 0.3),
      z: 0.3 / Math.hypot(1.04, 0.3),
    },
    tip = { x: 0, y: 0 };
  const options = { ball: balls[0], balls, direction, tip, profile, human };
  const g = solveShot({ ...options, enumerateAngles: false }),
    speed =
      profile.cue.minSpeed +
      (profile.cue.maxSpeed - profile.cue.minSpeed) * 0.42 ** 1.35;
  const q = buildShotRequest({
    cueDirection: direction,
    power: speed,
    tipOffset: tip,
    elevation: g.elevation,
    balls,
    profileId: profile.id,
  });
  q.dimensionality = 3;
  q.stroke = makeStroke(speed, g, human);
  const result = simulateShot(q, profile);
  const next = balls.map((b) => ({
    ...b,
    position: result.finalBalls.find((p) => p.id === b.id),
  }));
  const nextGeometry = solveShot({ ...options, ball: next[0], balls: next });
  assert.ok(!nextGeometry.blocked);
  assert.ok(
    nextGeometry.angleRanges.some(
      ([lo, hi]) =>
        nextGeometry.elevation >= lo && nextGeometry.elevation <= hi,
    ),
  );
});

test("massé bypass example clears a ball on the initial straight aiming line and travels beyond it", () => {
  const { balls, direction } = scenario("around"),
    obstacle = balls.find((b) => b.id === "red"),
    cue = balls[0];
  const dx = obstacle.position.x - cue.position.x,
    dz = obstacle.position.z - cue.position.z;
  assert.ok(
    Math.abs(dx * direction.z - dz * direction.x) <
      cue.radius + obstacle.radius,
  );
  const result = play("around"),
    path = result.frames.map((f) => f.balls.find((b) => b.id === "white"));
  assert.equal(result.miscue, false);
  assert.ok(
    Math.max(...path.map((p) => p.z)) > obstacle.position.z + 2 * cue.radius,
  );
  assert.ok(
    Math.min(
      ...path.map((p) =>
        Math.hypot(p.x - obstacle.position.x, p.z - obstacle.position.z),
      ),
    ) >
      2 * cue.radius,
  );
  assert.ok(
    !result.events.some(
      (e) =>
        e.kind === "ball" && e.ids.includes("white") && e.ids.includes("red"),
    ),
  );
});

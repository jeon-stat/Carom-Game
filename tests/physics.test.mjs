import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { simulateShot, rootsInInterval } from "../src/physics/engine.js";
import {
  evolve,
  energy,
  strikeCue,
  ballCollision,
  cushionCollision,
  classify,
} from "../src/physics/models.js";
import { buildShotRequest } from "../src/shotRequestBuilder.js";
const profile = JSON.parse(
  readFileSync(new URL("../assets/physics-profile.json", import.meta.url)),
);
const r = profile.ball.radius;
const ball = (id, x, z) => ({
  id,
  position: { x, z },
  radius: r,
  mass: profile.ball.mass,
});
const make = (
  tip = { x: 0, y: 0 },
  balls = [ball("white", 0, -0.1), ball("red", 0, 0.14)],
  direction = { x: 0, z: 1 },
  power = 2.1,
) =>
  buildShotRequest({
    shotId: "test",
    cueDirection: direction,
    power,
    tipOffset: tip,
    balls,
    table: profile.table,
    profileId: profile.id,
  });
const near = (a, b, e = 1e-8) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);
const body = () => ({
  id: "white",
  p: [0, 0, r],
  v: [0, 0, 0],
  w: [0, 0, 0],
  r,
  m: profile.ball.mass,
  state: 0,
});
test("quartic CCD finds two very close impact roots without tunnelling", () => {
  const roots = rootsInInterval(
    [0.00000903, -0.00601, 1.00000903, -0.00601, 1],
    0,
    0.01,
  );
  assert.equal(roots.length, 2);
  assert.ok(roots[0] < roots[1]);
});
test("sliding reaches the analytic rolling speed 5/7 of a center strike", () => {
  const b = body();
  b.v = [2, 0, 0];
  b.state = 2;
  const t = (2 * 2) / (7 * profile.ball.slidingFriction * 9.81);
  evolve(b, t, profile);
  near(b.v[0], 10 / 7);
  near(b.w[1], b.v[0] / r);
  assert.equal(b.state, 3);
});
test("rolling stops at v²/(2 μ g) without reversing", () => {
  const b = body();
  b.v = [1, 0, 0];
  b.w = [0, 1 / r, 0];
  b.state = 3;
  evolve(b, 30, profile);
  near(b.p[0], 1 / (2 * profile.ball.rollingFriction * 9.81));
  near(b.v[0], 0);
  assert.equal(b.state, 0);
});
test("spin friction approaches zero without changing sign", () => {
  const b = body();
  b.w = [0, 0, -5];
  b.state = 1;
  evolve(b, 30, profile);
  near(b.w[2], 0);
  assert.equal(b.state, 0);
});
test("draw and follow have opposite responses immediately after object contact", () => {
  for (const [tip, sign] of [
    [-0.55, -1],
    [0.55, 1],
  ]) {
    const result = simulateShot(make({ x: 0, y: tip }), profile);
    const event = result.events.find((e) => e.kind === "ball");
    assert.ok(event);
    const samples = result.frames.filter(
      (f) => f.t > event.t + 0.04 && f.t < event.t + 0.1,
    );
    const vz =
      samples.reduce((sum, f) => sum + f.balls[0].vz, 0) / samples.length;
    assert.ok(sign * vz > 0.02);
  }
});
test("sidespin shots mirror including all cushion responses", () => {
  const results = [-0.45, 0.45].map((x) =>
    simulateShot(
      make({ x, y: 0 }, [ball("white", 0, 0.25)], { x: 0, z: 1 }, 2),
      profile,
    ),
  );
  for (const a of results[0].finalBalls) {
    const b = results[1].finalBalls.find((v) => v.id === a.id);
    near(a.x, -b.x, 1e-7);
    near(a.z, b.z, 1e-7);
  }
  assert.ok(results.every((v) => v.events.some((e) => e.kind === "cushion")));
});
test("computed sphere contacts are at the sum of radii", () => {
  const result = simulateShot(make(), profile);
  for (const event of result.events.filter((e) => e.kind === "ball")) {
    const f = result.frames.find((f) => Math.abs(f.t - event.t) < 1e-10);
    const [a, b] = event.ids.map((id) => f.balls.find((b) => b.id === id));
    near(Math.hypot(a.x - b.x, a.z - b.z), 2 * r, 1e-9);
  }
});
test("final frame is stationary and identical to finalBalls", () => {
  const result = simulateShot(make(), profile);
  assert.deepEqual(result.frames.at(-1).balls, result.finalBalls);
  for (const b of result.finalBalls)
    for (const key of ["vx", "vz", "wx", "wy", "wz"]) near(b[key], 0);
});
test("zero-offset maximum-speed shot stays in bounds through many rebounds", () => {
  const result = simulateShot(
    make({ x: 0, y: 0 }, [ball("white", 0, 0)], { x: 0.37, z: 0.93 }, 5),
    profile,
  );
  for (const frame of result.frames)
    for (const b of frame.balls) {
      assert.ok(Math.abs(b.x) <= profile.table.length / 2 - r + 1e-8);
      assert.ok(Math.abs(b.z) <= profile.table.width / 2 - r + 1e-8);
    }
  assert.ok(result.events.length > 4);
});
test("cloth, ball impacts and cushions do not create total kinetic energy in representative shots", () => {
  const a = body(),
    b = { ...body(), id: "red", p: [2 * r, 0, r] };
  a.v = [2, 0.2, 0];
  a.w = [5, 12, 25];
  classify(a);
  let before = energy(a) + energy(b);
  ballCollision(a, b, profile);
  assert.ok(energy(a) + energy(b) <= before + 1e-10);
  const c = body();
  c.v = [2, 0.4, 0];
  c.w = [5, 20, 12];
  classify(c);
  before = energy(c);
  cushionCollision(c, [1, 0, 0], profile);
  assert.ok(energy(c) <= before + 1e-10);
  before = energy(c);
  evolve(c, 0.1, profile);
  assert.ok(energy(c) <= before + 1e-10);
});
test("invalid offsets, moving balls, overlapping balls and nonfinite values are rejected", () => {
  const requests = [make({ x: 0.6, y: 0.6 }), make()];
  requests[1].cue.speed = NaN;
  const moving = make();
  moving.balls[0].velocity.x = 1;
  requests.push(moving);
  requests.push(make({ x: 0, y: 0 }, [ball("white", 0, 0), ball("red", 0, 0)]));
  for (const request of requests)
    assert.throws(() => simulateShot(request, profile));
});
test("30 deterministic varied three-ball shots finish with finite in-bounds trajectories", () => {
  let seed = 8121;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  for (let i = 0; i < 30; i++) {
    const angle = random() * Math.PI * 2,
      tipAngle = random() * Math.PI * 2,
      offset = random() * 0.65;
    const request = make(
      { x: Math.cos(tipAngle) * offset, y: Math.sin(tipAngle) * offset },
      [
        ball("white", -0.72, -0.18),
        ball("red", 0.32, 0.12),
        ball("yellow", 0.82, -0.28),
      ],
      { x: Math.sin(angle), z: Math.cos(angle) },
      0.25 + random() * 4.75,
    );
    request.cue.elevation = random() * 12;
    const result = simulateShot(request, profile);
    assert.ok(result.duration < 60);
    for (const frame of result.frames)
      for (const b of frame.balls) {
        assert.ok(
          Object.values(b).every(
            (v) => typeof v === "string" || Number.isFinite(v),
          ),
        );
        assert.ok(Math.abs(b.x) <= profile.table.length / 2 - r + 1e-8);
        assert.ok(Math.abs(b.z) <= profile.table.width / 2 - r + 1e-8);
      }
  }
});
test("head-on draw remains position-continuous through re-contact and rebounds", () => {
  const result = simulateShot(make({ x: 0, y: -0.55 }), profile);
  for (let i = 1; i < result.frames.length; i++) {
    const before = result.frames[i - 1],
      after = result.frames[i],
      dt = after.t - before.t;
    for (const b of after.balls) {
      const a = before.balls.find((a) => a.id === b.id);
      const bound =
        (Math.max(Math.hypot(a.vx, a.vz), Math.hypot(b.vx, b.vz)) +
          profile.ball.slidingFriction * 9.81 * dt) *
          dt +
        1e-8;
      assert.ok(
        Math.hypot(b.x - a.x, b.z - a.z) <= bound,
        "A collision must never teleport a ball",
      );
    }
  }
});

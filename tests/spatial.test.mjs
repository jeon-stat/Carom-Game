// These historical metre-valued layouts use the explicit 61.5mm/dadae fixture profile.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { simulateShot, rootsInInterval } from "../src/physics/engine.js";
import { G, evolve, energy } from "../src/physics/models.js";
import {
  slateCollision,
  sphereCollision,
  boxImpact,
} from "../src/physics/spatial.js";
import { buildShotRequest } from "../src/shotRequestBuilder.js";
const profile = JSON.parse(
  readFileSync(new URL("./fixtures/carom-615-profile.json", import.meta.url)),
);
const body = (p = [0, 0, 0.03075], v = [0, 0, 0], w = [0, 0, 0]) => ({
  id: "white",
  p,
  v,
  w,
  r: 0.03075,
  m: 0.21,
  state: 4,
});
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);
function shot(elevation = 70, tip = 0.4, speed = 2, extras = []) {
  const q = buildShotRequest({
    cueDirection: { x: 0, z: 1 },
    power: speed,
    tipOffset: { x: tip, y: -0.2 },
    elevation,
    balls: [
      {
        id: "white",
        position: { x: 0, y: 0.03075, z: -0.35 },
        radius: 0.03075,
        mass: 0.21,
      },
      ...extras,
    ],
    profileId: profile.id,
  });
  q.dimensionality = 3;
  return simulateShot(q, profile);
}
test("airborne evolution matches exact ballistic displacement and preserves spin", () => {
  const b = body([0, 0, 0.2], [1, 2, 3], [4, 5, 6]);
  evolve(b, 0.1, profile);
  near(b.p[0], 0.1);
  near(b.p[1], 0.2);
  near(b.p[2], 0.2 + 0.3 - G * 0.005);
  near(b.v[2], 3 - G * 0.1);
  assert.deepEqual(b.w, [4, 5, 6]);
});
test("slate impulse matches restitution, bounds friction and loses energy", () => {
  const b = body([0, 0, 0.03075], [2, 1, -2], [20, -30, 10]),
    before = energy(b);
  slateCollision(b, profile);
  near(b.v[2], 0.7);
  assert.ok(energy(b) < before);
  assert.equal(b.w[2], 10);
});
test("3D equal sphere impact conserves momentum in all axes and dissipates energy", () => {
  const n = [Math.SQRT1_2, 0, Math.SQRT1_2],
    a = body([0, 0, 0.1], [1, 0, 1]),
    b = body(n.map((v, i) => v * 0.0615 + (i === 2 ? 0.1 : 0)));
  const initial = a.v.map((v, i) => (v + b.v[i]) * 0.21),
    before = energy(a) + energy(b);
  sphereCollision(a, b, profile);
  a.v.forEach((v, i) => near((v + b.v[i]) * 0.21, initial[i]));
  assert.ok(energy(a) + energy(b) <= before + 1e-10);
});
test("finite rail top is hit by a falling sphere, with continuous collision time", () => {
  const b = body([0, 0, 0.2], [0, 0, -1]),
    box = [
      [-1, -1, -0.02],
      [1, 1, 0.037],
    ],
    hit = boxImpact(b, [0, 0, -G], box, 0.2, rootsInInterval);
  assert.ok(hit);
  near(0.2 - hit.time - 0.5 * G * hit.time ** 2, 0.037 + b.r, 1e-8);
  assert.ok(hit.normal[2] > 0.99);
});
test("high elevation produces genuine vertical bounce and lands back on cloth", () => {
  const r = shot();
  assert.ok(r.events.some((e) => e.kind === "slate"));
  assert.ok(Math.max(...r.frames.map((f) => f.balls[0].y)) > 0.04);
  near(r.finalBalls[0].y, 0.03075);
  near(r.finalBalls[0].vy, 0);
});
test("left/right massé trajectories mirror without a scripted path", () => {
  const a = shot(70, 0.4),
    b = shot(70, -0.4);
  assert.equal(a.frames.length, b.frames.length);
  for (let i = 0; i < a.frames.length; i++) {
    near(a.frames[i].balls[0].x, -b.frames[i].balls[0].x, 1e-7);
    near(a.frames[i].balls[0].z, b.frames[i].balls[0].z, 1e-7);
  }
  const p = a.frames.filter((f) => f.t < 0.5).map((f) => f.balls[0]);
  assert.ok(p.some((v) => Math.abs(v.vx) > 1e-3));
  const headings = p
    .filter((v) => Math.hypot(v.vx, v.vz) > 0.01)
    .map((v) => Math.atan2(v.vx, v.vz));
  assert.ok(Math.max(...headings) - Math.min(...headings) > 0.1);
});
test("angle and power change physical curvature and flight, not just animation", () => {
  const low = shot(10),
    high = shot(70),
    slow = shot(70, 0.4, 1);
  assert.ok(
    Math.max(...high.frames.map((f) => f.balls[0].y)) >
      Math.max(...low.frames.map((f) => f.balls[0].y)),
  );
  assert.notEqual(high.finalBalls[0].x, slow.finalBalls[0].x);
  assert.notEqual(high.finalBalls[0].x, low.finalBalls[0].x);
});
test("chalk friction triggers a deterministic miscue instead of an arbitrary curve", () => {
  assert.equal(shot(10, 0.65).miscue, true);
  assert.equal(shot(10, 0.2).miscue, false);
});
test("varied four-ball spatial shots finish without nonfinite values or penetration of cloth", () => {
  const extra = [
    { id: "red", position: { x: 0.1, z: 0.1 }, radius: 0.03075, mass: 0.21 },
    { id: "red2", position: { x: 0.4, z: 0.4 }, radius: 0.03075, mass: 0.21 },
    {
      id: "yellow",
      position: { x: -0.8, z: 0.4 },
      radius: 0.03075,
      mass: 0.21,
    },
  ];
  for (const e of [0, 5, 15, 30, 45, 60, 75, 80]) {
    const r = shot(e, 0.35, 2.5, extra);
    for (const f of r.frames)
      for (const b of f.balls) {
        assert.ok(
          Object.values(b)
            .filter((v) => typeof v === "number")
            .every(Number.isFinite),
        );
        assert.ok(b.y >= 0.03075 - 1e-8);
      }
  }
});

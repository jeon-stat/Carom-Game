import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { buildShotRequest } from "../src/shotRequestBuilder.js";
import {
  constrainTip,
  contactPoint,
  resolveShotGeometry,
  speedFromPull,
} from "../src/shotGeometry.js";
import { advanceRotation, TrajectoryPlayer } from "../src/trajectoryPlayer.js";
const profile = JSON.parse(
  readFileSync(new URL("../assets/physics-profile.json", import.meta.url)),
);
const ball = {
  id: "white",
  radius: profile.ball.radius,
  mass: profile.ball.mass,
  position: { x: 0, y: profile.ball.radius, z: 0 },
};
const request = (tip) =>
  buildShotRequest({
    shotId: "test",
    cueDirection: { x: 0, z: 1 },
    power: 2,
    tipOffset: tip,
    balls: [ball],
    table: profile.table,
  });
const near = (a, b, epsilon = 1e-9) =>
  assert.ok(Math.abs(a - b) < epsilon, `${a} != ${b}`);
test("top and bottom retain their physical sign; right maps to negative a", () => {
  assert.deepEqual(request({ x: 0.2, y: 0.5 }).cue.tipOffset, {
    x: -0.2,
    y: 0.5,
  });
  assert.equal(request({ y: -0.5 }).cue.tipOffset.y, -0.5);
});
test("a center strike stays exactly centered", () =>
  assert.deepEqual(request({ x: 0, y: 0 }).cue.tipOffset, { x: -0, y: 0 }));
test("diagonal offsets stay inside the chalked circle", () => {
  const tip = constrainTip(1, 1, 0.65);
  near(Math.hypot(tip.x, tip.y), 0.65);
});
test("displayed contact lies on the sphere and agrees with the cue-frame offsets", () => {
  const tip = { x: 0.25, y: 0.4 },
    r = ball.radius;
  for (const elevation of [0, 4, 12]) {
    const p = contactPoint(ball, { x: 0, z: 1 }, tip, elevation);
    near(Math.hypot(p.x, p.y - r, p.z), r);
    near(p.x / r, -tip.x);
  }
});
test("looking around has no geometry input: same tip and direction give same shot", () => {
  const a = resolveShotGeometry(ball, { x: 0, z: 1 }, { x: 0, y: 0 }, profile);
  assert.ok(!a.blocked);
  assert.ok(a.elevation <= profile.cue.maxElevation);
});
test("rail-adjacent low contact blocks impossible shaft clearance", () => {
  const b = {
    ...ball,
    position: {
      x: 0,
      y: ball.radius,
      z: -profile.table.width / 2 + ball.radius,
    },
  };
  assert.equal(
    resolveShotGeometry(
      b,
      { x: 0, z: 1 },
      { x: 0, y: -0.65 },
      { ...profile, cue: { ...profile.cue, maxElevation: 12 } },
    ).blocked,
    true,
  );
});
test("an intervening ball obstructs the cue", () => {
  const obstruction = { ...ball, id: "red", position: { x: 0, z: -0.1 } };
  assert.equal(
    resolveShotGeometry(
      ball,
      { x: 0, z: 1 },
      { x: 0, y: 0 },
      { ...profile, cue: { ...profile.cue, maxElevation: 12 } },
      [ball, obstruction],
    ).blocked,
    true,
  );
});
test("power is monotonic and bounded", () => {
  near(speedFromPull(-1, profile), profile.cue.minSpeed);
  near(speedFromPull(2, profile), profile.cue.maxSpeed);
  assert.ok(speedFromPull(0.3, profile) < speedFromPull(0.6, profile));
});
test("world angular velocity rotates the ball by the expected angle", () => {
  const q = advanceRotation([0, 0, 0, 1], [0, Math.PI, 0], 0.5);
  near(q[1], Math.SQRT1_2);
  near(q[3], Math.SQRT1_2);
});
function view() {
  const vector = {
    x: 0,
    y: ball.radius,
    z: 0,
    set(x, y, z) {
      Object.assign(this, { x, y, z });
    },
    copy(v) {
      Object.assign(this, { x: v.x, y: v.y, z: v.z });
    },
  };
  return {
    ...ball,
    position: { ...vector },
    mesh: { position: { ...vector } },
    body: {
      quaternion: {
        x: 0,
        y: 0,
        z: 0,
        w: 1,
        set(x, y, z, w) {
          Object.assign(this, { x, y, z, w });
        },
      },
    },
  };
}
const trajectory = {
  frames: [
    { t: 0, balls: [{ id: "white", x: 0, y: 0.03, z: 0, wy: Math.PI }] },
    { t: 1, balls: [{ id: "white", x: 0.5, y: 0.03, z: 0, wy: Math.PI }] },
  ],
  finalBalls: [{ id: "white", x: 999, z: 999 }],
};
test("preparing a shot never moves the ball before cue contact", () => {
  const b = view(),
    p = new TrajectoryPlayer(new Map([["white", b]]));
  p.prepare(trajectory);
  near(b.position.x, 0);
  assert.equal(p.isPlaying, false);
});
test("slow frames consume elapsed time and finalBalls cannot teleport the ball", () => {
  const b = view();
  let completed = 0;
  const p = new TrajectoryPlayer(new Map([["white", b]]), {
    onComplete: () => completed++,
  });
  p.play(trajectory);
  p.update(0.75);
  near(b.position.x, 0.375);
  p.update(0.5);
  near(b.position.x, 0.5);
  assert.equal(completed, 1);
  near(Math.abs(b.body.quaternion.y), 1);
});
test("collision frame is visited rather than interpolating across the corner", () => {
  const b = view(),
    p = new TrajectoryPlayer(new Map([["white", b]]));
  p.play({
    frames: [
      { t: 0, balls: [{ id: "white", x: 0, z: 0 }] },
      { t: 0.5, balls: [{ id: "white", x: 1, z: 0 }] },
      { t: 1, balls: [{ id: "white", x: 1, z: 1 }] },
    ],
  });
  p.update(0.5);
  near(b.position.x, 1);
  near(b.position.z, 0);
});
test("reset discards an in-flight trajectory", () => {
  const p = new TrajectoryPlayer(new Map([["white", view()]]));
  p.play(trajectory);
  p.stop();
  p.update(10);
  assert.equal(p.isPlaying, false);
  assert.equal(p.frames.length, 0);
});

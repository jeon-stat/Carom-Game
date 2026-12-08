import { solvePosture } from "../src/posture.js";
import { solveShot } from "../src/shotConstraints.js";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as T from "../vendor/three.module.min.js";
import {
  createAimFrame,
  horizontalError,
  standingView,
} from "../src/firstPersonRig.js";
import { initialVelocity } from "../src/aimDiagnostics.js";
import { simulateShot } from "../src/physics/engine.js";
import { buildShotRequest } from "../src/shotRequestBuilder.js";
const p = JSON.parse(
    readFileSync(new URL("../assets/physics-profile.json", import.meta.url)),
  ),
  h = JSON.parse(
    readFileSync(new URL("../assets/player-profile.json", import.meta.url)),
  );
const ball = {
  id: "white",
  radius: p.ball.radius,
  mass: p.ball.mass,
  position: { x: 0.13, y: p.ball.radius, z: -0.1 },
};
test("real camera horizontal direction equals aim and cue for every offset/elevation/yaw, including unnormalised inputs", () => {
  for (let i = 0; i < 24; i++)
    for (const e of [0, 3, 32, 65, 80])
      for (const tip of [
        { x: 0, y: 0 },
        { x: 0.5, y: 0.2 },
        { x: -0.5, y: -0.2 },
        { x: 0, y: 0.5 },
      ]) {
        const yaw = (i * Math.PI) / 12,
          d = Object.freeze({ x: 7 * Math.sin(yaw), z: 7 * Math.cos(yaw) }),
          f = createAimFrame(ball, d, tip, e, p, h);
        const cam = new T.PerspectiveCamera(58, 16 / 9, 0.015, 40);
        cam.position.set(f.eye.x, f.eye.y, f.eye.z);
        cam.lookAt(f.focus.x, f.focus.y, f.focus.z);
        const view = new T.Vector3();
        cam.getWorldDirection(view);
        assert.ok(Math.abs(horizontalError(view, f.direction)) < 1e-9);
        assert.ok(Math.abs(horizontalError(f.axis, f.direction)) < 1e-9);
        assert.ok(
          (f.eye.x - f.origin.x) * f.direction.x +
            (f.eye.z - f.origin.z) * f.direction.z <
            0,
          "eye must be behind cue",
        );
        assert.ok(
          Math.abs(Math.hypot(f.axis.x, f.axis.y, f.axis.z) - 1) < 1e-12,
        );
      }
});
test("central hit follows aim; diagnostic v0 equals the unchanged simulation impulse and sidespin still deflects", () => {
  for (const yaw of [0, 0.4, 1.7, 3.2, 5.4])
    for (const tip of [
      { x: 0, y: 0 },
      { x: 0.4, y: 0.1 },
      { x: -0.4, y: 0.1 },
    ]) {
      const f = createAimFrame(
          ball,
          { x: Math.sin(yaw), z: Math.cos(yaw) },
          tip,
          0,
          p,
          h,
        ),
        v = initialVelocity(f, tip, 0, 1, p);
      const request = buildShotRequest({
        cueDirection: f.direction,
        power: 1,
        tipOffset: tip,
        elevation: 0,
        balls: [ball],
        table: p.table,
        profileId: p.id,
      });
      request.dimensionality = 3;
      const first = simulateShot(request, p).frames[0].balls[0];
      assert.ok(
        Math.hypot(first.vx - v.x, first.vy - v.y, first.vz - v.z) < 1e-12,
      );
      if (tip.x === 0)
        assert.ok(Math.abs(horizontalError(v, f.direction)) < 1e-10);
      else assert.ok(Math.abs(horizontalError(v, f.direction)) > 0.01);
    }
});
test("standing view keeps the same feet and fits the table corners for representative desktop stances", () => {
  for (const feet of [
    { x: 0, z: -1 },
    { x: 1.7, z: 0 },
    { x: 1.7, z: -1 },
  ]) {
    const s = standingView(feet, p.table, h, 16 / 9);
    assert.equal(s.eye.x, feet.x);
    assert.equal(s.eye.z, feet.z);
    const c = new T.PerspectiveCamera(s.fov, 16 / 9, 0.015, 40);
    c.position.set(s.eye.x, s.eye.y, s.eye.z);
    c.lookAt(0, 0, 0);
    c.updateMatrixWorld(true);
    for (const x of [-p.table.length / 2, p.table.length / 2])
      for (const z of [-p.table.width / 2, p.table.width / 2]) {
        const q = new T.Vector3(x, 0, z).project(c);
        assert.ok(Math.abs(q.x) <= 1 && Math.abs(q.y) <= 1);
      }
  }
});

test("stance is independent of display FOV; asynchronous range enumeration cannot change selected shot", () => {
  const b = { ...ball, position: { x: 0, y: ball.radius, z: -0.35 } },
    o = {
      ball: b,
      balls: [b],
      direction: { x: 0, z: 1 },
      tip: { x: 0, y: 0 },
      elevation: 5,
      profile: p,
      human: h,
    };
  const one = solvePosture(o),
    two = solvePosture({
      ...o,
      profile: { ...p, camera: { ...p.camera, fieldOfView: 100 } },
    });
  assert.ok(one.bridge);
  assert.deepEqual(one.bridge.body, two.bridge.body);
  const full = solveShot({ ...o, requestedElevation: 5 }),
    fast = solveShot({ ...o, requestedElevation: 5, enumerateAngles: false });
  for (const key of [
    "contact",
    "axis",
    "frame",
    "maxBack",
    "maxFollow",
    "maxSpeed",
    "blocked",
  ])
    assert.deepEqual(full[key], fast[key], key);
});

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
test("shot frame stays independent of camera/body for every offset, elevation and unnormalised yaw", () => {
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
        assert.equal(
          f.eye,
          undefined,
          "cue coordinates do not prescribe a camera",
        );
        assert.ok(Math.abs(horizontalError(f.axis, f.direction)) < 1e-9);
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
test("standing eye FOV stays fixed at every position and aspect without moving the eye", () => {
  for(const aspect of [4/3,16/9,21/9,19.5/9,9/16])
    for(const feet of [{x:0,z:-1},{x:1.7,z:0},{x:1.7,z:-1},{x:-1.7,z:1}]) {
      const s=standingView(feet,p.table,h,aspect);
      assert.equal(s.eye.x,feet.x);assert.equal(s.eye.z,feet.z);
      assert.equal(s.eye.y,h.standingEyeHeight-p.table.height);
      assert.equal(s.fov,h.standingFieldOfView);
      const c=new T.PerspectiveCamera(s.fov,aspect,.015,40);
      c.position.set(s.eye.x,s.eye.y,s.eye.z);c.up.set(0,1,0);c.lookAt(0,0,0);
      c.updateMatrixWorld(true);
      assert.ok(c.projectionMatrix.elements.every(Number.isFinite));
    }
});

test('standing cue focus keeps frozen rail and corner balls inside the view without changing FOV',()=>{
 for(const aspect of [16/9,9/16,19.5/9]) for(const pos of [{x:-1.38925,z:0},{x:0,z:-.67925},{x:-1.38925,z:-.67925}])
 for(const feet of [{x:-1.7,z:0},{x:0,z:-1},{x:-1.7,z:-1},{x:1.7,z:1}]){
  const b={...pos,y:p.ball.radius};const s=standingView(feet,p.table,h,aspect,b);
  const c=new T.PerspectiveCamera(s.fov,aspect,.015,40);
  c.position.set(s.eye.x,s.eye.y,s.eye.z);c.lookAt(s.focus.x,s.focus.y,s.focus.z);c.updateMatrixWorld(true);
  const projected=new T.Vector3(b.x,b.y,b.z).project(c);
  assert.ok(Math.abs(projected.x)<.01);assert.ok(projected.y>-.6&&projected.y<0);
  assert.equal(s.fov,h.standingFieldOfView);assert.equal(s.eye.x,feet.x);assert.equal(s.eye.z,feet.z);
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

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "../vendor/three.module.min.js";
import { GLTFLoader } from "../vendor/addons/GLTFLoader.js";
import { BridgeHand } from "../src/bridgeHand.js";
import { eyeFitsBody } from "../src/firstPersonRig.js";
import { cueTipFrame } from "../src/shotGeometry.js";
import { solveShot } from "../src/shotConstraints.js";
import { presets, presetPositions } from "../src/presets.js";
const load = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const profile = load("../assets/physics-profile.json"),
  human = load("../assets/player-profile.json");
const scenarios = new Map();
function scenario(p, handedness = 1, style = "auto") {
  const key = `${p.id}/${handedness}/${style}`;
  if (scenarios.has(key)) return scenarios.get(key);
  const balls = Object.entries(presetPositions(p)).map(([id, [x, z]]) => ({
    id,
    radius: profile.ball.radius,
    mass: profile.ball.mass,
    position: { x, y: profile.ball.radius, z },
  }));
  const direction = { x: Math.sin(p.yaw), z: Math.cos(p.yaw) },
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
    style,
    enumerateAngles: false,
  });
  const result = { g, balls, direction, tip };
  scenarios.set(key, result);
  return result;
}
test("rounded leather tip and selected contact are tangent to the same ball at all cue elevations", () => {
  const ball = { position: { x: 0.3, z: -0.2 }, radius: profile.ball.radius };
  for (const elevation of [0, 3, 24, 37, 65, 70, 80])
    for (const yaw of [0, 0.7, 2.4])
      for (const tip of [
        { x: 0, y: 0 },
        { x: 0.5, y: 0.2 },
        { x: -0.4, y: -0.3 },
      ]) {
        const f = cueTipFrame(
          ball,
          { x: Math.sin(yaw), z: Math.cos(yaw) },
          tip,
          elevation,
          profile,
        );
        const v = (p) => new THREE.Vector3(p.x, p.y, p.z),
          centre = new THREE.Vector3(
            ball.position.x,
            ball.radius,
            ball.position.z,
          );
        assert.ok(
          Math.abs(v(f.contact).distanceTo(centre) - ball.radius) < 1e-12,
        );
        assert.ok(
          Math.abs(v(f.contact).distanceTo(v(f.centre)) - f.radius) < 1e-12,
        );
        assert.ok(
          Math.abs(v(f.centre).distanceTo(centre) - ball.radius - f.radius) <
            1e-12,
        );
        const fromPole = v(f.contact).sub(v(f.origin)),
          axis = v(f.axis);
        assert.ok(
          fromPole.addScaledVector(axis, -fromPole.dot(axis)).length() <=
            profile.cue.shaftRadius,
        );
        assert.equal(f.allowed, true);
      }
  assert.equal(
    cueTipFrame(ball, { x: 0, z: 1 }, { x: 0.7, y: 0 }, 3, profile).allowed,
    false,
  );
});
test("all playable stances derive eyes from a bounded body and keep the cue support on its physical axis", () => {
  let count = 0;
  for (const p of presets)
    for (const hand of [1, -1]) {
      const { g, balls, direction } = scenario(p, hand);
      if (g.blocked) continue;
      count++;
      const b = g.bridge,
        eye = b.body.eye,
        origin = g.cueOrigin;
      assert.deepEqual(g.frame.eye, b.body.eye);
      assert.ok(
        Math.hypot(
          eye.x - b.body.head.x,
          eye.y - b.body.head.y,
          eye.z - b.body.head.z,
        ) < 0.08,
      );
      assert.equal(
        eyeFitsBody(eye, b.body.shoulders, b.body.feet, human, profile.table),
        true,
        p.id,
      );
      const camera = new THREE.PerspectiveCamera(
        profile.camera.fieldOfView,
        16 / 9,
        0.015,
        40,
      );
      camera.position.set(eye.x, eye.y, eye.z);
      const focus = g.frame.focus;
      camera.lookAt(focus.x, focus.y, focus.z);
      camera.updateMatrixWorld(true);
      const channel = new THREE.Vector3(
        b.support.x,
        b.support.y,
        b.support.z,
      ).project(camera);
      const visibleBall = new THREE.Vector3(
        balls[0].position.x,
        balls[0].radius,
        balls[0].position.z,
      ).project(camera);
      assert.ok(
        Math.abs(visibleBall.x) < 1 && Math.abs(visibleBall.y) < 1,
        `${p.id}: ball visible from the physical eye`,
      );
      const delta = new THREE.Vector3(
          b.support.x - origin.x,
          b.support.y - origin.y,
          b.support.z - origin.z,
        ),
        axis = new THREE.Vector3(g.axis.x, g.axis.y, g.axis.z);
      assert.ok(
        delta.addScaledVector(axis, -delta.dot(axis)).length() < 1e-10,
        p.id,
      );
    }
  assert.ok(count >= 34);
});
test("actual skinned surface clears cue, balls and support in both hands and every playable preset", async () => {
  const raw = readFileSync(
    new URL("../assets/models/bridge-hand.glb", import.meta.url),
  );
  const asset = await new GLTFLoader().parseAsync(
    raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
    "",
  );
  const hand = new BridgeHand(new THREE.Scene(), asset, profile);
  for (const p of presets)
    for (const side of [1, -1]) {
      const { g, balls, direction } = scenario(p, side);
      if (g.blocked) continue;
      hand.update(g.bridge, direction, 1);
      const m = hand.inspect(g.bridge, direction, balls, profile);
      assert.ok(
        m.minSurfaceClearance >= -0.0001,
        `${p.id}/${side}: surface ${m.minSurfaceClearance}`,
      );
      assert.ok(
        m.minBallClearance >= 0,
        `${p.id}/${side}: ball ${m.minBallClearance}`,
      );
      assert.ok(
        m.minCueClearance >= -0.0001,
        `${p.id}/${side}: cue ${m.minCueClearance}`,
      );
      assert.ok(
        m.correction.maximum <= 0.0053,
        `${p.id}: skin correction ${m.correction.maximum}`,
      );
      assert.equal(
        m.correction.limited,
        0,
        `${p.id}: excessive skin deformation`,
      );
      const camera = new THREE.PerspectiveCamera(
          profile.camera.fieldOfView,
          16 / 9,
          0.015,
          40,
        ),
        eye = g.bridge.body.eye,
        focus = g.frame.focus;
      camera.position.set(eye.x, eye.y, eye.z);
      camera.lookAt(focus.x, focus.y, focus.z);
      const eyeBefore = camera.position.toArray();
      hand.applyFirstPersonVisibility(camera);
      assert.deepEqual(
        camera.position.toArray(),
        eyeBefore,
        "visibility cannot move the eye",
      );
      const support = g.bridge.support,
        o = g.cueOrigin,
        a = g.axis;
      const length = -(
        (support.x - o.x) * a.x +
        (support.y - o.y) * a.y +
        (support.z - o.z) * a.z
      );
      assert.ok(
        g.maxBack <= length - human.minimumTipAheadOfBridge + 1e-8,
        p.id,
      );
      if (side === 1 && ["center", "high-bridge", "masse"].includes(p.id))
        for (const offset of [g.maxBack, -g.maxFollow]) {
          hand.update(g.bridge, direction, 1, true, 0, offset);
          const at = hand.inspect(g.bridge, direction, balls, profile);
          assert.ok(
            at.minCueClearance >= -0.0001,
            `${p.id}: cue during stroke ${at.minCueClearance}`,
          );
        }
    }
  for (const side of [1, -1]) {
    const { g, balls, direction } = scenario(presets[0], side, "closed");
    assert.equal(g.blocked, false);
    assert.equal(g.bridge.type, "closed");
    hand.update(g.bridge, direction, 1);
    const m = hand.inspect(g.bridge, direction, balls, profile);
    assert.ok(
      m.minCueClearance >= -0.0001,
      `closed/${side}: cue ${m.minCueClearance}`,
    );
  }
});

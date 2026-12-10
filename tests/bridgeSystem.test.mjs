// These historical metre-valued layouts use the explicit 61.5mm/dadae fixture profile.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as T from "../vendor/three.module.min.js";
import { GLTFLoader } from "../vendor/addons/GLTFLoader.js";
import { BridgeHand } from "../src/bridgeHand.js";
import { solveShot } from "../src/shotConstraints.js";
import { presetPositions } from "../src/presets.js";
import { bridgePresets } from "../src/bridgePresets.js";
import { handFrames } from "../src/handSkeletonFrames.js";
import { anatomicalHandPose } from "../src/anatomicalPose.js";
import { handRigData } from "../src/handRigData.js";
import { bridgeContext, BridgeKind } from "../src/bridgeContext.js";
const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url))),
  profile = read("./fixtures/carom-615-profile.json"),
  human = read("../assets/player-profile.json");
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
test("seven bridge families preserve every anatomical link and blend without threshold jumps", () => {
  for (const side of [1, -1])
    for (const e of [
      5, 14.999, 15, 15.001, 24, 29.999, 30.001, 44.999, 45.001, 54.999, 55.001,
      59.999, 60.001, 70, 80,
    ]) {
      const h = 0.035 + 0.1 * Math.sin((e * Math.PI) / 180),
        p = anatomicalHandPose("closed", h, side, e),
        q = anatomicalHandPose(
          "closed",
          0.035 + 0.1 * Math.sin(((e + 0.001) * Math.PI) / 180),
          side,
          e + 0.001,
        );
      const a = handFrames(p, e),
        b = handFrames(q, e + 0.001);
      for (let j = 0; j < a.length; j++)
        for (const axis of ["x", "y", "z"])
          for (let k = 0; k < 3; k++)
            assert.ok(
              Math.abs(a[j][axis][k] - b[j][axis][k]) < 0.002,
              "skin frames must blend across bridge boundaries",
            );
      ["index", "middle", "ring", "pinky", "thumb"].forEach((name, i) => {
        for (let j = 0; j < 3; j++)
          assert.ok(
            Math.abs(
              dist(p.fingers[i][j], p.fingers[i][j + 1]) -
                handRigData.fingers[name].lengths[j],
            ) < 1e-10,
          );
        for (let j = 0; j < 4; j++)
          assert.ok(dist(p.fingers[i][j], q.fingers[i][j]) < 0.0002);
      });
    }
});
test("near a rail does not force rail bridging when the actual support is on cloth", () => {
  const ball = {
    id: "white",
    radius: profile.ball.radius,
    position: { x: 0, y: profile.ball.radius, z: -0.67925 },
  };
  const c = bridgeContext(
    ball,
    [ball],
    { x: 0, y: 0.03, z: -0.45 },
    { x: 0, z: -1 },
    0.04,
    5,
    profile.table,
  );
  assert.equal(c.kind, BridgeKind.CLOSED_BRIDGE);
});
test("all seven real-layout families keep supported skin clear and the ball visible from the real head", async () => {
  const raw = readFileSync(
      new URL("../assets/models/bridge-hand.glb", import.meta.url),
    ),
    asset = await new GLTFLoader().parseAsync(
      raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
      "",
    );
  const hand = new BridgeHand(new T.Scene(), asset, profile),
    kinds = new Set();
  for (const p of bridgePresets)
    for (const side of [1, -1]) {
      const balls = Object.entries(presetPositions(p)).map(([id, [x, z]]) => ({
          id,
          radius: profile.ball.radius,
          mass: profile.ball.mass,
          position: { x, y: profile.ball.radius, z },
        })),
        direction = { x: Math.sin(p.yaw), z: Math.cos(p.yaw) };
      const g = solveShot({
        ball: balls[0],
        balls,
        direction,
        tip: { x: p.tip?.[0] || 0, y: p.tip?.[1] || 0 },
        requestedElevation: p.elevation,
        profile,
        human,
        handedness: side,
        enumerateAngles: false,
      });
      assert.equal(
        g.blocked,
        false,
        `${p.id}/${side} must have a real supported candidate`,
      );
      kinds.add(g.bridge.kind);
      const c = new T.PerspectiveCamera(58, 16 / 9, 0.015, 40);
      c.position.set(g.frame.eye.x, g.frame.eye.y, g.frame.eye.z);
      c.lookAt(g.frame.focus.x, g.frame.focus.y, g.frame.focus.z);
      c.updateMatrixWorld(true);
      const v = new T.Vector3(),
        delta = v
          .clone()
          .set(
            g.bridge.support.x - g.cueOrigin.x,
            g.bridge.support.y - g.cueOrigin.y,
            g.bridge.support.z - g.cueOrigin.z,
          ),
        a = new T.Vector3(g.axis.x, g.axis.y, g.axis.z);
      assert.ok(delta.addScaledVector(a, -delta.dot(a)).length() < 1e-10);
      let bonesAtRest;
      for (const stroke of [0, g.maxBack, -g.maxFollow]) {
        hand.update(g.bridge, direction, 1, true, 0, stroke);
        const boneState = hand.bones.map((b) => [
          ...b.position.toArray(),
          ...b.quaternion.toArray(),
        ]);
        if (bonesAtRest)
          boneState.forEach((b, i) =>
            b.forEach((v, k) =>
              assert.ok(
                Math.abs(v - bonesAtRest[i][k]) < 1e-12,
                "stroke must not articulate the bridge",
              ),
            ),
          );
        else bonesAtRest = boneState;
        const m = hand.inspect(g.bridge, direction, balls, profile);
        if (stroke === 0)
          assert.ok(
            m.minSupportClearance <= 0.001,
            `${p.id}: shaft must contact the bridge at rest`,
          );
        assert.ok(
          m.minSupportClearance <= 0.0026,
          `${p.id}: hand must actually support the shaft: ${m.minSupportClearance}`,
        );
        assert.ok(
          m.minCueClearance >= -0.0001,
          `${p.id}/${side}/${stroke}: cue ${m.minCueClearance}`,
        );
        assert.ok(
          m.minSurfaceClearance >= -0.0001,
          `${p.id}: support ${m.minSurfaceClearance}`,
        );
        assert.ok(
          m.minBallClearance >= 0,
          `${p.id}/${stroke}: ball ${m.minBallClearance}`,
        );
        assert.equal(m.correction.limited, 0, `${p.id}: excessive deformation`);
      }
      hand.update(g.bridge, direction, 1);
      hand.applyFirstPersonVisibility(c);
      assert.equal(hand.group.visible, true);
      const ballOnScreen = new T.Vector3(
        balls[0].position.x,
        balls[0].radius,
        balls[0].position.z,
      ).project(c);
      assert.ok(
        Math.abs(ballOnScreen.x) < 1 &&
          Math.abs(ballOnScreen.y) < 1 &&
          ballOnScreen.z > -1 &&
          ballOnScreen.z < 1,
        `${p.id}: cue ball must be visible`,
      );
      assert.deepEqual(g.frame.eye, g.bridge.body.eye);
    }
  assert.deepEqual([...kinds].sort(), Object.values(BridgeKind).sort());
});

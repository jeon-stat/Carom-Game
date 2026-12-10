import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as T from "../vendor/three.module.min.js";
import { GLTFLoader } from "../vendor/addons/GLTFLoader.js";
import { BridgeHand } from "../src/bridgeHand.js";
import { solveShot } from "../src/shotConstraints.js";
import { anatomicalHandPose } from "../src/anatomicalPose.js";
import { LatestJob } from "../src/latestJob.js";
const profile = JSON.parse(
    readFileSync(new URL("../assets/physics-profile.json", import.meta.url)),
  ),
  human = JSON.parse(
    readFileSync(new URL("../assets/player-profile.json", import.meta.url)),
  );
test("hand-only asset, closed thumb/index pads, and frozen stroke surface", async () => {
  const raw = readFileSync(
      new URL("../assets/models/bridge-hand.glb", import.meta.url),
    ),
    asset = await new GLTFLoader().parseAsync(
      raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
      "",
    );
  const hand = new BridgeHand(new T.Scene(), asset, profile),
    positions = hand.mesh.geometry.attributes.position;
  assert.equal(hand.bones.length, 16);
  for (let i = 0; i < positions.count; i++)
    assert.ok(positions.getZ(i) >= 0.017999, "no forearm vertices");
  const pose = anatomicalHandPose("closed", 0.05, 1, 5),
    a = pose.fingers[0][3],
    b = pose.fingers[4][3];
  assert.ok(
    Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.012,
    "closed index and thumb must meet at their pads",
  );
  const ball = {
      id: "white",
      radius: profile.ball.radius,
      position: { x: 0, y: profile.ball.radius, z: -0.35 },
    },
    direction = { x: 0, z: 1 };
  const g = solveShot({
    ball,
    balls: [ball],
    direction,
    tip: { x: 0, y: 0 },
    requestedElevation: 5,
    profile,
    human,
    enumerateAngles: false,
  });
  assert.equal(g.blocked, false);
  hand.update(g.bridge, direction, 1);
  const atRest = positions.array.slice(),
    revision = hand.poseRevision;
  for (let i = 0; i < 120; i++)
    hand.update(
      g.bridge,
      direction,
      1 / 60,
      true,
      0,
      i % 2 ? g.maxBack : -g.maxFollow,
    );
  assert.equal(
    hand.poseRevision,
    revision,
    "no contact correction or normals rebuild during stroke/static frames",
  );
  assert.deepEqual(
    positions.array,
    atRest,
    "the skin itself, not just bones, must remain fixed",
  );
  assert.ok(hand.mesh.geometry.attributes.wristFade.array.some((x) => x === 0));
  assert.ok(hand.mesh.geometry.attributes.wristFade.array.some((x) => x === 1));
});
test("posture worker queue stays bounded and only publishes the newest pending result", () => {
  const sent = [],
    received = [],
    worker = {
      postMessage: (j) => sent.push(j),
      terminate() {
        this.terminated = true;
      },
    },
    jobs = new LatestJob(worker, (x) => received.push(x));
  jobs.request({ key: "first" });
  for (let i = 0; i < 100; i++) jobs.request({ key: "latest-" + i });
  assert.equal(sent.length, 1);
  worker.onmessage({ data: { key: "first" } });
  assert.deepEqual(received, []);
  assert.equal(sent.length, 2);
  assert.equal(sent[1].key, "latest-99");
  worker.onmessage({ data: { key: "latest-99" } });
  assert.equal(received.length, 1);
  jobs.dispose();
  assert.equal(worker.terminated, true);
});
test('continuous aim publishes completed poses without growing the queue', () => {
  const sent = [], received = [];
  const worker = { postMessage: job => sent.push(job), terminate() {} };
  const jobs = new LatestJob(worker, data => received.push(data.key), true);
  jobs.request({key:'a'});
  jobs.request({key:'b'});
  jobs.request({key:'c'});
  worker.onmessage({data:{key:'a'}});
  assert.deepEqual(received,['a']);
  assert.deepEqual(sent.map(j=>j.key),['a','c']);
  worker.onmessage({data:{key:'c'}});
  assert.deepEqual(received,['a','c']);
});

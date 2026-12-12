import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runShot } from "../src/physics/engine.js";
import { cueImpact, liveCueShape } from "../src/physics/liveCue.js";
import { newMatch, resolveShot } from "../src/matchRules.js";
import { finishSessionShot } from "../src/session.js";

const profile = JSON.parse(readFileSync(new URL("../assets/physics-profile.json", import.meta.url)));
const { radius: r, mass } = profile.ball;

function oneCushion(release) {
  const geometry = { origin: [.35-r, 0, r], axis: [1,0,0] };
  const shot = runShot({ dimensionality: 3, cueBallId: "white",
    balls: [{ ballId: "white", position: { x: 0, z: .35 }, radius: r, mass }],
    cue: { speed: 2, direction: { x: 0, z: 1 }, elevation: 0, tipOffset: {x:0,y:0} },
  }, profile, geometry);
  const events = [];
  shot.next();
  let bounce;
  for (let i = 0; i < 1450; i++) {
    const chunk = shot.next({ dt: .01, offset: release ? Math.min(.4, i * .015) : 0,
      active: release ? i < 28 : !bounce }).value;
    events.push(...chunk.events);
    const hit = chunk.events.find(e => e.kind === "cue-recontact");
    if (hit) bounce = chunk.frames.find(f => f.t === hit.t)?.balls[0].vz;
    if (chunk.done) break;
  }
  return {events, bounce};
}

test("the initial hit is exempt, a held tip bounces a returning ball, and withdrawing avoids it", () => {
  const held = oneCushion(false);
  const rail = held.events.find(e => e.kind === "cushion");
  const contact = held.events.find(e => e.kind === "cue-recontact");
  assert.ok(rail && contact && contact.t > rail.t);
  assert.ok(held.bounce > 0);
  const released = oneCushion(true);
  assert.ok(released.events.some(e => e.kind === "cushion"));
  assert.ok(!released.events.some(e => e.kind === "cue-recontact"));
});

test("an accelerating sphere cannot tunnel across the shaft between samples", () => {
  const shape = liveCueShape([0,0,r], [1,0,0], profile.cue);
  const hit = cueImpact({ p:[-.7,.15,r], v:[0,-25,0], r }, [0,1,0], .014, shape, 0, 0);
  assert.ok(hit && hit.time > .003 && hit.time < .006);
  assert.ok(hit.normal[1] > .99);
});

test("repeated cue contact overrides a score and deducts only once", () => {
  const events = [
    { kind:"ball", ids:["white","red"] }, { kind:"ball", ids:["white","red2"] },
    { kind:"cue-recontact", ids:["red"] }, { kind:"cue-recontact", ids:["white"] },
  ];
  const match = resolveShot(newMatch(), events);
  assert.deepEqual(match.scores, [-1,0]);
  assert.equal(match.turn, 1);
  assert.equal(match.last.cueFoul, true);
  const practice = finishSessionShot("practice", newMatch(), events);
  assert.deepEqual(practice.scores, [0,0]);
  assert.equal(practice.turn, 0);
  assert.equal(practice.winner, null);
});

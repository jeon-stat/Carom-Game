import test from "node:test";
import assert from "node:assert/strict";
import { lookFocus } from "../src/lookFocus.js";
import { buildShotRequest } from "../src/shotRequestBuilder.js";
test("looking around only changes focus: cue direction, tip, feet and reference points stay exactly unchanged", () => {
  let eye = { x: 0.1, y: 0.2, z: -0.5 },
    focus = { x: 0, y: 0.03, z: 0 },
    cue = { x: 0.2, z: Math.sqrt(0.96) },
    tip = { x: 0.2, y: -0.1 },
    feet = { x: 0, y: -0.75, z: -0.99 };
  let snapshot = JSON.stringify({ eye, focus, cue, tip, feet });
  let rotated = lookFocus(eye, focus, 0.6, 0.3);
  assert.notDeepEqual(rotated, focus);
  assert.equal(JSON.stringify({ eye, focus, cue, tip, feet }), snapshot);
  let restored = lookFocus(eye, focus, 0, 0);
  for (const k of ["x", "y", "z"])
    assert.ok(Math.abs(restored[k] - focus[k]) < 1e-12);
});

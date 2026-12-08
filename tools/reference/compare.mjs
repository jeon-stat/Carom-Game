import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  evolve,
  strikeCue,
  ballCollision,
  cushionCollision,
} from "../../src/physics/models.js";
import { simulateShot } from "../../src/physics/engine.js";
const fixture = JSON.parse(readFileSync(process.argv[2]));
const profile = JSON.parse(
  readFileSync(new URL("../../assets/physics-profile.json", import.meta.url)),
);
let worst = 0;
function compare(actual, expected, label) {
  for (const key of ["p", "v", "w"])
    for (let i = 0; i < 3; i++) {
      const error = Math.abs(actual[key][i] - expected[key][i]);
      worst = Math.max(worst, error);
      assert.ok(error < 1e-8, `${label} ${key}[${i}] differs by ${error}`);
    }
}
for (const [index, entry] of fixture.cases.entries()) {
  const b = structuredClone(entry.input);
  if (entry.kind === "cue") strikeCue(b, entry.cue, profile);
  if (entry.kind === "evolve") evolve(b, entry.dt, profile);
  if (entry.kind === "cushion") cushionCollision(b, entry.normal, profile);
  if (entry.kind === "ball") {
    ballCollision(b[0], b[1], profile);
    b.forEach((ball, i) => compare(ball, entry.expected[i], `case ${index}`));
  } else compare(b, entry.expected, `case ${index}`);
}
let worstEndpoint = 0;
for (const shot of fixture.shots) {
  const actual = simulateShot(shot.request, profile);
  for (const expected of shot.expected) {
    const b = actual.finalBalls.find((b) => b.id === expected.id);
    const error = Math.hypot(b.x - expected.x, b.z - expected.z);
    worstEndpoint = Math.max(worstEndpoint, error);
    assert.ok(error < 0.002, `${shot.name}/${b.id}: endpoint error ${error} m`);
  }
  assert.ok(
    Math.abs(actual.duration - shot.duration) < 0.02,
    `${shot.name}: stop time differs by ${actual.duration - shot.duration} s`,
  );
}
console.log(
  JSON.stringify(
    {
      kernelComparisons: fixture.cases.length,
      maximumKernelError: worst,
      completeShots: fixture.shots.length,
      maximumEndpointErrorMetres: worstEndpoint,
    },
    null,
    2,
  ),
);
let maximumSegmentError = 0;
for (const segment of fixture.segments ?? []) {
  const actual = simulateShot(segment.request, profile).frames.find(
    (f) => Math.abs(f.t - segment.time) < 1e-9,
  );
  assert.ok(actual);
  for (const expected of segment.expected) {
    const b = actual.balls.find((b) => b.id === expected.id);
    for (const key of ["x", "z", "vx", "vz", "wx", "wy", "wz"]) {
      const error = Math.abs(b[key] - expected[key]);
      maximumSegmentError = Math.max(maximumSegmentError, error);
      assert.ok(
        error < 0.00002,
        `${segment.request.shotId}/${key} error ${error}`,
      );
    }
  }
}
console.log({
  drawInitialSegmentComparisons: fixture.segments?.length ?? 0,
  maximumSegmentError,
});

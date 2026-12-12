import { solveAutomaticElevationAsync } from "./automaticElevation.js";
import { walkStep } from "./fpsControls.js";
import { eyeAlignmentError } from "./bodyPosture.js";

function splitAimStep(previous, target, direction) {
  const dx = target.x - previous.x, dz = target.z - previous.z;
  const forward = dx * direction.x + dz * direction.z;
  return { forward, side: dx * direction.z - dz * direction.x };
}

export function hasSidewaysAimStep(previous, target, direction) {
  return Boolean(previous && target && Math.abs(splitAimStep(previous, target, direction).side) >= 1e-6);
}

async function limitSidewaysAimStep(options, pose, solve) {
  const previous = options.previousBody, target = options.fixedFeet;
  if (pose.blocked || !hasSidewaysAimStep(previous?.feet, target, options.direction)) return pose;
  const d = options.direction;
  const {forward, side} = splitAimStep(previous.feet, target, d);
  const oldError = eyeAlignmentError(previous);
  const accepts = candidate => {
    if (candidate.blocked) return false;
    const error = eyeAlignmentError(candidate.bridge.body);
    return error === 0 || error < oldError - 1e-6;
  };
  if (accepts(pose)) return pose;

  // Retain any forward part of a diagonal step. Search only the requested
  // side of the last playable stance to find the edge of aligned movement.
  const tryStep = fraction => solve(walkStep(previous.feet,
    d.x * forward + d.z * side * fraction, d.z * forward - d.x * side * fraction,
    options.profile.table, options.human.bodyRadius));
  let best = Math.abs(forward) > .0005 ? await tryStep(0) : null;
  if (best?.blocked) best = null;
  let low = 0, high = 1;
  for (let i = 0; i < 3 && Math.abs(side) * (high - low) > .001; i++) {
    const fraction = (low + high) / 2;
    const candidate = await tryStep(fraction);
    if (accepts(candidate)) { best = candidate; low = fraction; }
    else high = fraction;
  }
  return best ? {...best, alignmentLimited:true}
    : {blocked:true,maxSpeed:0,alignmentLimited:true};
}

export async function solveAimAdjustment(options, cancelled, input) {
  const axes=input?.split("/")||[];
  const solve = (fixedFeet, exactElevation = false) => {
    const previous = options.previousBody?.feet;
    const distance = previous && fixedFeet
      ? Math.hypot(previous.x - fixedFeet.x, previous.z - fixedFeet.z) : 0;
    return solveAutomaticElevationAsync({ ...options, fixedFeet,
      minimumElevationHint: exactElevation ? options.requestedElevation : undefined,
      movingAim:input === "move", translationDistance: distance }, cancelled);
  };
  const anchor = options.fixedFeet;
  const fixed = await solve(anchor);
  if (input === "move") return limitSidewaysAimStep(options, fixed, solve);
  const wantsExact = axes.includes("elevation") && fixed.automaticElevation &&
    Math.abs(options.requestedElevation-(options.previousBaseElevation??options.requestedElevation)) >= .12;
  if ((!fixed.blocked && !wantsExact) || axes.includes("move") || !anchor) return fixed;
  const d = options.direction, { table } = options.profile;
  const previous = options.previousBody?.feet;
  // Reuse the last feasible offset before looking for a new one. All offsets
  // are relative to the requested feet, preventing automatic stance drift.
  const offsets = [];
  if (previous && Math.hypot(previous.x - anchor.x, previous.z - anchor.z) <= .18)
    offsets.push([previous.x - anchor.x, previous.z - anchor.z]);
  for (const size of [.035, .08, .15])
    for (const [x, z] of [[-d.x, -d.z], [d.z, -d.x], [-d.z, d.x], [d.x, d.z]])
      offsets.push([x * size, z * size]);
  const visited = new Set([JSON.stringify([anchor.x, anchor.z])]);
  for (const [x, z] of offsets) {
    const feet = walkStep(anchor, x, z, table, options.human.bodyRadius);
    const key = JSON.stringify([feet.x, feet.z]);
    if (visited.has(key)) continue;
    visited.add(key);
    const pose = await solve(feet, wantsExact);
    if (!pose.blocked && (!wantsExact || !pose.automaticElevation)) return pose;
  }
  return fixed;
}

import { solveAutomaticElevationAsync } from "./automaticElevation.js";
import { walkStep } from "./fpsControls.js";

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

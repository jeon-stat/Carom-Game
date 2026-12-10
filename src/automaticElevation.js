import { solveShot, cueSweepClear } from "./shotConstraints.js";
import { cueTipFrame, clamp } from "./shotGeometry.js";
import { comfortableCueView, aimDirection } from "./firstPersonRig.js";

// Direction and the player's base setting are inputs, never solver outputs.
// Search upward only: feasible angles can have holes due to hand/body reach.
export function solveAutomaticElevation(options) {
  options = { ...options, direction: aimDirection(options.direction) };
  const { profile, human } = options;
  const base = clamp(options.requestedElevation, 0,
    Math.min(profile.cue.maxElevation, human.maximumElevation));
  const maximum = Math.min(profile.cue.maxElevation, human.maximumElevation);
  let last;
  const present = (geometry) => {
    // Feasibility never depends on the prior pose. Once the minimum is known,
    // use continuity only to choose a body at that exact, already-proven angle.
    if (options.previousBody) {
      const continuous = solveShot({ ...options, requestedElevation: geometry.elevation,
        minimumElevationHint: geometry.elevation, followCueHeight: true, enumerateAngles: false });
      if (!continuous.blocked && continuous.bridge && comfortableCueView(continuous.bridge.body.eye,
        continuous.contact, options.direction, geometry.elevation, human)) geometry = continuous;
    }
    return { ...geometry, baseElevation: base, automaticElevation: geometry.elevation > base + .001 };
  };
  const attempt = (elevation) => {
    const cap = cueTipFrame(options.ball, options.direction, options.tip, elevation, profile);
    if (!cap.allowed || !cueSweepClear(cap.origin, cap.axis, options.balls,
      options.ball.id, profile, .002, .002).clear) return null;
    const g = solveShot({ ...options, requestedElevation: elevation,
      previousBody: null, previousType: null,
      followCueHeight: true,
      minimumElevationHint: elevation, enumerateAngles: false });
    last = g;
    // Preserve the established clear eye position. Relax axial alignment
    // continuously for elevated shots, without a 45-degree exemption jump.
    const visible = g.bridge && comfortableCueView(g.bridge.body.eye,
      g.contact, options.direction, elevation, human);
    return !g.blocked && visible ? g : null;
  };
  let result = attempt(base);
  if (result) return present(result);
  // A quarter degree is below the UI's display precision and bounds clearance
  // overshoot, without interpolating a cue through a rail or obstacle.
  for (let e = Math.floor(base * 4 + 1) / 4; e <= maximum; e += .25) {
    result = attempt(e);
    if (result) return present(result);
  }
  return { ...(last || solveShot({ ...options, computeRange: false })),
    blocked: true, maxSpeed: 0, baseElevation: base, automaticElevation: false,
    ...(!last?.blocked && last ? { reason: "이 방향에서는 큐 각도를 높여도 조준 시야를 확보할 수 없습니다." } : {}) };
}

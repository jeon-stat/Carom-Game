import { solveShot } from './shotConstraints.js';
import {solveAutomaticElevation} from './automaticElevation.js';
import {roomWalkable} from './roomLayout.js';
import {eyeAlignmentError} from './bodyPosture.js';

// Entry only: search a small step around the standing feet. Every candidate
// still passes the ordinary body, cue, bridge and collision constraints.
export function prepareAim(options) {
  const solve=options.automaticElevation ? solveAutomaticElevation : solveShot;
  const feet = options.fixedFeet;
  if (!feet) return solve(options);
  const d = options.direction, n = Math.hypot(d.x, d.z),
    f = { x: d.x / n, z: d.z / n }, r = { x: -f.z, z: f.x };
  let best = null, bestCost = Infinity;
  for (const back of [0, .18, .36, .54, .72, -.18]) for (const side of [0, -.09, .09, -.18, .18]) {
    const fixedFeet = { x: feet.x - f.x * back + r.x * side, y: feet.y,
      z: feet.z - f.z * back + r.z * side };
    if (!roomWalkable(fixedFeet.x,fixedFeet.z,options.human.bodyRadius)) continue;
    const g = solve({ ...options, fixedFeet, enumerateAngles: false });
    if (g.blocked || !g.bridge) continue;
    const b = g.bridge.body, c = g.contact;
    const behind = (c.x - b.eye.x) * f.x + (c.z - b.eye.z) * f.z;
    const pitch = Math.atan2(b.eye.y - c.y, Math.max(.01, behind));
    const low = g.elevation <= 45;
    // An eye centered at the neck's reach limit has no room to turn the cue.
    const neckUse = Math.abs(b.neckLateral) / options.human.body.neckLateral;
    const cost = (b.viewComfort ? 0 : 20) + b.score + Math.hypot(back, side) * 1.25 +
      (options.automaticElevation ? Math.max(0,g.elevation-options.requestedElevation)*.12 : 0) + (low ?
      Math.max(0, .5 - behind) * 8 + Math.max(0, pitch - .4) * 6 +
      (b.alignedAim ? 0 : 3) + eyeAlignmentError(b) * 16 + neckUse ** 4 : 0);
    // For a fresh shooting stance, use comfort to rule out poor views,
    // then choose the lowest playable cue angle among the remaining poses.
    const preference = options.preferLowestElevation && best
      ? Number(best.bridge.body.viewComfort) - Number(b.viewComfort) || g.elevation - best.elevation
      : 0;
    if (preference < 0 || (preference === 0 && cost < bestCost)) {
      best = g;
      bestCost = cost;
    }
  }
  if (best && best.elevation <= (options.human.aimView?.maximumElevation ?? 45) && !best.bridge.body.viewComfort)
    return { ...best, blocked: true, maxSpeed: 0,
      reason: "이 자리에서는 수구를 볼 시야가 부족합니다. 일어서서 자리를 조금 옮겨 주세요." };
  return best || solve(options);
}

// One solved pose may cover a few render intervals, but cannot consume a
// backlog of several degrees after the posture worker catches up.
export const MAX_AIM_YAW_STEP = .55 * Math.PI / 180;
export const aimYawOffset = (yaw, anchor) => Math.atan2(Math.sin(yaw-anchor),Math.cos(yaw-anchor));

export function boundedAimYaw(target, anchor) {
  return anchor + Math.max(-MAX_AIM_YAW_STEP,Math.min(MAX_AIM_YAW_STEP,aimYawOffset(target,anchor)));
}

export function isAimYawOnRequest(yaw, from, target) {
  const offset=aimYawOffset(yaw,from), requested=aimYawOffset(target,from);
  const epsilon=1e-8;
  return offset >= Math.min(0,requested)-epsilon &&
    offset <= Math.max(0,requested)+epsilon &&
    Math.abs(offset) <= MAX_AIM_YAW_STEP+epsilon;
}

// Follow the connected feasible interval, not a fixed angular allowance.
export function constrainAimYaw(from, to, allowed) {
  const delta = to - from,
    steps = Math.ceil(Math.abs(delta) / ((0.25 * Math.PI) / 180));
  let good = from;
  for (let i = 1; i <= steps; i++) {
    const candidate = from + (delta * i) / steps;
    if (allowed(candidate)) {
      good = candidate;
      continue;
    }
    let bad = candidate;
    for (let n = 0; n < 12; n++) {
      const mid = (good + bad) / 2;
      if (allowed(mid)) good = mid;
      else bad = mid;
    }
    break;
  }
  return good;
}

export async function constrainAimYawAsync(from,to,allowed) {
  const delta=to-from,steps=Math.ceil(Math.abs(delta)/(.25*Math.PI/180));
  let good=from;
  for(let i=1;i<=steps;i++) {
    const candidate=from+delta*i/steps;
    if(await allowed(candidate)){good=candidate;continue;}
    let bad=candidate;
    for(let n=0;n<12;n++) {
      const mid=(good+bad)/2;
      if(await allowed(mid))good=mid;else bad=mid;
    }
    break;
  }
  return good;
}

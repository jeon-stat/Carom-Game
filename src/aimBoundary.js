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

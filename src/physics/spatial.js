import {railEndWidth,railTop,railSurfaceHeight} from "../tableGeometry.js";
/* 3D extension. Slate impulse follows pooltool's Apache-2.0 frictional inelastic
 * table model; see THIRD_PARTY_NOTICES.md. Coefficients are exposed in profile.
 * No artificial curve: airborne motion is ballistic, ground slip uses models.js.
 */
import {
  G,
  dot,
  add,
  sub,
  scale,
  cross,
  norm,
  rotate,
  classify,
  strikeCue,
} from "./models.js";
export function classifySpatial(b) {
  if (b.p[2] > b.r + 1e-8 || Math.abs(b.v[2]) > 1e-7) b.state = 4;
  else {
    b.p[2] = b.r;
    b.v[2] = 0;
    classify(b);
  }
}
export function strikeSpatial(b, cue, profile) {
  strikeCue(b, cue, profile);
  b.v[2] =
    -Math.hypot(b.v[0], b.v[1]) * Math.tan((cue.elevation * Math.PI) / 180);
  const offset = Math.hypot(cue.tipOffset.x, cue.tipOffset.y),
    c = Math.sqrt(1 - offset * offset);
  if (offset / c > profile.cue.chalkFriction) {
    // Deterministic Coulomb slip at a chalk-limited contact. This is an estimated
    // miscue onset model, not a calibrated leather/chalk compliance simulation.
    const theta = (cue.elevation * Math.PI) / 180,
      phi = Math.atan2(cue.direction.x, cue.direction.z) + Math.PI / 2;
    const a = cue.tipOffset.x,
      bb = cue.tipOffset.y;
    const q = rotate(
      [
        a * b.r,
        (c * Math.cos(theta) - bb * Math.sin(theta)) * b.r,
        (c * Math.sin(theta) + bb * Math.cos(theta)) * b.r,
      ],
      phi,
    );
    const n = scale(q, -1 / b.r),
      vCue = rotate(
        [0, -cue.speed * Math.cos(theta), -cue.speed * Math.sin(theta)],
        phi,
      ),
      vn = dot(vCue, n);
    const jn = (2 * Math.max(0, vn)) / (1 / profile.cue.mass + 1 / b.m),
      tangent = sub(vCue, scale(n, vn)),
      s = norm(tangent);
    const jt =
      s > 1e-12
        ? scale(
            tangent,
            Math.min(
              profile.cue.chalkFriction * jn,
              s / (1 / profile.cue.mass + 3.5 / b.m),
            ) / s,
          )
        : [0, 0, 0];
    const impulse = add(scale(n, jn), jt);
    b.v = scale(impulse, 1 / b.m);
    b.w = scale(cross(q, impulse), 1 / (0.4 * b.m * b.r * b.r));
    b.miscue = true;
  }
  classifySpatial(b);
}
export function slateCollision(b, profile) {
  if (b.v[2] >= 0) return;
  const normalDelta = -(1 + profile.ball.slateRestitution) * b.v[2];
  const slip = add([b.v[0], b.v[1], 0], cross(b.w, [0, 0, -b.r])),
    speed = norm(slip);
  const dv =
    speed > 1e-12
      ? scale(
          slip,
          -Math.min(
            2 / 7,
            (profile.ball.slidingFriction * normalDelta) / speed,
          ),
        )
      : [0, 0, 0];
  b.v = add(b.v, add(dv, [0, 0, normalDelta]));
  b.w = add(b.w, scale(cross([0, 0, -1], dv), 2.5 / b.r));
  if (b.v[2] ** 2 / (2 * G) < profile.ball.minimumBounceHeight) b.v[2] = 0;
  b.p[2] = b.r;
  classifySpatial(b);
}
// General 3D finite-mass rough-sphere impulse for airborne collisions.
export function sphereCollision(a, b, profile) {
  const delta = sub(b.p, a.p),
    n = scale(delta, 1 / norm(delta)),
    relative = sub(a.v, b.v),
    vn = dot(relative, n);
  if (vn <= 0) return;
  const inv = 1 / a.m + 1 / b.m,
    jn = ((1 + profile.ball.ballRestitution) * vn) / inv;
  const surface = sub(
    add(a.v, cross(a.w, scale(n, a.r))),
    add(b.v, cross(b.w, scale(n, -b.r))),
  );
  const tangent = sub(surface, scale(n, dot(surface, n))),
    slip = norm(tangent);
  const mu = 0.009951 + 0.108 * Math.exp(-1.088 * slip);
  const jt =
    slip > 1e-12
      ? scale(tangent, Math.min(mu * jn, slip / (3.5 * inv)) / slip)
      : [0, 0, 0];
  const impulse = add(scale(n, jn), jt);
  a.v = sub(a.v, scale(impulse, 1 / a.m));
  b.v = add(b.v, scale(impulse, 1 / b.m));
  a.w = sub(a.w, scale(cross(n, jt), 2.5 / (a.m * a.r)));
  b.w = sub(b.w, scale(cross(n, jt), 2.5 / (b.m * b.r)));
  classifySpatial(a);
  classifySpatial(b);
}
export function railImpulse(b, n, profile) {
  // n points out of solid rail into the ball. Tangential impulse conserves
  // angular momentum and is Coulomb-limited, with the same rolling threshold.
  const vn = dot(b.v, n);
  if (vn >= 0) return;
  const jn = -(1 + profile.ball.cushionRestitution) * vn;
  const slip = add(b.v, cross(b.w, scale(n, -b.r))),
    tangent = sub(slip, scale(n, dot(slip, n))),
    s = norm(tangent);
  const dv =
    s > 1e-12
      ? scale(
          tangent,
          -Math.min(jn * profile.ball.cushionFriction, s / 3.5) / s,
        )
      : [0, 0, 0];
  b.v = add(b.v, add(scale(n, jn), dv));
  b.w = add(b.w, scale(cross(scale(n, -1), dv), 2.5 / b.r));
  classifySpatial(b);
}

const railBoxCache=new WeakMap();
export function railBoxes(profile) {
  if(profile.table.railTopHeight){
    if(railBoxCache.has(profile.table))return railBoxCache.get(profile.table);
    const t=profile.table,w=t.width/2,l=t.length/2,boxes=[];
    const cuts=[0,.0005,.001,.0015,.002];
    for(let d=.006;d<t.cushionWidth-.006;d+=.004)cuts.push(d);
    cuts.push(t.cushionWidth-.006,t.cushionWidth,t.railWidth);
    for(let i=0;i<cuts.length-1;i++){
      const a=cuts[i],b=cuts[i+1];
      const roof=Math.max(railSurfaceHeight({x:0,z:w+a},t),railSurfaceHeight({x:0,z:w+b},t));
      for(const side of [-1,1]){
        const z0=side>0?w+a:-w-b,z1=side>0?w+b:-w-a;
        boxes.push([[z0,-l-a,.003], [z1,l+a,roof]]);
        const end=Math.min(b,railEndWidth(t));if(end<=a)continue;
        const x0=side>0?l+a:-l-end,x1=side>0?l+end:-l-a;
        // physics coordinates are [view.z, view.x, view.y].
        boxes.push([[-w-end,x0,.003],[w+end,x1,roof]]);
      }
    }
    railBoxCache.set(t,boxes);return boxes;
  }
  return legacyRailBoxes(profile);
}
function legacyRailBoxes(profile) {
  const w = profile.table.width / 2,
    l = profile.table.length / 2,
    r = profile.table.railWidth,
    h = railTop(profile.table), e = railEndWidth(profile.table);
  return [
    [
      [-w - r, -l - e, -0.02],
      [-w, l + e, h],
    ],
    [
      [w, -l - e, -0.02],
      [w + r, l + e, h],
    ],
    [
      [-w, -l - e, -0.02],
      [w, -l, h],
    ],
    [
      [-w, l, -0.02],
      [w, l + e, h],
    ],
  ];
}
// Sphere vs finite rail box CCD. Split at face crossings; within each piece the
// squared distance to the nearest box feature is a quartic polynomial.
export function boxImpact(b, a, box, horizon, roots) {
  const at = (t) => add(b.p, add(scale(b.v, t), scale(a, 0.5 * t * t))),
    breaks = [0, horizon];
  for (let axis = 0; axis < 3; axis++)
    for (const bound of [box[0][axis], box[1][axis]])
      for (const t of roots(
        [b.p[axis] - bound, b.v[axis], a[axis] / 2],
        0,
        horizon,
      ))
        if (t > 1e-12 && t < horizon - 1e-12) breaks.push(t);
  breaks.sort((x, y) => x - y);
  let best = null;
  for (let i = 0; i < breaks.length - 1; i++) {
    const lo = breaks[i],
      hi = breaks[i + 1],
      mid = at((lo + hi) / 2),
      c = [-b.r * b.r, 0, 0, 0, 0];
    for (let axis = 0; axis < 3; axis++) {
      const bound =
        mid[axis] < box[0][axis]
          ? box[0][axis]
          : mid[axis] > box[1][axis]
            ? box[1][axis]
            : null;
      if (bound === null) continue;
      const q = [b.p[axis] - bound, b.v[axis], a[axis] / 2];
      for (let j = 0; j < 3; j++)
        for (let k = 0; k < 3; k++) c[j + k] += q[j] * q[k];
    }
    for (const t of roots(c, lo, hi)) {
      const p = at(t),
        closest = p.map((v, j) => Math.max(box[0][j], Math.min(box[1][j], v))),
        delta = sub(p, closest),
        n = scale(delta, 1 / (norm(delta) || 1));
      if (dot(add(b.v, scale(a, t)), n) < -1e-8 && (!best || t < best.time))
        best = { time: t, normal: n };
    }
  }
  return best;
}

import { joints, skin } from "./handCollisionData.js";
import { handFrames } from "./handSkeletonFrames.js";
// Evaluate the actual bind vertices, not expanded finger spheres. The same
// segment frames drive BridgeHand; no visual or ball position is adjusted.
const poseCache = new Map();
export function posedSkin(pose, elevation) {
  const h = pose.handedness || 1,
    values = [
      elevation,
      pose.closure,
      ...pose.palmRotation,
      pose.wrist.x * h,
      pose.wrist.y,
      pose.wrist.z,
      ...pose.fingers.flatMap((f) => f.flatMap((p) => [p.x * h, p.y, p.z])),
    ];
  const key = values.map((x) => Math.round(x * 1e6)).join(",");
  if (poseCache.has(key)) return poseCache.get(key);
  const f = handFrames(pose, elevation),
    points = new Float32Array((joints.length / 4) * 3);
  for (let i = 0; i < joints.length; i += 4) {
    let x = 0,
      y = 0,
      z = 0;
    for (let k = 0; k < 4; k++) {
      const n = (i + k) * 4,
        w = skin[n];
      if (!w) continue;
      const b = f[joints[i + k]],
        u = skin[n + 1],
        v = skin[n + 2],
        t = skin[n + 3];
      x += b.p[0] * w + b.x[0] * u + b.y[0] * v + b.z[0] * t;
      y += b.p[1] * w + b.x[1] * u + b.y[1] * v + b.z[1] * t;
      z += b.p[2] * w + b.x[2] * u + b.y[2] * v + b.z[2] * t;
    }
    const at = (i / 4) * 3;
    points[at] = x;
    points[at + 1] = y;
    points[at + 2] = z;
  }
  if (poseCache.size >= 96) poseCache.delete(poseCache.keys().next().value);
  poseCache.set(key, points);
  return points;
}
export function skinClearsBalls(candidate, balls, d, cue, table) {
  const a = candidate.anchor,
    palm = candidate.pose.palm,
    h = candidate.pose.handedness || 1;
  const pw = {
    x: a.x - d.z * palm.x + d.x * palm.z,
    y: a.y + palm.y,
    z: a.z + d.x * palm.x + d.z * palm.z,
  };
  const near = balls.filter(
    (b) =>
      Math.hypot(b.position.x - pw.x, b.radius - pw.y, b.position.z - pw.z) <
      b.radius + 0.16,
  );
  const points = posedSkin(candidate.pose, candidate.elevation);
  candidate.skinFollowLimit = Infinity;
  let surfaceKey = "",
    previousSurface = -1;
  for (let i = 0; i < points.length; i += 3) {
    const x = points[i] * h,
      y = points[i + 1],
      z = points[i + 2],
      wx = a.x - d.z * x + d.x * z,
      wy = a.y + y,
      wz = a.z + d.x * x + d.z * z;
    const surface =
      table &&
      Math.abs(wx) <= table.length / 2 + table.railWidth &&
      Math.abs(wz) <= table.width / 2 + table.railWidth
        ? Math.abs(wx) >= table.length / 2 || Math.abs(wz) >= table.width / 2
          ? 1
          : 0
        : 2;
    if (surface !== previousSurface) {
      surfaceKey += `${i}:${surface};`;
      previousSurface = surface;
    }
    if (
      table &&
      Math.abs(wx) <= table.length / 2 + table.railWidth &&
      Math.abs(wz) <= table.width / 2 + table.railWidth
    ) {
      const floor =
        Math.abs(wx) >= table.length / 2 || Math.abs(wz) >= table.width / 2
          ? table.cushionHeight
          : 0;
      if (wy < floor - 0.003999) return false;
    }
    if (cue) {
      const o = candidate.contact,
        axis = candidate.axis,
        dx = wx - o.x,
        dy = wy - o.y,
        dz = wz - o.z,
        s = -(dx * axis.x + dy * axis.y + dz * axis.z);
      if (s > 0.02 && s < cue.length) {
        const taper = (cue.buttRadius - cue.shaftRadius) / cue.length,
          gap =
            Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - s * s)) -
            cue.shaftRadius -
            taper * s;
        if (gap <= -0.004999) return false;
        candidate.skinFollowLimit = Math.min(
          candidate.skinFollowLimit,
          (gap + 0.004999) / taper,
        );
      }
    }
    for (const b of near) {
      const radius = b.radius + 0.00025;
      if (
        (wx - b.position.x) ** 2 +
          (wy - b.radius) ** 2 +
          (wz - b.position.z) ** 2 <
        radius * radius
      )
        return false;
    }
  }
  candidate.skinSurfaceKey = surfaceKey;
  return true;
}

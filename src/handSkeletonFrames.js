// Shared anatomical frames used by both skin rendering and exact skin/ball checks.
import { handRigData } from "./handRigData.js";
export const names = ["index", "middle", "ring", "pinky", "thumb"];
const sub = (a, b) => a.map((x, i) => x - b[i]),
  dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0),
  cross = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ],
  unit = (a) => {
    const n = Math.hypot(...a) || 1;
    return a.map((x) => x / n);
  };
export function rotate(q, v) {
  const c = cross(q, v),
    d = cross(q, c);
  return v.map((x, i) => x + 2 * (q[3] * c[i] + d[i]));
}
export function fingerNormal(pose, elevation, f, i) {
  const hand = pose.handedness || 1,
    q = pose.palmRotation,
    j = pose.fingers[f].map((p) => [p.x * hand, p.y, p.z]);
  let n = f === 4 ? rotate(q, [0.45, 1, 0]) : rotate(q, [0, 1, 0]);
  if (f > 0 && f < 4)
    n = unit(cross(rotate(q, [-1, 0, 0]), unit(sub(j[i + 1], j[i]))));
  if (f === 0) {
    const o = pose.channel.origin,
      a = pose.channel.axis;
    const m = j[i].map(
        (x, k) => (x + j[i + 1][k]) / 2 - [o.x * hand, o.y, o.z][k],
      ),
      axis = [a.x, a.y, a.z],
      t = dot(m, axis);
    const radial = unit(m.map((x, k) => x - axis[k] * t)),
      u = Math.max(0, Math.min(1, (elevation - 45) / 15)),
      blend = pose.closure * (1 - u * u * (3 - 2 * u));
    n = unit(n.map((x, k) => x * (1 - blend) + radial[k] * blend));
  }
  return n;
}
export function handFrames(pose, elevation) {
  const hand = pose.handedness || 1,
    q = pose.palmRotation,
    w = pose.wrist,
    frames = [
      {
        p: [w.x * hand, w.y, w.z],
        x: rotate(q, [1, 0, 0]),
        y: rotate(q, [0, 1, 0]),
        z: rotate(q, [0, 0, 1]),
      },
    ];
  names.forEach((name, f) => {
    const j = pose.fingers[f].map((p) => [p.x * hand, p.y, p.z]);
    handRigData.fingers[name].indices.forEach((index, i) => {
      const y = unit(sub(j[i + 1], j[i])),
        normal = fingerNormal(pose, elevation, f, i),
        t = dot(normal, y);
      let z = unit(normal.map((v, k) => v - y[k] * t));
      if (dot(z, z) < 0.1) z = [1, 0, 0];
      const x = unit(cross(y, z));
      z = cross(x, y);
      frames[index] = { p: j[i], x, y, z };
    });
  });
  return frames;
}

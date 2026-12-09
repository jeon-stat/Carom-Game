import { handRigData } from "./handRigData.js";
import { poseData } from "./handPoseLibrary.js";
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const cache = new Map(),
  stride = 71;
// Seven situational families share authored grids. No runtime IK.
export function anatomicalHandPose(
  type,
  height,
  handedness = 1,
  elevation = 0,
  options = {},
) {
  const rail = options.rail || type === "rail",
    grid = rail ? (options.frozen ? 2 : 1) : options.corner ? 3 : 0;
  const floors = options.fingerFloors || [0, 0, 0, 0, 0];
  const key = [grid, height, handedness, elevation, ...floors].join(",");
  if (cache.has(key)) return cache.get(key);
  const h = clamp((height - 0.006) / 0.004, 0, 42),
    e = clamp(elevation / 5, 0, 17),
    h0 = Math.floor(h),
    e0 = Math.floor(e),
    h1 = Math.min(42, h0 + 1),
    e1 = Math.min(17, e0 + 1);
  const weights = new Map();
  for (const floor of [0, ...floors]) {
    if (weights.has(floor)) continue;
    const f = clamp((floor + 0.037) / 0.037, 0, 2),
      f0 = Math.floor(f),
      f1 = Math.min(2, f0 + 1),
      entries = [];
    for (const [hi, hw] of [
      [h0, 1 - (h - h0)],
      [h1, h - h0],
    ])
      for (const [ei, ew] of [
        [e0, 1 - (e - e0)],
        [e1, e - e0],
      ])
        for (const [fi, fw] of [
          [f0, 1 - (f - f0)],
          [f1, f - f0],
        ])
          if (hw * ew * fw)
            entries.push([
              (((grid * 43 + hi) * 18 + ei) * 3 + fi) * stride,
              hw * ew * fw,
            ]);
    weights.set(floor, entries);
  }
  const sample = (component, floor = 0) => {
    let v = 0;
    for (const [offset, weight] of weights.get(floor))
      v += poseData[offset + component] * weight;
    return v;
  };
  const point = (x, y, z) => ({ x: x * handedness, y, z }),
    w = [sample(0), sample(1), sample(2)],
    q = [sample(3), sample(4), sample(5), sample(6)];
  const n = Math.hypot(...q);
  for (let i = 0; i < 4; i++) q[i] /= n;
  const rotate = (v) => {
    const [x, y, z, t] = q,
      [a, b, c] = v,
      ux = y * c - z * b,
      uy = z * a - x * c,
      uz = x * b - y * a;
    return [
      a + 2 * (t * ux + y * uz - z * uy),
      b + 2 * (t * uy + z * ux - x * uz),
      c + 2 * (t * uz + x * uy - y * ux),
    ];
  };
  const names = ["index", "middle", "ring", "pinky", "thumb"];
  const fingers = names.map((name, f) => {
    const root = rotate(handRigData.fingers[name].points[0]).map(
        (v, i) => v + w[i],
      ),
      j = [root];
    for (let k = 0; k < 3; k++) {
      const at = 11 + f * 12 + k * 3,
        delta = [0, 1, 2].map(
          (i) => sample(at + 3 + i, floors[f]) - sample(at + i, floors[f]),
        ),
        len = Math.hypot(...delta) || 1;
      j.push(
        j[k].map(
          (v, i) => v + (delta[i] / len) * handRigData.fingers[name].lengths[k],
        ),
      );
    }
    return j.map((v) => point(...v));
  });
  const closure = sample(7),
    highBlend = sample(8),
    theta = (elevation * Math.PI) / 180,
    masseT = clamp((elevation - 45) / 15, 0, 1),
    axial =
      clamp((height - 0.035) / 0.1, 0, 1) *
      0.035 *
      Math.max(closure, masseT * masseT * (3 - 2 * masseT));
  const palm = rotate([-0.013, 0, 0.063]).map((v, i) => v + w[i]);
  const pose = {
    palm: point(...palm),
    wrist: point(...w),
    fingers,
    handedness,
    closure,
    high: height > 0.055,
    highBlend,
    tilt: sample(9),
    roll: sample(10),
    palmRotation: q,
    channel: {
      origin: {
        x: 0,
        y: height - axial * Math.sin(theta),
        z: axial * Math.cos(theta),
      },
      axis: { x: 0, y: -Math.sin(theta), z: Math.cos(theta) },
    },
    cacheKey: key,
    source: handRigData.source,
  };
  if (cache.size >= 512) cache.delete(cache.keys().next().value);
  cache.set(key, pose);
  return pose;
}

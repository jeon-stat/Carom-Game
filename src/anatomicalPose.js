import { handRigData } from "./handRigData.js";
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const add = (a, b) => a.map((v, i) => v + b[i]),
  sub = (a, b) => a.map((v, i) => v - b[i]),
  mul = (a, s) => a.map((v) => v * s);
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0),
  norm = (a) => Math.hypot(...a),
  unit = (a) => mul(a, 1 / (norm(a) || 1));
const point = (a) => ({ x: a[0], y: a[1], z: a[2] });
export function rotatePalm(p, tilt, roll) {
  const y = p[1] * Math.cos(tilt) + p[2] * Math.sin(tilt),
    z = -p[1] * Math.sin(tilt) + p[2] * Math.cos(tilt);
  return [
    p[0] * Math.cos(roll) - y * Math.sin(roll),
    p[0] * Math.sin(roll) + y * Math.cos(roll),
    z,
  ];
}
// Three fixed anatomical links. No stretch: an unreachable target is approached
// only to the real link limit and is not counted as a supported fingertip.
export function fingerIK(root, lengths, tip, distalDirection, bend) {
  const dir = unit(distalDirection),
    dGoal = sub(tip, mul(dir, lengths[2])),
    delta = sub(dGoal, root),
    d = norm(delta),
    axis = unit(delta);
  const span = clamp(
      d,
      Math.abs(lengths[0] - lengths[1]) + 1e-6,
      lengths[0] + lengths[1] - 1e-6,
    ),
    end = add(root, mul(axis, span));
  let up = unit(sub(bend, mul(axis, dot(bend, axis))));
  if (norm(up) < 0.5) up = [1, 0, 0];
  const x = (lengths[0] ** 2 - lengths[1] ** 2 + span ** 2) / (2 * span),
    h = Math.sqrt(Math.max(0, lengths[0] ** 2 - x * x));
  const middle = add(add(root, mul(axis, x)), mul(up, h)),
    tail = add(end, mul(dir, lengths[2]));
  return [root, middle, end, tail];
}
export function anatomicalHandPose(
  type,
  height,
  handedness = 1,
  elevation = 0,
) {
  const high = ["raised", "masse"].includes(type),
    closed = ["closed", "masse"].includes(type);
  const amount = clamp((height - 0.035) / 0.1, 0, 1),
    tilt = ((-1 + amount * 43) * Math.PI) / 180,
    roll = (amount * (high ? 64 : 43) * Math.PI) / 180;
  const theta = (elevation * Math.PI) / 180;
  const ring = (x, y, z = 0) => [
    x,
    height + y * Math.cos(theta) - z * Math.sin(theta),
    y * Math.sin(theta) + z * Math.cos(theta),
  ];
  const loopRadius = type === "closed" ? 0.028 : 0.0205,
    loopStart = ((type === "closed" ? -170 : -135) * Math.PI) / 180,
    loopAxial = closed ? amount * 0.035 : 0;
  const loopPoints = [];
  if (closed) {
    let a = loopStart;
    loopPoints.push(
      ring(loopRadius * Math.cos(a), loopRadius * Math.sin(a), loopAxial),
    );
    for (const length of handRigData.fingers.index.lengths) {
      a -= 2 * Math.asin(length / (2 * loopRadius));
      loopPoints.push(
        ring(loopRadius * Math.cos(a), loopRadius * Math.sin(a), loopAxial),
      );
    }
  }
  const indexRoot = closed ? loopPoints[0] : ring(-0.016, -0.007, -0.006);
  const wrist = sub(
    indexRoot,
    rotatePalm(handRigData.fingers.index.points[0], tilt, roll),
  );
  const fingers = [],
    names = ["index", "middle", "ring", "pinky", "thumb"];
  for (let i = 0; i < 4; i++) {
    const f = handRigData.fingers[names[i]],
      root = add(wrist, rotatePalm(f.points[0], tilt, roll));
    if (i === 0 && closed) {
      fingers.push(loopPoints);
    } else {
      const padHeight = high ? 0.001 : height > 0.045 ? 0.003 : 0.012;
      const total = f.lengths.reduce((s, v) => s + v, 0),
        drop = Math.max(0, root[1] - padHeight),
        spread = type === "masse" ? -1.1 - i * 0.14 : -0.05 - i * 0.14;
      const reach =
        Math.sqrt(Math.max(0.000001, total * total - drop * drop)) *
        (high ? 0.42 : 0.82);
      const tip = [
        root[0] + reach * Math.sin(spread),
        padHeight,
        root[2] + reach * Math.cos(spread),
      ];
      const down = clamp(drop / total, 0.12, 0.92);
      fingers.push(
        fingerIK(
          root,
          f.lengths,
          tip,
          high
            ? unit(sub(tip, root))
            : [
                Math.sin(spread) * Math.sqrt(1 - down * down),
                -down,
                Math.cos(spread) * Math.sqrt(1 - down * down),
              ],
          [0, 1, 0],
        ),
      );
    }
  }
  const thumb = handRigData.fingers.thumb,
    thumbRoot = add(wrist, rotatePalm(thumb.points[0], tilt, roll));
  fingers.push(
    fingerIK(
      thumbRoot,
      thumb.lengths,
      ring(0.004, -0.016, -0.002),
      [-0.3, Math.sin(theta) * 0.25, 1],
      [1, -0.8 * Math.cos(theta), -0.8 * Math.sin(theta)],
    ),
  );
  const palm = add(wrist, rotatePalm([-0.013, 0, 0.063], tilt, roll));
  const mirror = (p) => ({ x: p[0] * handedness, y: p[1], z: p[2] });
  return {
    palm: mirror(palm),
    wrist: mirror(wrist),
    fingers: fingers.map((f) => f.map(mirror)),
    handedness,
    tilt,
    roll,
    palmRotation: [
      -Math.sin(tilt / 2) * Math.cos(roll / 2),
      -Math.sin(tilt / 2) * Math.sin(roll / 2),
      Math.cos(tilt / 2) * Math.sin(roll / 2),
      Math.cos(tilt / 2) * Math.cos(roll / 2),
    ],
    channel: {
      origin: point(ring(0, 0, loopAxial)),
      axis: { x: 0, y: -Math.sin(theta), z: Math.cos(theta) },
    },
    source: handRigData.source,
  };
}

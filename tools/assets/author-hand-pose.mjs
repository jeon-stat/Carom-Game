// Offline pose authoring only; never imported by the game.
import { handRigData } from "../../src/handRigData.js";
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const add = (a, b) => a.map((v, i) => v + b[i]),
  sub = (a, b) => a.map((v, i) => v - b[i]),
  mul = (a, s) => a.map((v) => v * s);
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0),
  norm = (a) => Math.hypot(...a),
  unit = (a) => mul(a, 1 / (norm(a) || 1));
const point = (a) => ({ x: a[0], y: a[1], z: a[2] });
export function rotatePalm(p, tilt, roll, yaw = 0) {
  const y = p[1] * Math.cos(tilt) + p[2] * Math.sin(tilt),
    z = -p[1] * Math.sin(tilt) + p[2] * Math.cos(tilt);
  const x = p[0] * Math.cos(roll) - y * Math.sin(roll);
  return [
    x * Math.cos(yaw) + z * Math.sin(yaw),
    p[0] * Math.sin(roll) + y * Math.cos(roll),
    z * Math.cos(yaw) - x * Math.sin(yaw),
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
  options = {},
) {
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  // Raise the same metacarpals continuously; do not switch hand dimensions.
  const tall = smooth(0.12, 0.15, height) * smooth(55, 75, elevation);
  options = {
    ...options,
    wristRoll: (options.wristRoll || 0) - 0.2 * tall,
    fingerSpread: (options.fingerSpread || 0) - 0.1 * tall,
  };
  const amount = clamp((height - 0.035) / 0.1, 0, 1),
    highBlend = smooth(0.045, 0.085, height);
  const high = height > 0.055;
  const rail = options.rail || type === "rail";
  const masseBlend = smooth(45, 60, elevation),
    lowRail = options.frozen ? 1 - smooth(0.02, 0.045, height) : 0;
  const closure = rail
    ? 0
    : (1 - smooth(0.055, 0.08, height)) * (1 - smooth(12, 26, elevation));
  const closed = closure > 0;
  // Attached closed-bridge reference: heel down, wrist oblique to the shaft,
  // and the three supporting fingers tucked instead of extended forward.
  // Raise the metacarpal arch together with the index; downward distal links
  // keep the middle/ring PIP knuckles rounded instead of pulling them flat.
  // Authored/baked only; other grids and high/open poses keep their old shape.
  const referenceClosed =
    type === "closed" && !rail && !options.wristRoll
      ? (1 - smooth(0.052, 0.065, height)) * (1 - smooth(10, 20, elevation))
      : 0;
  const yaw = (referenceClosed * 15 * Math.PI) / 180;
  const tilt =
      (((-1 + amount * 43) * Math.PI) / 180) *
        (1 - lowRail) *
        (1 - referenceClosed) +
      (referenceClosed * 22 * Math.PI) / 180,
    roll =
      ((amount * (rail ? 43 : 43 + 21 * highBlend) * Math.PI) / 180) *
        (1 - lowRail) +
      (options.wristRoll || 0);
  const palmRoll =
    roll * (1 - referenceClosed) + (referenceClosed * -8 * Math.PI) / 180;
  const theta = (elevation * Math.PI) / 180;
  const ring = (x, y, z = 0) => [
    x,
    height + y * Math.cos(theta) - z * Math.sin(theta),
    y * Math.sin(theta) + z * Math.cos(theta),
  ];
  // Reference closed loop: index tip meets thumb below the shaft.
  // The old 28 mm loop stopped above the shaft with a 35 mm open gap.
  const loopRadius = 0.022 + 0.001 * referenceClosed - 0.0015 * masseBlend,
    loopStart =
      ((-170 - 45 * referenceClosed + 35 * masseBlend) * Math.PI) / 180,
    loopAxial = amount * 0.035 * Math.max(closure, masseBlend);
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
  // The reference index crosses the shaft obliquely, rather than forming a
  // flat ring standing vertically above an otherwise flat hand.
  if (closed && referenceClosed) {
    const crossed = loopPoints.map((p, j) =>
      add(p, [0, 0, [0, 0.009, 0.004, -0.002][j] * referenceClosed]),
    );
    for (let j = 1; j < 4; j++)
      loopPoints[j] = add(
        loopPoints[j - 1],
        mul(
          unit(sub(crossed[j], crossed[j - 1])),
          handRigData.fingers.index.lengths[j - 1],
        ),
      );
  }
  const openRoot = ring(-0.016, -0.007, -0.006)
      .map(
        (v, i) =>
          v * (1 - masseBlend) +
          (ring(
            loopRadius * Math.cos(loopStart),
            loopRadius * Math.sin(loopStart),
            loopAxial,
          )[i] +
            (i === 0 ? -0.008 : 0)) *
            masseBlend,
      )
      .map((v, i) => v * (1 - lowRail) + [-0.016, 0.016, -0.006][i] * lowRail),
    indexRoot = closed
      ? openRoot.map((v, i) => v * (1 - closure) + loopPoints[0][i] * closure)
      : openRoot;
  if (closed) {
    const delta = sub(indexRoot, loopPoints[0]);
    for (let i = 0; i < loopPoints.length; i++)
      loopPoints[i] = add(loopPoints[i], delta);
  }
  const wrist = sub(
    indexRoot,
    rotatePalm(handRigData.fingers.index.points[0], tilt, palmRoll, yaw),
  );
  const fingers = [],
    names = ["index", "middle", "ring", "pinky", "thumb"];
  for (let i = 0; i < 4; i++) {
    const f = handRigData.fingers[names[i]],
      root = add(wrist, rotatePalm(f.points[0], tilt, palmRoll, yaw));
    {
      const padHeight =
        (options.fingerFloors?.[i] || 0) +
        0.004 * (1 - highBlend) +
        0.001 * highBlend;
      const total = f.lengths.reduce((s, v) => s + v, 0),
        drop = Math.max(0, root[1] - padHeight),
        spread =
          -0.05 - i * 0.14 - masseBlend * 1.05 + (i > 0 ? 0.32 * referenceClosed : 0) + (options.fingerSpread || 0);
      const reach =
        Math.sqrt(Math.max(0.000001, total * total - drop * drop)) *
        ((0.82 - 0.4 * highBlend) * (1 - referenceClosed) +
          (0.4 + i * 0.015) * referenceClosed) *
        (options.frozen && i === 0 ? 0.72 : 1);
      const tip = [
        root[0] + reach * Math.sin(spread),
        padHeight,
        root[2] + reach * Math.cos(spread),
      ];
      const down = clamp(drop / total, 0.12, 0.92);
      const openFinger = fingerIK(
        root,
        f.lengths,
        tip,
        unit(
          add(
            mul([0, -0.94, -0.34], i > 0 ? referenceClosed : 0),
            mul(
              add(
                mul(
                  [
                    Math.sin(spread) * Math.sqrt(1 - down * down),
                    -down,
                    Math.cos(spread) * Math.sqrt(1 - down * down),
                  ],
                  1 - highBlend,
                ),
                mul(unit(sub(tip, root)), highBlend),
              ),
              i > 0 ? 1 - referenceClosed : 1,
            ),
          ),
        ),
        [0, 1, 0],
      );
      if (i === 0 && closed) {
        // Blend link directions, never endpoint coordinates (no bone stretching).
        const f = [root];
        for (let j = 0; j < 3; j++) {
          const a = unit(sub(openFinger[j + 1], openFinger[j])),
            b = unit(sub(loopPoints[j + 1], loopPoints[j]));
          const direction = unit(add(mul(a, 1 - closure), mul(b, closure)));
          f.push(
            add(f[j], mul(direction, handRigData.fingers.index.lengths[j])),
          );
        }
        fingers.push(f);
      } else fingers.push(openFinger);
    }
  }
  const thumb = handRigData.fingers.thumb,
    thumbRoot = add(wrist, rotatePalm(thumb.points[0], tilt, palmRoll, yaw));
  fingers.push(
    fingerIK(
      thumbRoot,
      thumb.lengths,
      ring(0.004, rail ? -0.01 : -0.0085 - 0.0075 * closure, -0.002).map(
        (v, i) => {
          const meeting =
            closed && !rail
              ? loopPoints[3][i] +
                [
                  0.002 * referenceClosed,
                  -0.006 + 0.003 * referenceClosed,
                  -0.004 + 0.001 * referenceClosed,
                ][i]
              : v;
          const target =
            v * (1 - closure * (1 - masseBlend)) +
            meeting * closure * (1 - masseBlend);
          return target * (1 - lowRail) + [0.014, 0.01, -0.005][i] * lowRail;
        },
      ),
      [-0.3, Math.sin(theta) * 0.25, 1],
      [1, -0.8 * Math.cos(theta), -0.8 * Math.sin(theta)],
    ),
  );
  const palm = add(wrist, rotatePalm([-0.013, 0, 0.063], tilt, palmRoll, yaw));
  const baseQ = [
    -Math.sin(tilt / 2) * Math.cos(palmRoll / 2),
    -Math.sin(tilt / 2) * Math.sin(palmRoll / 2),
    Math.cos(tilt / 2) * Math.sin(palmRoll / 2),
    Math.cos(tilt / 2) * Math.cos(palmRoll / 2),
  ];
  const cy = Math.cos(yaw / 2),
    sy = Math.sin(yaw / 2);
  const palmQ = [
    cy * baseQ[0] + sy * baseQ[2],
    cy * baseQ[1] + sy * baseQ[3],
    cy * baseQ[2] - sy * baseQ[0],
    cy * baseQ[3] - sy * baseQ[1],
  ];
  const mirror = (p) => ({ x: p[0] * handedness, y: p[1], z: p[2] });
  return {
    palm: mirror(palm),
    wrist: mirror(wrist),
    fingers: fingers.map((f) => f.map(mirror)),
    handedness,
    closure,
    high,
    highBlend,
    tilt,
    roll: palmRoll,
    palmRotation: palmQ,
    channel: {
      origin: point(ring(0, 0, loopAxial)),
      axis: { x: 0, y: -Math.sin(theta), z: Math.cos(theta) },
    },
    source: handRigData.source,
  };
}

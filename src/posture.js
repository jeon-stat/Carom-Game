import { bridgeContext } from "./bridgeContext.js";
import { solveBridgeElbow } from "./armGeometry.js";
import { skinClearsBalls } from "./handSkinCollision.js";
import { anatomicalHandPose } from "./anatomicalPose.js";
import { createAimFrame, eyeFitsBody } from "./firstPersonRig.js";
import { clamp } from "./shotGeometry.js";

export const bridgeNames = {
  open: "일반 · 오픈",
  closed: "일반 · 클로즈드",
  rail: "쿠션",
  raised: "높은",
  compact: "근접",
  masse: "맛세이",
};
export const add = (a, b) => ({
  x: a.x + b.x,
  y: (a.y || 0) + (b.y || 0),
  z: a.z + b.z,
});
export const mul = (a, k) => ({ x: a.x * k, y: (a.y || 0) * k, z: a.z * k });
export const distance = (a, b) =>
  Math.hypot(a.x - b.x, (a.y || 0) - (b.y || 0), a.z - b.z);
export const rightOf = (d) => ({ x: -d.z, y: 0, z: d.x });
export const axisOf = (d, e) => ({
  x: d.x * Math.cos((e * Math.PI) / 180),
  y: -Math.sin((e * Math.PI) / 180),
  z: d.z * Math.cos((e * Math.PI) / 180),
});
export function onTable(p, table, margin = 0) {
  return (
    Math.abs(p.x) < table.length / 2 + margin &&
    Math.abs(p.z) < table.width / 2 + margin
  );
}
export function surfaceHeight(p, table) {
  if (onTable(p, table)) return 0;
  if (onTable(p, table, table.railWidth)) return table.cushionHeight;
  return null;
}

// A shared articulated pose supplies both rendered geometry and collision volumes.
// Coordinates: +z toward the ball, +x player's right, +y above the support.
export function handPose(
  type,
  height,
  handedness = 1,
  elevation = 0,
  options = {},
) {
  return anatomicalHandPose(type, height, handedness, elevation, options);
}

export function handVolumes(pose) {
  const result = [
    { a: pose.palm, b: pose.palm, r: 0.034, flat: true },
    { a: pose.wrist, b: pose.palm, r: 0.025, flat: true },
  ];
  for (const finger of pose.fingers)
    result.push({ a: pose.palm, b: finger[0], r: 0.014, web: true });
  for (const finger of pose.fingers)
    for (let i = 0; i < 3; i++)
      result.push({
        a: finger[i],
        b: finger[i + 1],
        r: 0.009,
        tip: i === 2,
      });
  return result;
}
export function localToWorld(p, anchor, d) {
  const r = rightOf(d);
  return {
    x: anchor.x + r.x * p.x + d.x * p.z,
    y: anchor.y + p.y,
    z: anchor.z + r.z * p.x + d.z * p.z,
  };
}
export function pointSegmentDistance(p, a, b) {
  const v = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z },
    q = { x: p.x - a.x, y: p.y - a.y, z: p.z - a.z };
  const t = clamp(
    (q.x * v.x + q.y * v.y + q.z * v.z) /
      (v.x * v.x + v.y * v.y + v.z * v.z || 1),
    0,
    1,
  );
  return distance(p, add(a, mul(v, t)));
}
function orientPalm(v, pose, inverse = false) {
  const h = pose.handedness || 1,
    p = [v[0] * h, v[1], v[2]],
    q = pose.palmRotation,
    sign = inverse ? -1 : 1;
  const a = [q[0] * sign, q[1] * sign, q[2] * sign],
    cross = (u, v) => [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    ],
    c = cross(a, p),
    d = cross(a, c),
    r = p.map((x, i) => x + 2 * (q[3] * c[i] + d[i]));
  return [r[0] * h, r[1], r[2]];
}
export function handClear(candidate, balls, d, table) {
  const volumes = handVolumes(candidate.pose);
  const right = rightOf(d);
  for (const [center, radii] of [
    [candidate.pose.palm, [0.043, 0.018, 0.05]],
    [candidate.pose.wrist, [0.026, 0.013, 0.028]],
  ]) {
    for (const ball of balls) {
      const dx = ball.position.x - candidate.anchor.x,
        dz = ball.position.z - candidate.anchor.z;
      const p = [
        dx * right.x + dz * right.z - center.x,
        ball.radius - candidate.anchor.y - center.y,
        dx * d.x + dz * d.z - center.z,
      ];
      if (
        ellipsoidDistance(orientPalm(p, candidate.pose, true), radii) <
        ball.radius + 0.002
      )
        return false;
    }
  }
  for (const [center, rx, rz] of [
    [candidate.pose.palm, 0.029, 0.035],
    [candidate.pose.wrist, 0.02, 0.022],
  ]) {
    for (const sample of [
      [-rx, 0, 0],
      [rx, 0, 0],
      [0, -0.01, 0],
      [0, 0, -rz],
      [0, 0, rz],
    ]) {
      const q = orientPalm(sample, candidate.pose),
        p = localToWorld(
          { x: center.x + q[0], y: center.y + q[1], z: center.z + q[2] },
          candidate.anchor,
          d,
        ),
        floor = surfaceHeight(p, table);
      if (floor !== null && p.y < floor - 0.003) return false;
    }
  }
  for (const v of volumes) {
    const a = localToWorld(v.a, candidate.anchor, d),
      b = localToWorld(v.b, candidate.anchor, d);
    for (const ball of v.flat ? [] : balls) {
      if (
        pointSegmentDistance({ ...ball.position, y: ball.radius }, a, b) <
        ball.radius + v.r + 0.002
      )
        return false;
    }
    for (const [endpoint, p] of [a, b].entries()) {
      const support = surfaceHeight(p, table);
      if (
        support !== null &&
        p.y - (v.flat ? 0.018 : v.tip && endpoint === 1 ? 0.001 : v.r) <
          support - 0.002
      )
        return false;
    }
  }
  // At least two finger tips must actually be supported; no floating bridge.
  return (
    candidate.pose.fingers.filter((f) => {
      const p = localToWorld(f[3], candidate.anchor, d),
        h = surfaceHeight(p, table);
      return (
        h !== null &&
        (candidate.pose.high
          ? Math.abs(p.y - 0.001 - h) < 0.003
          : Math.abs(p.y - 0.008 - h) < 0.008)
      );
    }).length >= 2
  );
}

export function ellipsoidDistance(p, radii) {
  if (p.reduce((s, x, i) => s + (x / radii[i]) ** 2, 0) <= 1) return 0;
  let lo = 0,
    hi = 1;
  const value = (t) =>
    p.reduce((s, x, i) => s + ((radii[i] * x) / (t + radii[i] ** 2)) ** 2, 0);
  while (value(hi) > 1) hi *= 2;
  for (let i = 0; i < 36; i++) {
    const mid = (lo + hi) / 2;
    if (value(mid) > 1) lo = mid;
    else hi = mid;
  }
  const lambda = (lo + hi) / 2;
  return Math.hypot(
    ...p.map((x, i) => x - (radii[i] ** 2 * x) / (lambda + radii[i] ** 2)),
  );
}

// Ground perimeter parameterization avoids corner shortcuts through the table.
export function perimeterPoint(t, table, clearance) {
  const l = table.length + 2 * (table.railWidth + clearance),
    w = table.width + 2 * (table.railWidth + clearance),
    total = 2 * (l + w);
  let s = ((t % total) + total) % total;
  if (s < l) return { x: -l / 2 + s, y: -table.height, z: -w / 2 };
  s -= l;
  if (s < w) return { x: l / 2, y: -table.height, z: -w / 2 + s };
  s -= w;
  if (s < l) return { x: l / 2 - s, y: -table.height, z: w / 2 };
  s -= l;
  return { x: -l / 2, y: -table.height, z: w / 2 - s };
}
export function perimeterCoordinate(p, table, clearance) {
  const l = table.length + 2 * (table.railWidth + clearance),
    w = table.width + 2 * (table.railWidth + clearance);
  const options = [
    { t: clamp(p.x + l / 2, 0, l), d: Math.abs(p.z + w / 2) },
    { t: l + clamp(p.z + w / 2, 0, w), d: Math.abs(p.x - l / 2) },
    { t: l + w + clamp(l / 2 - p.x, 0, l), d: Math.abs(p.z - w / 2) },
    { t: 2 * l + w + clamp(w / 2 - p.z, 0, w), d: Math.abs(p.x + l / 2) },
  ];
  return options.sort((a, b) => a.d - b.d)[0].t;
}
export function moveAlongPerimeter(from, to, step, table, clearance) {
  const total =
    2 * (table.length + table.width + 4 * (table.railWidth + clearance));
  const delta = ((to - from + total * 1.5) % total) - total / 2;
  return from + clamp(delta, -step, step);
}

function fitBody(
  bridge,
  contact,
  axis,
  d,
  handedness,
  table,
  human,
  cue,
  fixedFeet,
) {
  const r = rightOf(d),
    candidates = [];
  for (const gripDistance of human.gripDistances) {
    if (gripDistance < human.gripMinimum || gripDistance > human.gripMaximum)
      continue;
    const grip = add(contact, mul(axis, -gripDistance));
    // Start near the grip, then search the real floor perimeter on either side.
    const ideal = add(grip, mul(r, -handedness * human.stanceLateralOffset));
    const t = perimeterCoordinate(ideal, table, human.footClearance);
    for (const shift of fixedFeet ? [0] : human.stanceOffsets) {
      const feet = fixedFeet
        ? { ...fixedFeet }
        : perimeterPoint(t + shift, table, human.footClearance);
      if (onTable(feet, table, table.railWidth + human.bodyRadius)) continue;
      const towardBridge = {
        x: bridge.wrist.x - feet.x,
        y: 0,
        z: bridge.wrist.z - feet.z,
      };
      const length = Math.hypot(towardBridge.x, towardBridge.z) || 1;
      for (const leanDirection of [d, mul(towardBridge, 1 / length)])
        for (const lean of human.leanSteps.filter(
          (v) => v <= human.maximumLean,
        )) {
          const shoulderY = clamp(
            human.normalShoulderAboveCloth +
              bridge.height * 0.9 +
              Math.sin((bridge.elevation * Math.PI) / 180) * 0.54,
            human.normalShoulderAboveCloth,
            human.shoulderHeight - table.height,
          );
          const shoulders = add(add(feet, mul(leanDirection, lean)), {
            x: 0,
            y: table.height + shoulderY,
            z: 0,
          });
          const bridgeShoulder = add(
            shoulders,
            mul(r, (-handedness * human.shoulderWidth) / 2),
          );
          const gripShoulder = add(
            shoulders,
            mul(r, (handedness * human.shoulderWidth) / 2),
          );
          const reach = distance(bridge.wrist, bridgeShoulder),
            gripReach = distance(grip, gripShoulder);
          if (
            reach > human.armReach ||
            gripReach > human.armReach ||
            gripReach < human.minimumArmReach
          )
            continue;
          const eye = bridge.frame.eye;
          if (!eyeFitsBody(eye, shoulders, feet, human, table)) continue;
          if (
            pointSegmentDistance(
              eye,
              add(contact, mul(axis, 0.1)),
              add(contact, mul(axis, -1.75)),
            ) <
            human.headRadius + 0.015
          )
            continue;
          const score =
            Math.abs(reach - 0.55) +
            Math.abs(gripReach - 0.43) +
            lean * 0.3 +
            Math.abs(shift) * 0.3 +
            Math.abs(gripDistance - 1.12) * 0.2;
          candidates.push({
            feet,
            pelvis: { ...feet, y: human.hipHeight - table.height },
            perimeter: fixedFeet
              ? perimeterCoordinate(feet, table, human.footClearance)
              : t + shift,
            shoulders,
            bridgeShoulder,
            gripShoulder,
            grip,
            gripDistance,
            eye,
            reach,
            gripReach,
            lean,
            score,
          });
        }
    }
  }
  let best = null;
  // Arm penalties are nonnegative: this bound skips only bodies that cannot
  // beat the best complete feasible stance. The result is the same exhaustive minimum.
  for (const body of candidates
    .sort((a, b) => a.score - b.score)
    .slice(0, 64)) {
    if (best && body.score >= best.score) break;
    const arm = solveBridgeElbow(
      bridge.wrist,
      body.bridgeShoulder,
      d,
      table,
      contact,
      axis,
      cue,
      human,
      bridge.frame,
    );
    if (!arm) continue;
    const score = body.score + arm.score * 2;
    if (!best || score < best.score)
      best = {
        ...body,
        elbow: arm.elbow,
        forearmClearance: arm.clearance,
        score,
      };
  }
  return best;
}

export function solvePosture({
  ball,
  balls,
  direction,
  tip,
  elevation,
  profile,
  human,
  handedness = 1,
  previousType = null,
  style = "auto",
  fixedFeet = null,
}) {
  const tipFrame = createAimFrame(
      ball,
      direction,
      tip,
      elevation,
      profile,
      human,
    ),
    contact = tipFrame.origin,
    axis = tipFrame.axis,
    candidates = [];
  direction = tipFrame.direction;
  for (const length of human.bridgeLengths) {
    const support = add(contact, mul(axis, -length));
    const ground = surfaceHeight(support, profile.table);
    if (ground === null) continue;
    const height = support.y - ground;
    let type =
      elevation >= human.masseThreshold
        ? "masse"
        : ground > 0
          ? "rail"
          : height > human.raisedBridgeHeight
            ? "raised"
            : length < human.compactBridgeLength
              ? "compact"
              : "closed";
    if (
      height <
        (ground > 0
          ? profile.cue.shaftRadius + 0.0015
          : human.minimumBridgeHeight) ||
      height > human.maximumBridgeHeight ||
      (type === "masse" && height < 0.045)
    )
      continue;
    if (type === "masse" && length > 0.16) continue;
    const anchor = { x: support.x, y: ground, z: support.z };
    const context = bridgeContext(
      ball,
      balls,
      support,
      direction,
      height,
      elevation,
      profile.table,
    );
    const variants =
      context.obstacles.length || context.corner || context.elevated
        ? [
            [0, 0],
            [0.2, 0.1],
            [-0.2, -0.1],
            [0, -0.35],
            [0, 0.35],
          ]
        : [[0, 0]];
    for (const [wristRoll, fingerSpread] of variants) {
      const options = { ...context, wristRoll, fingerSpread };
      let pose = handPose(type, height, handedness, elevation, options);
      // A rail boundary can place individual supporting fingers on different surfaces.
      for (let pass = 0; pass < 2; pass++) {
        options.fingerFloors = pose.fingers.map((f) => {
          const p = localToWorld(f[3], anchor, direction),
            floor = surfaceHeight(p, profile.table);
          return floor === null ? 0 : floor - ground;
        });
        pose = handPose(type, height, handedness, elevation, options);
      }
      const candidate = {
        type,
        kind: context.kind,
        context,
        reason: context.reason,
        frame: tipFrame,
        table: profile.table,
        length,
        anchor,
        height,
        pose,
        support: localToWorld(pose.channel.origin, anchor, direction),
        elevation,
        contact,
        axis,
      };
      if (
        !handClear(candidate, balls, direction, profile.table) ||
        !skinClearsBalls(
          candidate,
          balls,
          direction,
          profile.cue,
          profile.table,
        )
      )
        continue;
      candidate.wrist = localToWorld(pose.wrist, anchor, direction);
      const body = fitBody(
        candidate,
        contact,
        axis,
        direction,
        handedness,
        profile.table,
        human,
        profile.cue,
        fixedFeet,
      );
      if (!body) continue;
      candidate.body = body;
      candidate.score =
        body.score +
        Math.abs(length - 0.2) * 2 +
        (type === previousType ? -0.07 : 0) +
        (type === "compact" ? 0.12 : 0) +
        Math.abs(wristRoll) * 10 +
        Math.abs(fingerSpread) * 10;
      candidate.wristRoll = wristRoll;
      candidates.push(candidate);
    }
  }
  candidates.sort((a, b) => a.score - b.score);
  const selected = candidates[0] || null;
  return {
    blocked: !selected,
    reason: selected
      ? ""
      : "손을 지지하고 양팔로 큐를 잡을 수 있는 자세가 없습니다.",
    bridge: selected,
    candidates,
    contact: tipFrame.contact,
    cueOrigin: contact,
    frame: tipFrame,
    elevation,
    axis,
  };
}

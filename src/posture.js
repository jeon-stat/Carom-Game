import { clamp, contactPoint } from "./shotGeometry.js";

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
export function handPose(type, height, handedness = 1, elevation = 0) {
  const raised = type === "raised" || type === "masse";
  const palmY = raised ? clamp(height - 0.032, 0.032, 0.12) : 0.017;
  const mirror = handedness; // RH player uses a left bridge hand.
  const palm = { x: -0.04 * mirror, y: palmY, z: -0.047 };
  const fingers = [];
  const lengths = [0.075, 0.087, 0.082, 0.064];
  for (let i = 0; i < 4; i++) {
    const x = (-0.008 - i * 0.022) * mirror,
      spread = (i - 1) * -0.012 * mirror;
    const base = { x, y: palmY + 0.003, z: -0.019 - i * 0.005 };
    let joints = [
      base,
      { x: x + spread * 0.4, y: raised ? palmY * 0.86 : 0.012, z: 0.018 },
      {
        x: x + spread * 0.8,
        y: raised ? 0.024 : 0.009,
        z: 0.018 + lengths[i] * 0.45,
      },
      { x: x + spread, y: 0.009, z: 0.018 + lengths[i] * 0.68 },
    ];
    if (i === 0 && (type === "closed" || type === "masse")) {
      joints = [
        base,
        { x: -0.01 * mirror, y: height + 0.018, z: -0.005 },
        { x: 0.013 * mirror, y: height + 0.014, z: 0.005 },
        { x: 0.017 * mirror, y: height - 0.002, z: 0.009 },
      ];
    }
    if (type === "masse" && i > 0) {
      joints = [
        base,
        { x: x - 0.018 * mirror, y: palmY * 0.75, z: -0.002 },
        { x: x - 0.03 * mirror, y: 0.028, z: 0.005 },
        { x: x - 0.041 * mirror, y: 0.009, z: 0.008 },
      ];
    }
    fingers.push(joints);
  }
  fingers.push([
    { x: -0.013 * mirror, y: palmY, z: -0.06 },
    { x: 0.012 * mirror, y: palmY + 0.01, z: -0.035 },
    { x: 0.014 * mirror, y: height - 0.012, z: -0.012 },
    { x: 0.004 * mirror, y: height - 0.013, z: 0.005 },
  ]);
  const slope = Math.tan((elevation * Math.PI) / 180);
  for (let j = 1; j < 4; j++)
    if (type === "closed" || type === "masse")
      fingers[0][j].y -= fingers[0][j].z * slope;
  for (let j = 2; j < 4; j++) fingers[4][j].y -= fingers[4][j].z * slope;
  return {
    palm,
    fingers,
    wrist: { x: -0.043 * mirror, y: palmY - 0.001, z: -0.105 },
  };
}
export function handVolumes(pose) {
  const result = [
    { a: pose.palm, b: pose.palm, r: 0.034, flat: true },
    { a: pose.wrist, b: pose.palm, r: 0.025, flat: true },
  ];
  for (const finger of pose.fingers)
    for (let i = 0; i < 3; i++)
      result.push({
        a: finger[i],
        b: finger[i + 1],
        r: i === 0 ? 0.009 : 0.007,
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
function handClear(candidate, balls, d, table) {
  const volumes = handVolumes(candidate.pose);
  const right = rightOf(d);
  for (const [center, radii] of [
    [candidate.pose.palm, [0.036, 0.014, 0.044]],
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
      if (ellipsoidDistance(p, radii) < ball.radius + 0.002) return false;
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
    for (const p of [a, b]) {
      const support = surfaceHeight(p, table);
      if (support !== null && p.y - (v.flat ? 0.012 : v.r) < support - 0.002)
        return false;
    }
  }
  // At least two finger tips must actually be supported; no floating bridge.
  return (
    candidate.pose.fingers.filter((f) => {
      const p = localToWorld(f[3], candidate.anchor, d),
        h = surfaceHeight(p, table);
      return h !== null && Math.abs(p.y - 0.009 - h) < 0.008;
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

function fitBody(bridge, contact, axis, d, handedness, table, human) {
  const r = rightOf(d),
    candidates = [];
  for (const gripDistance of human.gripDistances) {
    if (gripDistance < human.gripMinimum || gripDistance > human.gripMaximum)
      continue;
    const grip = add(contact, mul(axis, -gripDistance));
    // Start near the grip, then search the real floor perimeter on either side.
    const ideal = add(grip, mul(r, -handedness * human.stanceLateralOffset));
    const t = perimeterCoordinate(ideal, table, human.footClearance);
    for (const shift of human.stanceOffsets) {
      const feet = perimeterPoint(t + shift, table, human.footClearance);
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
          const eye = add(
            add(shoulders, mul(d, human.headForward)),
            mul(
              r,
              handedness *
                (human.shoulderWidth * 0.34 +
                  Math.sin((bridge.elevation * Math.PI) / 180) *
                    human.highAngleEyeLateral),
            ),
          );
          eye.y += human.eyeAboveShoulder;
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
            perimeter: t + shift,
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
  return candidates.sort((a, b) => a.score - b.score)[0] || null;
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
}) {
  const contact = contactPoint(ball, direction, tip, elevation),
    axis = axisOf(direction, elevation),
    candidates = [];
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
              : style === "closed"
                ? "closed"
                : "open";
    if (
      height < human.minimumBridgeHeight ||
      height > human.maximumBridgeHeight ||
      (type === "masse" && height < 0.045)
    )
      continue;
    if (type === "masse" && length > 0.16) continue;
    const anchor = { x: support.x, y: ground, z: support.z };
    const pose = handPose(type, height, handedness, elevation);
    const candidate = {
      type,
      length,
      anchor,
      height,
      pose,
      support,
      elevation,
      contact,
      axis,
    };
    if (!handClear(candidate, balls, direction, profile.table)) continue;
    candidate.wrist = localToWorld(pose.wrist, anchor, direction);
    const body = fitBody(
      candidate,
      contact,
      axis,
      direction,
      handedness,
      profile.table,
      human,
    );
    if (!body) continue;
    candidate.body = body;
    candidate.score =
      body.score +
      Math.abs(length - 0.2) * 2 +
      (type === previousType ? -0.07 : 0) +
      (type === "compact" ? 0.12 : 0);
    candidates.push(candidate);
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
    contact,
    elevation,
    axis,
  };
}

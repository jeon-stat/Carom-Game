import {railSurfaceHeight} from "./tableGeometry.js";
import { fitVirtualBody, bodyView, compareMovingBodies } from "./bodyPosture.js";
import { bridgeContext } from "./bridgeContext.js";
import { skinClearsBalls } from "./handSkinCollision.js";
import { anatomicalHandPose } from "./anatomicalPose.js";
import { createAimFrame } from "./firstPersonRig.js";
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
export { axisOf } from "./cueAxis.js";
export function onTable(p, table, margin = 0) {
  return (
    Math.abs(p.x) < table.length / 2 + margin &&
    Math.abs(p.z) < table.width / 2 + margin
  );
}
export function surfaceHeight(p,table){return railSurfaceHeight(p,table);}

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
        ellipsoidDistance(orientPalm(p, candidate.pose, true), radii) < 0.000001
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
        ball.radius - v.r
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
  previousBody,
  followCueHeight,
  reuseOnly,
  aimMovement,
) {
  const r = rightOf(d);
  let best = null;
  bridge.palmWorld = localToWorld(bridge.pose.palm, bridge.anchor, d);
  bridge.bodyRejections = {};
  for (const gripDistance of reuseOnly ? [previousBody?.gripDistance,
    previousBody?.gripDistance-.006,previousBody?.gripDistance+.006] : human.gripDistances) {
    if (!Number.isFinite(gripDistance)) continue;
    if (gripDistance < human.gripMinimum || gripDistance > human.gripMaximum)
      continue;
    const grip = add(contact, mul(axis, -gripDistance)),
      ideal = add(grip, mul(r, -handedness * human.stanceLateralOffset)),
      t = perimeterCoordinate(ideal, table, human.footClearance);
    for (const shift of fixedFeet ? [0] : human.stanceOffsets) {
      const feet = fixedFeet
        ? { ...fixedFeet }
        : perimeterPoint(t + shift, table, human.footClearance);
      const result = fitVirtualBody(
        feet,
        bridge,
        grip,
        d,
        handedness,
        table,
        human,
        contact,
        axis,
        previousBody,
        followCueHeight,
        reuseOnly,
        aimMovement,
      );
      for (const [reason, count] of Object.entries(
        result.rejected || { [result.reason]: 1 },
      ))
        bridge.bodyRejections[reason] =
          (bridge.bodyRejections[reason] || 0) + count;
      if (!result.body) continue;
      if(reuseOnly)return {...result.body,gripDistance,
        perimeter:fixedFeet ? perimeterCoordinate(feet,table,human.footClearance) : t+shift};
      const score =
        result.body.score +
        Math.abs(shift) * 0.15 +
        Math.abs(gripDistance - 1.12) * 0.2;
      if (!best || (aimMovement
        ? compareMovingBodies(result.body, best, score - best.score) < 0
        : (result.body.viewComfort && !best.viewComfort) ||
          (result.body.viewComfort === best.viewComfort && ((result.body.alignedAim && !best.alignedAim) ||
          (result.body.alignedAim === best.alignedAim && score < best.score)))))
        best = {
          ...result.body,
          gripDistance,
          perimeter: fixedFeet
            ? perimeterCoordinate(feet, table, human.footClearance)
            : t + shift,
          score,
        };
    }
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
  validateSkin = true,
  previousBody = null,
  followCueHeight = false,
  reuseBridgeLength = null,
  aimMovement = null,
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
    candidates = [],
    rejections = { hand: 0, arm: 0, neck: 0, head: 0, wrist: 0 };
  direction = tipFrame.direction;
  for (const length of Number.isFinite(reuseBridgeLength) ? [reuseBridgeLength] : human.bridgeLengths) {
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
    // Near a corner on cloth, first try the ordinary hand geometry. Keep the
    // corner-shaped fallback only when the regular support cannot clear it.
    const cornerVariants = context.corner && !context.rail ? [false, true] : [context.corner];
    for (const cornerVariant of cornerVariants) {
      const wristRoll = 0, fingerSpread = 0;
      const options = { ...context, corner: cornerVariant, wristRoll, fingerSpread };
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
        context: { ...context, corner: cornerVariant },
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
        (validateSkin &&
          !skinClearsBalls(
            candidate,
            balls,
            direction,
            profile.cue,
            profile.table,
          ))
      ) {
        rejections.hand++;
        continue;
      }
      if (!validateSkin) candidate.skinFollowLimit = Infinity;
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
        previousBody,
        followCueHeight,
        Number.isFinite(reuseBridgeLength),
        aimMovement,
      );
      if (!body) {
        for (const [key, n] of Object.entries(candidate.bodyRejections || {}))
          rejections[key] = (rejections[key] || 0) + n;
        continue;
      }
      candidate.body = body;
      candidate.score =
        body.score +
        Math.abs(length - 0.2) * 2 +
        (type === previousType ? -0.07 : 0) +
        (type === "compact" ? 0.12 : 0) +
        (cornerVariant && !context.rail ? 0.08 : 0) +
        Math.abs(wristRoll) * 10 +
        Math.abs(fingerSpread) * 10;
      candidate.wristRoll = wristRoll;
      candidates.push(candidate);
    }
  }
  candidates.sort((a, b) => a.score - b.score);
  const selected = candidates[0] || null;
  const blockedConstraint = selected
    ? null
    : Object.entries(rejections).sort((a, b) => b[1] - a[1])[0][0];
  const explanations = {
    hand: "손이 공·쿠션을 피하면서 지지면에 놓일 수 없습니다.",
    arm: "현재 발 위치에서 브리지·그립 팔이 닿지 않습니다.",
    neck: "목 회전·머리 높이 범위를 벗어납니다.",
    head: "가상 머리와 큐가 충돌합니다.",
    wrist: "손목 방향의 허용 범위를 벗어납니다.",
    "feet-inside-frame": "발이 당구대 내부에 있습니다.",
  };
  return {
    blocked: !selected,
    rejections,
    blockedConstraint,
    reason: selected
      ? ""
      : explanations[blockedConstraint] ||
        "손을 지지하고 양팔로 큐를 잡을 수 있는 자세가 없습니다.",
    bridge: selected,
    candidates,
    contact: tipFrame.contact,
    cueOrigin: contact,
    frame: selected ? bodyView(tipFrame, selected.body) : tipFrame,
    elevation,
    axis,
  };
}

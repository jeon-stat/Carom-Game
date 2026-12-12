import {railBreaks,railEndWidth,railSurfaceHeight} from "./tableGeometry.js";
import { bodyView, compareMovingBodies } from "./bodyPosture.js";
import { skinClearsBalls } from "./handSkinCollision.js";
import { aimDirection, createAimFrame } from "./firstPersonRig.js";
import { clamp, contactPoint, cueTipFrame } from "./shotGeometry.js";
import {
  axisOf,
  add,
  mul,
  distance,
  solvePosture,
  onTable,
} from "./posture.js";

function strokeAngleFactor(elevation, human) {
  const ordinaryFactor = Math.max(human.minimumStrengthAngleFactor, Math.cos(elevation * Math.PI / 180));
  const start = human.downwardStrokeStartElevation;
  const full = human.downwardStrokeFullElevation;
  if (!(full > start)) return ordinaryFactor;
  const blend = clamp((elevation - start) / (full - start), 0, 1);
  // In a steep downward stroke the player can accelerate along the shaft.
  // The physical strike still resolves that speed into its own components.
  return ordinaryFactor + (1 - ordinaryFactor) * blend * blend * (3 - 2 * blend);
}

// Radius of the union of every tapered cue position in a stroke. s is measured
// backward from contact. The furthest-forward position puts the fattest section
// at each s. Thus this bounds the entire sweep, not just a sampled tip ray.
export function sweepRadius(s, follow, profile) {
  return (
    profile.cue.shaftRadius +
    (profile.cue.buttRadius - profile.cue.shaftRadius) *
      clamp((s + follow) / profile.cue.length, 0, 1)
  );
}
export function cueSweepClear(
  contact,
  axis,
  balls,
  cueBallId,
  profile,
  back,
  follow = 0,
) {
  const reverse = mul(axis, -1),
    end = profile.cue.length + back,
    start = -follow;
  const radius = (s) => sweepRadius(s, follow, profile);
  const at = (s) => add(contact, mul(reverse, s));
  const points = [start, end];
  for (const [key, half] of [
    ["x", profile.table.length / 2],
    ["z", profile.table.width / 2],
  ]) {
    if (Math.abs(reverse[key]) < 1e-10) continue;
    const outer=key==="x"?railEndWidth(profile.table):profile.table.railWidth;
    for (const extent of railBreaks(profile.table).filter(d=>d<=outer).map(d=>half+d).concat(half+outer-.004,half+outer))
      for (const side of [-1, 1]) {
        const s = (side * extent - contact[key]) / reverse[key];
        if (s > start && s < end) points.push(s);
      }
  }
  // Miter roofs use max(outside-x,outside-z); split where that choice changes.
  for(const sx of [-1,1])for(const sz of [-1,1]){
    const den=sx*reverse.x-sz*reverse.z;
    if(Math.abs(den)<1e-10)continue;
    const s=(profile.table.length/2-profile.table.width/2-sx*contact.x+sz*contact.z)/den;
    if(s>start && s<end)points.push(s);
  }
  points.sort((a, b) => a - b);
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i],
      b = points[i + 1],
      mid = at((a + b) / 2);
    const rail =
      !onTable(mid, profile.table) &&
      onTable(mid, profile.table, profile.table.railWidth);
    const cloth = onTable(mid, profile.table);
    if (!rail && !cloth) continue;
    const floorA=rail ? railSurfaceHeight(at(a),profile.table) : 0;
    const floorB=rail ? railSurfaceHeight(at(b),profile.table) : 0;
    if (Math.min(at(a).y-radius(a)-(floorA ?? 0),at(b).y-radius(b)-(floorB ?? 0)) < 0.001)
      return {
        clear: false,
        reason: rail
          ? "큐가 쿠션·프레임을 통과합니다."
          : "팔로우스루에서 큐가 천에 닿습니다.",
        kind: rail ? "rail" : "cloth",
      };
  }
  const slope =
    (profile.cue.buttRadius - profile.cue.shaftRadius) / profile.cue.length;
  for (const ball of balls) {
    if (ball.id === cueBallId) continue;
    if (
      follow > 0 &&
      (ball.position.x - contact.x) * reverse.x +
        (ball.radius - contact.y) * reverse.y +
        (ball.position.z - contact.z) * reverse.z <
        0
    )
      continue; // Forward objects move during contact; time-based foul analysis handles them.
    const delta = {
      x: ball.position.x - contact.x,
      y: ball.radius - contact.y,
      z: ball.position.z - contact.z,
    };
    const along =
      delta.x * reverse.x + delta.y * reverse.y + delta.z * reverse.z;
    const lateral = Math.sqrt(
      Math.max(0, delta.x ** 2 + delta.y ** 2 + delta.z ** 2 - along ** 2),
    );
    const s = clamp(
      along + (slope * lateral) / Math.sqrt(1 - slope * slope),
      start,
      end,
    );
    if (
      distance({ ...ball.position, y: ball.radius }, at(s)) <
      ball.radius + radius(s) + 0.001
    )
      return {
        clear: false,
        reason: "큐대가 다른 공에 걸립니다.",
        kind: "ball",
        ballId: ball.id,
      };
  }
  return { clear: true };
}
function bodySweepClear(bridge, axis, back, follow, human) {
  const b = bridge.body;
  const gBack = add(b.grip, mul(axis, -back)),
    gFront = add(b.grip, mul(axis, follow));
  return (
    Math.max(
      distance(gBack, b.gripShoulder),
      distance(gFront, b.gripShoulder),
    ) <= human.armReach
  );
}
export function solveShot({
  ball,
  balls,
  direction,
  tip,
  requestedElevation = 0,
  profile,
  human,
  handedness = 1,
  previousType = null,
  style = "auto",
  computeRange = true,
  enumerateAngles = true,
  fixedFeet = null,
  previousBody = null,
  minimumElevationHint = null,
  followCueHeight = false,
  reuseBridgeLength = null,
  probeOnly = false,
  aimMovement = null,
}) {
  direction = aimDirection(direction);
  const tipFrame = createAimFrame(
    ball,
    direction,
    tip,
    requestedElevation,
    profile,
    human,
  );
  if (!tipFrame.allowed)
    return {
      blocked: true,
      reason: "선택한 당점이 실제 큐팁의 둥근 접촉면을 벗어납니다.",
      elevation: requestedElevation,
      frame: tipFrame,
      contact: tipFrame.contact,
      cueOrigin: tipFrame.origin,
      axis: tipFrame.axis,
      minElevation: 0,
      maxElevation: profile.cue.maxElevation,
      bridge: null,
      candidates: [],
      maxBack: 0,
      maxFollow: 0,
      maxSpeed: 0,
      comfortableSpeed: 0,
    };
  let minElevation = null,
    lastReason = "손이 닿고 큐를 지지할 수 있는 자세가 없습니다.";
  // Minimal rail/ball clearance first; body/bridge then selects feasible angles.
  if (!computeRange) minElevation = requestedElevation;
  else if (Number.isFinite(minimumElevationHint))
    minElevation = minimumElevationHint;
  for (
    let e = 0;
    computeRange &&
    minElevation === null &&
    e <= Math.min(profile.cue.maxElevation, human.maximumElevation);
    e += 1
  ) {
    // The minimum must permit a supported 2 mm stroke, not merely a resting
    // hand. The non-range path does not recurse and validates the exact skin.
    const probe = solveShot({
      ball,
      balls,
      direction,
      tip,
      requestedElevation: e,
      profile,
      human,
      handedness,
      previousType,
      style,
      fixedFeet,
      previousBody,
      computeRange: false,
      followCueHeight,
      enumerateAngles: false,
    });
    if (!probe.blocked) {
      minElevation = e;
      break;
    }
    lastReason = probe.reason;
  }
  const maxElevation = Math.min(
    profile.cue.maxElevation,
    human.maximumElevation,
  );
  if (minElevation === null || minElevation > maxElevation)
    return {
      blocked: true,
      reason: lastReason,
      elevation: requestedElevation,
      frame: tipFrame,
      contact: contactPoint(ball, direction, tip, requestedElevation),
      axis: axisOf(direction, requestedElevation),
      minElevation: minElevation ?? maxElevation,
      maxElevation,
      bridge: null,
      candidates: [],
      maxBack: 0,
      maxFollow: 0,
      maxSpeed: 0,
      comfortableSpeed: 0,
    };
  const elevation = clamp(
    Math.max(requestedElevation, minElevation),
    0,
    maxElevation,
  );
  const c = cueTipFrame(ball, direction, tip, elevation, profile).origin,
    a = axisOf(direction, elevation);
  const sweep = cueSweepClear(c, a, balls, ball.id, profile, 0, 0);
  const p = solvePosture({
    ball,
    balls,
    direction,
    tip,
    elevation,
    profile,
    human,
    handedness,
    previousType,
    style,
    fixedFeet,
    validateSkin: false,
    previousBody,
    followCueHeight,
    reuseBridgeLength,
    aimMovement,
  });
  if (!p.blocked) {
    const ready = p.candidates.filter((candidate) => {
      const v = {
        x: candidate.support.x - c.x,
        y: candidate.support.y - c.y,
        z: candidate.support.z - c.z,
      };
      return (
        -(v.x * a.x + v.y * a.y + v.z * a.z) >
          human.minimumTipAheadOfBridge + 0.002 &&
        candidate.skinFollowLimit >= 0.002 &&
        bodySweepClear(candidate, a, 0.002, 0.002, human)
      );
    });
    const rank = (candidate) =>
      candidate.score -
      Math.min(0.18, candidate.length - human.minimumTipAheadOfBridge) * 0.2;
    ready.sort((u, v) => aimMovement
      ? compareMovingBodies(u.body, v.body, rank(u) - rank(v))
      : Number(v.body.viewComfort) - Number(u.body.viewComfort) ||
        Number(v.body.alignedAim) - Number(u.body.alignedAim) || rank(u) - rank(v),
    );
    p.bridge =
      ready.find(
        (candidate) =>
          skinClearsBalls(
            candidate,
            balls,
            direction,
            profile.cue,
            profile.table,
          ) && candidate.skinFollowLimit >= 0.002,
      ) || null;
    p.blocked = !p.bridge;
    if (p.bridge) p.frame = bodyView(p.frame, p.bridge.body);
    if (p.blocked)
      p.reason =
        "손 지지는 가능하지만 그립/브리지에서 스트로크 공간을 확보할 수 없습니다.";
  }
  if (!sweep.clear || p.blocked)
    return {
      ...p,
      blocked: true,
      reason: !sweep.clear ? sweep.reason : p.reason,
      minElevation,
      maxElevation,
      maxBack: 0,
      maxFollow: 0,
      maxSpeed: 0,
      comfortableSpeed: 0,
    };
  if (!computeRange && !probeOnly) {
    const clear =
      bodySweepClear(p.bridge, a, 0.002, 0.002, human) &&
      cueSweepClear(c, a, balls, ball.id, profile, 0.002, 0.002).clear;
    return { ...p, blocked: !clear, minElevation, maxElevation };
  }
  let maxBack = 0,
    maxFollow = 0;
  // Arm and full-cue swept volumes are monotone in extension. 2 mm resolution.
  const supportOffset = {
    x: p.bridge.support.x - c.x,
    y: p.bridge.support.y - c.y,
    z: p.bridge.support.z - c.z,
  };
  const supportLength = -(
    supportOffset.x * a.x +
    supportOffset.y * a.y +
    supportOffset.z * a.z
  );
  const supportedBack = Math.min(
    human.maximumBackswing,
    supportLength - human.minimumTipAheadOfBridge,
  );
  const stability = Math.min(human.bridgeStability[p.bridge.type],
    p.bridge.context?.elevated ? human.bridgeStability.raised : 1);
  const angleFactor = strokeAngleFactor(elevation, human);
  if (probeOnly) {
    // Certify the minimum usable stroke, not its entire maximum envelope.
    // Use the same 2 mm grid, strength formula and exact sweeps as the full path.
    const back = Math.max(.002, Math.ceil((profile.cue.minSpeed**2 /
      (2*human.maximumAcceleration*stability*angleFactor)-1e-12)/.002)*.002);
    const clear = back <= supportedBack+1e-9 && p.bridge.skinFollowLimit >= .002 &&
      bodySweepClear(p.bridge,a,back,.002,human) &&
      cueSweepClear(c,a,balls,ball.id,profile,back,.002).clear;
    return { ...p, blocked:!clear, minElevation,maxElevation,
      maxBack:clear?back:0,maxFollow:clear ? .002 : 0,
      maxSpeed:clear?Math.sqrt(2*human.maximumAcceleration*back*stability*angleFactor):0,
      stability,angleFactor };
  }
  for (let b = 0.002; b <= supportedBack + 1e-9; b += 0.002) {
    if (
      !bodySweepClear(p.bridge, a, b, 0, human) ||
      !cueSweepClear(c, a, balls, ball.id, profile, b, 0).clear
    )
      break;
    maxBack = b;
  }
  for (
    let f = 0.002;
    f <= Math.min(human.maximumFollowThrough, p.bridge.skinFollowLimit) + 1e-9;
    f += 0.002
  ) {
    if (
      !bodySweepClear(p.bridge, a, maxBack, f, human) ||
      !cueSweepClear(c, a, balls, ball.id, profile, maxBack, f).clear
    )
      break;
    maxFollow = f;
  }
  p.bridge.strokeEnvelope = maxFollow;
  p.bridge.reason += " · 양팔 도달/스트로크 검사 통과";
  const maxSpeed = Math.min(
    profile.cue.maxSpeed,
    Math.sqrt(2 * human.maximumAcceleration * maxBack) *
      Math.sqrt(stability * angleFactor),
  );
  const comfortableSpeed = Math.min(
    maxSpeed,
    Math.sqrt(2 * human.comfortableAcceleration * maxBack) *
      Math.sqrt(stability * angleFactor),
  );
  const angleRanges = [];
  let range = null;
  for (let e = minElevation; enumerateAngles && e <= maxElevation; e += 1) {
    const allowed =
      solveShot({
        ball,
        balls,
        direction,
        tip,
        requestedElevation: e,
        profile,
        human,
        handedness,
        style,
        fixedFeet,
        followCueHeight,
        computeRange: false,
      }).blocked === false;
    if (allowed) {
      if (!range) {
        range = [e, e];
        angleRanges.push(range);
      } else range[1] = e;
    } else range = null;
  }
  return {
    ...p,
    angleRanges,
    blocked: maxSpeed < profile.cue.minSpeed || maxFollow < 0.002,
    reason:
      maxSpeed < profile.cue.minSpeed
        ? "그립 손의 백스윙 공간이 부족합니다."
        : maxFollow < 0.002
          ? "타격 뒤 큐가 움직일 공간이 없습니다."
          : "",
    minElevation,
    maxElevation,
    maxBack,
    maxFollow,
    maxSpeed,
    comfortableSpeed,
    stability,
    angleFactor,
  };
}

export function feasibleTipMap(options, steps = 10) {
  const result = [];
  for (let y = -steps; y <= steps; y++)
    for (let x = -steps; x <= steps; x++) {
      const tip = { x: x / steps, y: y / steps };
      if (Math.hypot(tip.x, tip.y) > options.profile.cue.maxTipOffset + 0.001)
        continue;
      const g = solveShot({ ...options, tip, computeRange: false });
      result.push({
        x: tip.x,
        y: tip.y,
        allowed: !g.blocked,
        risk: Math.hypot(tip.x, tip.y) > 0.52,
      });
    }
  return result;
}

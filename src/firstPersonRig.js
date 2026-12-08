import { cueTipFrame } from "./shotGeometry.js";
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// Eye is defined by the cue's sagittal plane, never by a camera orbit around a
// visible hand. The body solver must fit this eye, rather than moving it later.
export function aimingEye(
  contact,
  direction,
  elevation,
  human,
  back = human.aimEyeDistance,
) {
  const u = Math.max(0, Math.min(1, (elevation - 30) / 30)),
    blend = u * u * (3 - 2 * u);
  back +=
    ((human.highAngleEyeDistance ?? human.aimEyeDistance) -
      human.aimEyeDistance) *
    blend;
  const t = (elevation * Math.PI) / 180,
    s = Math.sin(t),
    c = Math.cos(t),
    h = human.eyeAboveCue;
  return {
    x: contact.x - direction.x * (back * c - h * s),
    y: contact.y + back * s + h * c,
    z: contact.z - direction.z * (back * c - h * s),
  };
}
export function eyeFitsBody(eye, shoulders, feet, human, table) {
  return (
    eye.y <= human.standingEyeHeight - table.height &&
    eye.y >= 0.08 &&
    Math.hypot(eye.x - feet.x, eye.z - feet.z) <=
      human.maximumLean + human.headForward &&
    distance(eye, shoulders) <= human.neckReach
  );
}
function aimingFocus(ball, direction, elevation, human, origin) {
  const eye = aimingEye(origin, direction, elevation, human),
    v = { x: origin.x - eye.x, y: origin.y - eye.y, z: origin.z - eye.z };
  const pitch =
    Math.atan2(-v.y, Math.hypot(v.x, v.z)) -
    ((human.gazeLeadDegrees ?? 7) * Math.PI) / 180;
  return {
    x: eye.x + direction.x * Math.cos(pitch),
    y: eye.y - Math.sin(pitch),
    z: eye.z + direction.z * Math.cos(pitch),
  };
}
export function aimDirection(direction) {
  const length = Math.hypot(direction.x, direction.z);
  if (!Number.isFinite(length) || length < 1e-12)
    throw new Error("Invalid aim direction");
  return { x: direction.x / length, z: direction.z / length };
}
// Single immutable shot-space authority. Contact Q is on the ball; origin is
// the rounded tip pole. Looking toward Q/ball centre would introduce yaw error.
export function createAimFrame(
  ball,
  direction,
  tip,
  elevation,
  profile,
  human,
) {
  const forward = aimDirection(direction),
    cap = cueTipFrame(ball, forward, tip, elevation, profile);
  const frame = {
    direction: forward,
    right: { x: -forward.z, y: 0, z: forward.x },
    ...cap,
    eye: aimingEye(cap.origin, forward, elevation, human),
    focus: aimingFocus(ball, forward, elevation, human, cap.origin),
  };
  for (const value of Object.values(frame))
    if (value && typeof value === "object") Object.freeze(value);
  return Object.freeze(frame);
}
export function horizontalError(a, b) {
  return (
    (Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z) * 180) / Math.PI
  );
}
export function standingView(feet, table, human, aspect) {
  const eye = {
    x: feet.x,
    y: human.standingEyeHeight - table.height,
    z: feet.z,
  };
  const focus = { x: 0, y: 0, z: 0 },
    delta = { x: -eye.x, y: -eye.y, z: -eye.z },
    n = Math.hypot(delta.x, delta.y, delta.z);
  const f = { x: delta.x / n, y: delta.y / n, z: delta.z / n },
    rn = Math.hypot(f.x, f.z),
    r = { x: -f.z / rn, y: 0, z: f.x / rn };
  const u = {
    x: r.y * f.z - r.z * f.y,
    y: r.z * f.x - r.x * f.z,
    z: r.x * f.y - r.y * f.x,
  };
  let ratio = 0;
  for (const x of [
    -table.length / 2 - table.railWidth,
    table.length / 2 + table.railWidth,
  ])
    for (const z of [
      -table.width / 2 - table.railWidth,
      table.width / 2 + table.railWidth,
    ]) {
      const v = { x: x - eye.x, y: table.cushionHeight - eye.y, z: z - eye.z },
        dot = (a) => v.x * a.x + v.y * a.y + v.z * a.z,
        depth = dot(f);
      if (depth > 0)
        ratio = Math.max(
          ratio,
          Math.abs(dot(u)) / depth,
          Math.abs(dot(r)) / depth / aspect,
        );
    }
  return {
    eye,
    focus,
    fov: Math.min(
      human.standingFieldOfView,
      Math.max(
        human.aimFieldOfView,
        (2 * Math.atan(ratio * 1.04) * 180) / Math.PI,
      ),
    ),
  };
}

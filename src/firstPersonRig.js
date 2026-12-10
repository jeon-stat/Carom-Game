import { cueTipFrame } from "./shotGeometry.js";
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export function comfortableCueView(eye, contact, direction, elevation, human) {
  const limits=human.aimView, theta=elevation*Math.PI/180;
  const behind=(contact.x-eye.x)*direction.x+(contact.z-eye.z)*direction.z;
  const lateral=Math.abs((contact.x-eye.x)*direction.z-(contact.z-eye.z)*direction.x);
  return distance(eye,contact)>=(limits?.minimumEyeDistance ?? .45) &&
    behind>=(limits?.minimumBehind ?? .35)*Math.cos(theta) &&
    lateral<=(limits?.maximumLateral ?? .06)+.18*Math.sin(theta)**2 &&
    Math.atan2(eye.y-contact.y,Math.max(.001,behind))<=(limits?.maximumPitch ?? .6)+theta;
}

// View locations come from a feasible virtual body, never from the cue frame.
export function eyeFitsBody(eye, shoulders, feet, human, table) {
  return (
    eye.y <= human.standingEyeHeight - table.height &&
    eye.y >= 0.08 &&
    Math.hypot(eye.x - feet.x, eye.z - feet.z) <=
      human.body.hipTranslation +
        human.body.torsoLength +
        human.body.scapularAdvance +
        human.neckReach &&
    distance(eye, shoulders) <= human.neckReach
  );
}
export function aimDirection(direction) {
  const length = Math.hypot(direction.x, direction.z);
  if (!Number.isFinite(length) || length < 1e-12)
    throw new Error("Invalid aim direction");
  return { x: direction.x / length, z: direction.z / length };
}
// Single immutable shot-space authority. Contact Q is on the ball; origin is
// the rounded tip pole. The camera gaze is independent; this frame alone defines the physical shot axis.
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
export function standingView(feet, table, human, aspect, ball = null) {
  const eye = {
    x: feet.x,
    y: human.standingEyeHeight - table.height,
    z: feet.z,
  };
  let focus = { x: 0, y: 0, z: 0 };
  if (ball) {
    const dx = ball.x - eye.x, dz = ball.z - eye.z;
    const horizontal = Math.max(.001, Math.hypot(dx, dz));
    const pitch = Math.atan2(eye.y - ball.y, horizontal);
    // Look slightly beyond the ball: keep context without losing a near ball.
    const gazePitch = pitch - human.standingFieldOfView * Math.PI / 180 * .16;
    const distance = Math.hypot(horizontal, eye.y - ball.y);
    focus = { x: eye.x + dx / horizontal * Math.cos(gazePitch) * distance,
      y: eye.y - Math.sin(gazePitch) * distance,
      z: eye.z + dz / horizontal * Math.cos(gazePitch) * distance };
  }
  return { eye, focus, fov: human.standingFieldOfView };
}

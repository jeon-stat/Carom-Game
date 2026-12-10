import { cueTipFrame } from "./shotGeometry.js";
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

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
export function standingView(feet, table, human, aspect) {
  const eye = {
    x: feet.x,
    y: human.standingEyeHeight - table.height,
    z: feet.z,
  };
  return { eye, focus: { x: 0, y: 0, z: 0 }, fov: human.standingFieldOfView };
}

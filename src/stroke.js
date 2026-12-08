import { clamp } from "./shotGeometry.js";
// Constant acceleration up to contact: v_contact² = 2*a*backswing.
// After contact, decelerate over the available follow-through. Both sides have
// exactly the chosen tip speed at t=hitTime; no visual/physical speed mismatch.
export function makeStroke(speed, geometry, human) {
  const acceleration =
    human.maximumAcceleration * geometry.stability * geometry.angleFactor;
  const back = Math.min(
    geometry.maxBack,
    Math.max(0.004, (speed * speed) / (2 * acceleration)),
  );
  const hitTime = (2 * back) / speed,
    follow = geometry.maxFollow;
  return {
    speed,
    back,
    follow,
    hitTime,
    endTime: hitTime + (2 * follow) / speed,
  };
}
export function strokeAt(stroke, t) {
  if (t <= stroke.hitTime) {
    const a = stroke.speed / stroke.hitTime;
    return { offset: stroke.back - 0.5 * a * t * t, speed: a * t };
  }
  const elapsed = clamp(t - stroke.hitTime, 0, stroke.endTime - stroke.hitTime),
    duration = stroke.endTime - stroke.hitTime,
    post = stroke.postSpeed ?? stroke.speed;
  return {
    offset: -(post * elapsed - 0.5 * (post / duration) * elapsed * elapsed),
    speed: post * (1 - elapsed / duration),
  };
}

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
// Metadata for the existing estimated contact report. Manual rendering itself
// continues to use live input, not this constant-acceleration reconstruction.
export function manualStrokeEnvelope(stroke,manual){
  const inputDuration=Math.max(.001,((manual.contactTime??manual.last)-(manual.forwardStartTime??manual.start))/1000);
  const back=manual.impactBack??manual.back;
  // strokeAt is a constant-acceleration estimate, not the live mouse history.
  // Its contact plane AND contact velocity must both agree with the impulse.
  const hitTime=2*back/stroke.speed;
  return {...stroke,back,hitTime,inputDuration,
    endTime:hitTime+2*stroke.follow/stroke.speed};
}
export function strokeAt(stroke, t) {
  if(stroke.hitTime===0 && t<=0)return {offset:stroke.back,speed:stroke.speed};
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

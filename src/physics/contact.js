import { contactPoint } from "../shotGeometry.js";
import { axisOf } from "../cueAxis.js";
import { strokeAt } from "../stroke.js";

// Secondary finite contact intervals reconstructed from 0.25 ms samples plus
// exact collision-event frames. Estimated, not a compliant leather-tip solver.
// No second impulse is injected into the validated ball solver by this report.
export function contactReport(trajectory, request, profile, stroke) {
  if (!stroke) return null;
  const source = request.balls.find((b) => b.ballId === request.cueBallId),
    ball = { radius: source.radius, position: source.position };
  const uiTip = { x: -request.cue.tipOffset.x, y: request.cue.tipOffset.y };
  const contact = contactPoint(
      ball,
      request.cue.direction,
      uiTip,
      request.cue.elevation,
    ),
    axis = axisOf(request.cue.direction, request.cue.elevation);
  const normal = {
    x: (contact.x - source.position.x) / ball.radius,
    y: (contact.y - ball.radius) / ball.radius,
    z: (contact.z - source.position.z) / ball.radius,
  };
  const radius = profile.cue.tipCurvatureRadius,
    intervals = [],
    active = new Map(),
    separated = new Set();
  const end = stroke.endTime - stroke.hitTime;
  const closeInterval = (id, t) => {
    const entry = active.get(id);
    if (entry) {
      entry.end = t;
      intervals.push(entry);
      active.delete(id);
    }
  };
  for (const frame of trajectory.frames) {
    if (frame.t > end + 1e-10) break;
    const offset = strokeAt(stroke, frame.t + stroke.hitTime).offset;
    const center = {
      x: contact.x - axis.x * offset + normal.x * radius,
      y: contact.y - axis.y * offset + normal.y * radius,
      z: contact.z - axis.z * offset + normal.z * radius,
    };
    for (const b of frame.balls) {
      const r = request.balls.find((q) => q.ballId === b.id).radius;
      const touching =
        Math.hypot(center.x - b.x, center.y - b.y, center.z - b.z) <=
        r + radius + 0.00015;
      if (touching) {
        if (!active.has(b.id))
          active.set(b.id, {
            id: b.id,
            start: frame.t,
            end: frame.t,
            secondary: separated.has(b.id),
          });
      } else {
        closeInterval(b.id, frame.t);
        if (b.id === request.cueBallId) separated.add(b.id);
      }
    }
  }
  for (const id of active.keys()) closeInterval(id, end);
  const primary = intervals.find(
    (i) =>
      i.id === request.cueBallId && i.start < profile.cue.contactDuration * 1.5,
  );
  const doubleHit = intervals.some(
    (i) =>
      i.id === request.cueBallId &&
      i.secondary &&
      i.start > (primary?.end || 0) + 0.0005,
  );
  const push = intervals.some(
    (i) =>
      i.id === request.cueBallId &&
      i.start < profile.cue.contactDuration * 1.5 &&
      i.end - i.start > profile.cue.contactDuration * 3,
  );
  const objectTip = intervals.some((i) => i.id !== request.cueBallId);
  return {
    model: "estimated-swept-tip",
    estimated: true,
    sampleSeconds: 0.00025,
    assumedPrimarySeconds: profile.cue.contactDuration,
    doubleHit,
    push,
    objectTip,
    intervals,
    label: objectTip
      ? "큐팁의 목적구 접촉 추정"
      : doubleHit
        ? "니꾸 추정"
        : push
          ? "밀어치기 추정"
          : "단일 타격 추정",
  };
}

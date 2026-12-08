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
export function aimingFocus(ball, direction, elevation, human) {
  const ahead = human.aimLookAhead * Math.cos((elevation * Math.PI) / 180) ** 2;
  return {
    x: ball.position.x + direction.x * ahead,
    y: ball.radius,
    z: ball.position.z + direction.z * ahead,
  };
}

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function constrainTip(x, y, limit) {
  const length = Math.hypot(x, y);
  const scale = length > limit ? limit / length : 1;
  return { x: x * scale, y: y * scale };
}

export function distanceToRail(position, backward, table) {
  const distances = [];
  for (const [axis, half] of [
    ["x", table.length / 2],
    ["z", table.width / 2],
  ]) {
    if (Math.abs(backward[axis]) > 1e-8)
      distances.push(
        (Math.sign(backward[axis]) * half - position[axis]) / backward[axis],
      );
  }
  return Math.max(0, Math.min(...distances.filter((value) => value >= 0)));
}

// UI offsets lie in the plane perpendicular to the cue. Use this contact point
// for rendering too, including the elevation rotation used by pooltool.
export function contactPoint(ball, forward, tip, elevation) {
  const theta = (elevation * Math.PI) / 180;
  // Camera right is forward cross world-up (Three.js is right-handed).
  const right = { x: -forward.z, z: forward.x };
  const c = Math.sqrt(Math.max(0, 1 - tip.x ** 2 - tip.y ** 2));
  const back = c * Math.cos(theta) - tip.y * Math.sin(theta);
  return {
    x: ball.position.x + ball.radius * (right.x * tip.x - forward.x * back),
    y:
      ball.radius +
      ball.radius * (tip.y * Math.cos(theta) + c * Math.sin(theta)),
    z: ball.position.z + ball.radius * (right.z * tip.x - forward.z * back),
  };
}

// The spherical leather tip touches Q; its shaft axis passes through the
// sphere centre, not through Q for an off-centre hit. Physics still receives Q.
export function cueTipFrame(ball, forward, tip, elevation, profile) {
  const contact = contactPoint(ball, forward, tip, elevation),
    t = (elevation * Math.PI) / 180;
  const axis = {
    x: forward.x * Math.cos(t),
    y: -Math.sin(t),
    z: forward.z * Math.cos(t),
  };
  const radius = profile.cue.tipCurvatureRadius;
  const normal = {
    x: (contact.x - ball.position.x) / ball.radius,
    y: (contact.y - ball.radius) / ball.radius,
    z: (contact.z - ball.position.z) / ball.radius,
  };
  const centre = {
    x: contact.x + normal.x * radius,
    y: contact.y + normal.y * radius,
    z: contact.z + normal.z * radius,
  };
  const origin = {
    x: centre.x + axis.x * radius,
    y: centre.y + axis.y * radius,
    z: centre.z + axis.z * radius,
  };
  return {
    contact,
    axis,
    centre,
    origin,
    radius,
    allowed:
      Math.hypot(tip.x, tip.y) * radius <= profile.cue.shaftRadius + 1e-10,
  };
}

export function resolveShotGeometry(ball, forward, tip, profile, balls = []) {
  const backward = { x: -forward.x, z: -forward.z };
  for (
    let elevation = 0;
    elevation <= profile.cue.maxElevation;
    elevation += 0.25
  ) {
    const contact = contactPoint(ball, forward, tip, elevation);
    const theta = (elevation * Math.PI) / 180;
    const railDistance = distanceToRail(contact, backward, profile.table);
    const outerDistance = distanceToRail(contact, backward, {
      length: profile.table.length + 2 * profile.table.railWidth,
      width: profile.table.width + 2 * profile.table.railWidth,
    });
    const shaftRadiusAt = (distance) =>
      profile.cue.shaftRadius +
      (profile.cue.buttRadius - profile.cue.shaftRadius) *
        clamp(distance / Math.cos(theta) / profile.cue.length, 0, 1);
    let clear = [railDistance, outerDistance].every(
      (distance) =>
        distance > profile.cue.length + 0.32 ||
        contact.y + distance * Math.tan(theta) >=
          (profile.table.railTopHeight ?? profile.table.cushionHeight) + shaftRadiusAt(distance) + 0.002,
    );
    for (const other of balls) {
      if (other.id === ball.id) continue;
      const dx = other.position.x - contact.x;
      const dz = other.position.z - contact.z;
      const along = dx * backward.x + dz * backward.z;
      if (along < 0 || along > profile.cue.length + 0.32) continue;
      const sideways = Math.abs(dx * forward.z - dz * forward.x);
      const vertical = contact.y + along * Math.tan(theta) - other.radius;
      if (Math.hypot(sideways, vertical) < other.radius + shaftRadiusAt(along))
        clear = false;
    }
    if (clear) return { elevation, contact, blocked: false };
  }
  return {
    elevation: profile.cue.maxElevation,
    contact: contactPoint(ball, forward, tip, profile.cue.maxElevation),
    blocked: true,
  };
}

export function speedFromPull(pull, profile) {
  return (
    profile.cue.minSpeed +
    (profile.cue.maxSpeed - profile.cue.minSpeed) * clamp(pull, 0, 1) ** 1.35
  );
}

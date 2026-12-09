// View direction only: never changes the physical cue frame or aim input.
export function lookFocus(eye, focus, yawOffset, pitchOffset) {
  const dx = focus.x - eye.x,
    dy = focus.y - eye.y,
    dz = focus.z - eye.z;
  const distance = Math.hypot(dx, dy, dz),
    yaw = Math.atan2(dx, dz) + yawOffset,
    pitch = Math.atan2(dy, Math.hypot(dx, dz)) + pitchOffset;
  return {
    x: eye.x + distance * Math.cos(pitch) * Math.sin(yaw),
    y: eye.y + distance * Math.sin(pitch),
    z: eye.z + distance * Math.cos(pitch) * Math.cos(yaw),
  };
}

import { strikeSpatial } from "./physics/spatial.js";
// Evaluate the actual impulse kernel on a disposable ball, never a gameplay ball.
export function initialVelocity(frame, tip, elevation, speed, profile) {
  const b = {
    p: [0, 0, profile.ball.radius],
    v: [0, 0, 0],
    w: [0, 0, 0],
    r: profile.ball.radius,
    m: profile.ball.mass,
    state: 0,
  };
  strikeSpatial(
    b,
    {
      direction: frame.direction,
      tipOffset: { x: -tip.x, y: tip.y },
      elevation,
      speed,
    },
    profile,
  );
  return { x: b.v[1], y: b.v[2], z: b.v[0] };
}

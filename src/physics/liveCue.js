import { add, dot, norm, scale, sub } from "./models.js";
import { classifySpatial } from "./spatial.js";

export function liveCueShape(origin, axis, cue) {
  const curvature = cue.tipCurvatureRadius;
  const capAngle = Math.asin(cue.shaftRadius / curvature);
  const capDepth = curvature * (1 - Math.cos(capAngle));
  const radius = depth => cue.shaftRadius +
    (cue.buttRadius - cue.shaftRadius) * depth / cue.length;
  return {
    origin, axis, curvature, capAngle,
    edges: [[capDepth, cue.shaftRadius], [.004, radius(.004)],
      [cue.length, cue.buttRadius], [cue.length, 0]],
  };
}

// Work in the meridian of the rendered solid: rounded leather, tapered
// shaft and flat butt. Rotating this section about the axis gives the mesh.
function surface(shape, position, offset) {
  const delta = sub(position, shape.origin);
  const axial = dot(delta, shape.axis);
  const depth = -axial - offset;
  const radial = sub(delta, scale(shape.axis, axial));
  const r = norm(radial);
  const { curvature, capAngle, edges } = shape;
  const angle = Math.max(0, Math.min(capAngle, Math.atan2(r, curvature - depth)));
  let x = curvature * (1 - Math.cos(angle)), y = curvature * Math.sin(angle);
  let distance = Math.hypot(depth - x, r - y);
  let width = depth >= 0 && depth < edges[0][0]
    ? Math.sqrt(Math.max(0, depth * (2 * curvature - depth))) : -1;
  for (let i = 1; i < edges.length; i++) {
    const [a, b] = edges[i - 1], [c, d] = edges[i];
    const dx = c - a, dy = d - b;
    if (dx > 0 && depth >= a && depth <= c) width = b + dy * (depth - a) / dx;
    const t = Math.max(0, Math.min(1, ((depth - a) * dx + (r - b) * dy) / (dx * dx + dy * dy)));
    const px = a + t * dx, py = b + t * dy;
    const dist = Math.hypot(depth - px, r - py);
    if (dist < distance) { distance = dist; x = px; y = py; }
  }
  const sign = r < width ? -1 : 1;
  const normal = distance > 1e-12
    ? scale(add(scale(shape.axis, x - depth), scale(radial, r > 1e-12 ? (r - y) / r : 0)), sign / distance)
    : shape.axis;
  return { distance: sign * distance, normal };
}

const skin = 1e-7;
export function cueImpact(ball, acceleration, horizon, shape, offset, rate) {
  if (ball.lost) return null;
  const cueVelocity = scale(shape.axis, -rate);
  const relative = sub(ball.v, cueVelocity);
  const speedBound = norm(relative) + norm(acceleration) * horizon;
  if (speedBound < 1e-9) return null;
  let time = 0;
  while (time <= horizon) {
    const p = add(ball.p, add(scale(ball.v, time), scale(acceleration, .5 * time * time)));
    const nearest = surface(shape, p, offset + rate * time);
    const gap = nearest.distance - ball.r;
    const incoming = dot(add(relative, scale(acceleration, time)), nearest.normal);
    if (gap <= skin && incoming < -1e-7)
      return { time, normal: nearest.normal, incoming, gap };
    // Distance cannot close faster than this bound. While leaving contact,
    // advance a short interval so a direction change can be detected again.
    time += gap > skin ? Math.max(skin / speedBound, gap / speedBound) : .000025;
  }
  return null;
}

export function cueGap(ball, shape, offset) {
  return surface(shape, ball.p, offset).distance - ball.r;
}

export function bounceFromCue(ball, impact, restitution) {
  const grounded = ball.p[2] <= ball.r + 1e-8 && ball.v[2] <= 0;
  const normal = grounded && impact.normal[2] < 0
    ? [impact.normal[0], impact.normal[1], 0] : impact.normal;
  ball.v = add(ball.v, scale(normal, -(1 + restitution) * impact.incoming));
  // Correct numerical contact error only, never teleport a trapped ball.
  ball.p = add(ball.p, scale(normal, Math.max(0, Math.min(2 * skin, skin - impact.gap))));
  classifySpatial(ball);
}

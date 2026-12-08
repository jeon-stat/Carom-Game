const add = (a, b) => a.map((v, i) => v + b[i]),
  sub = (a, b) => a.map((v, i) => v - b[i]),
  scale = (a, s) => a.map((v) => v * s),
  dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0),
  norm = (a) => Math.hypot(...a),
  unit = (a) => scale(a, 1 / (norm(a) || 1));
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const xyz = (p) => [p.x, p.y, p.z];
function clearance(w, e, table, forearmLength) {
  const d = sub(e, w),
    end = 0.27 / forearmLength,
    breaks = [0, end],
    r = (t) => 0.023 + 0.008 * t;
  for (const [axis, half] of [
    [0, table.length / 2 - 0.03],
    [2, table.width / 2 - 0.03],
  ])
    if (Math.abs(d[axis]) > 1e-9)
      for (const size of [half, half + table.railWidth])
        for (const sign of [-1, 1]) {
          const t = (sign * size - w[axis]) / d[axis];
          if (t > 0 && t < end) breaks.push(t);
        }
  breaks.sort((a, b) => a - b);
  let min = Infinity;
  for (let i = 0; i < breaks.length - 1; i++) {
    const a = breaks[i],
      b = breaks[i + 1],
      m = add(w, scale(d, (a + b) / 2));
    if (
      Math.abs(m[0]) > table.length / 2 + table.railWidth ||
      Math.abs(m[2]) > table.width / 2 + table.railWidth
    )
      continue;
    const rail =
        Math.abs(m[0]) > table.length / 2 - 0.03 ||
        Math.abs(m[2]) > table.width / 2 - 0.03,
      h = rail ? table.cushionHeight : 0;
    min = Math.min(min, w[1] + d[1] * a - r(a) - h, w[1] + d[1] * b - r(b) - h);
  }
  return min;
}
export function solveBridgeElbow(
  wrist,
  shoulder,
  direction,
  table,
  contact,
  cueAxis,
  cue,
  human,
  frame,
) {
  const w = xyz(wrist),
    delta = sub(xyz(shoulder), w),
    d = norm(delta),
    axis = unit(delta),
    fore = human.forearmLength,
    upper = human.upperArmLength,
    span = Math.min(d, fore + upper - 1e-5),
    along = (fore * fore - upper * upper + span * span) / (2 * span),
    radius = Math.sqrt(Math.max(0, fore * fore - along * along)),
    down = unit(add([0, -1, 0], scale(axis, axis[1]))),
    side = unit(cross(axis, down)),
    centre = add(w, scale(axis, along));
  if (d > fore + upper + 1e-6 || d < Math.abs(fore - upper)) return null;
  const eye = frame && xyz(frame.eye),
    f = frame && unit(sub(xyz(frame.focus), eye));
  const gazeRight = f && unit(cross(f, [0, 1, 0])),
    gazeUp = f && unit(cross(gazeRight, f));
  let best = null;
  for (let i = 0; i < 24; i++) {
    const angle = (i * Math.PI) / 12,
      e = add(
        add(centre, scale(down, Math.cos(angle) * radius)),
        scale(side, Math.sin(angle) * radius),
      );
    if (e[1] < -0.2) continue;
    let clear = Infinity;
    if (eye) {
      // The gaze can never pass through the real forearm or upper arm.
      for (const [a, b, r] of [
        [w, e, 0.035],
        [e, xyz(shoulder), 0.04],
      ]) {
        const v = sub(b, a),
          n = sub(eye, a),
          t = Math.max(0, Math.min(1, dot(n, v) / (dot(v, v) || 1))),
          nearest = add(a, scale(v, t));
        clear = Math.min(
          clear,
          norm(sub(eye, nearest)) - human.headRadius - r - 0.005,
        );
      }
    }
    if (clear < -0.0005) continue;
    clear = Math.min(clear, clearance(w, e, table, fore));
    if (clear < -0.0005) continue;
    if (contact && cueAxis) {
      const origin = xyz(contact),
        a = xyz(cueAxis),
        delta = sub(e, w);
      for (let k = 0; k <= 16; k++) {
        const t = ((k / 16) * 0.27) / fore,
          p = add(w, scale(delta, t)),
          offset = sub(p, origin),
          s = -dot(offset, a);
        if (s > 0 && s < cue.length) {
          const radius =
            cue.shaftRadius +
            ((cue.buttRadius - cue.shaftRadius) * s) / cue.length;
          clear = Math.min(
            clear,
            norm(add(offset, scale(a, s))) - (0.033 + 0.014 * t) - radius,
          );
        }
      }
    }
    if (clear < -0.0005) continue;
    const lateral = (e[0] - w[0]) * -direction.z + (e[2] - w[2]) * direction.x,
      end = add(w, scale(sub(e, w), 0.27 / fore)),
      v = eye && sub(end, eye),
      depth = v && dot(v, f),
      exposed =
        depth > 0 &&
        Math.abs(dot(v, gazeRight)) < depth * 0.99 + 0.05 &&
        Math.abs(dot(v, gazeUp)) < depth * 0.55 + 0.05,
      score =
        Math.abs(e[1] - 0.02) * 0.8 +
        Math.abs(lateral) * 0.45 +
        (exposed ? 1.5 : 0);
    if (!best || score < best.score)
      best = { elbow: { x: e[0], y: e[1], z: e[2] }, clearance: clear, score };
  }
  return best;
}

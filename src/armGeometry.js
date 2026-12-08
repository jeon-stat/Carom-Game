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
  view,
) {
  const w = xyz(wrist),
    delta = sub(xyz(shoulder), w),
    d = norm(delta),
    axis = unit(delta),
    fore = view.human.forearmLength,
    upper = view.human.upperArmLength,
    span = Math.min(d, fore + upper - 1e-5),
    along = (fore * fore - upper * upper + span * span) / (2 * span),
    radius = Math.sqrt(Math.max(0, fore * fore - along * along)),
    down = unit(add([0, -1, 0], scale(axis, axis[1]))),
    side = unit(cross(axis, down)),
    centre = add(w, scale(axis, along));
  let best = null;
  for (let i = 0; i < 24; i++) {
    const angle = (i * Math.PI) / 12,
      e = add(
        add(centre, scale(down, Math.cos(angle) * radius)),
        scale(side, Math.sin(angle) * radius),
      );
    if (e[1] < -0.2) continue;
    let clear = clearance(w, e, table, fore);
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
    const cut = add(w, scale(sub(e, w), 0.27 / fore));
    let crop = 0;
    if (view) {
      const eye = xyz(view.eye),
        forward = unit(sub(xyz(view.focus), eye)),
        right = unit(cross(forward, [0, 1, 0])),
        up = cross(right, forward),
        relative = sub(cut, eye),
        depth = dot(relative, forward),
        bottom =
          (dot(relative, up) + 0.045) /
          ((depth + 0.045) * Math.tan((view.fieldOfView * Math.PI) / 360));
      crop = depth > 0 && bottom > -1.05 ? 100 : 0;
    }
    const lateral = (e[0] - w[0]) * -direction.z + (e[2] - w[2]) * direction.x,
      score = crop + Math.abs(e[1] - 0.02) * 0.2 + Math.abs(lateral) * 1.5;
    if (!best || score < best.score)
      best = { elbow: { x: e[0], y: e[1], z: e[2] }, clearance: clear, score };
  }
  return best;
}

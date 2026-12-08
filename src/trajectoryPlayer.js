// Quaternion operations use world-space angular velocity, in radians/second.
function multiply(a, b) {
  const [x, y, z, w] = a,
    [u, v, s, t] = b;
  return [
    w * u + x * t + y * s - z * v,
    w * v - x * s + y * t + z * u,
    w * s + x * v - y * u + z * t,
    w * t - x * u - y * v - z * s,
  ];
}
export function advanceRotation(q, omega, dt) {
  const speed = Math.hypot(...omega);
  if (speed < 1e-12 || dt <= 0) return [...q];
  const half = (speed * dt) / 2,
    scale = Math.sin(half) / speed;
  const result = multiply(
    [omega[0] * scale, omega[1] * scale, omega[2] * scale, Math.cos(half)],
    q,
  );
  const length = Math.hypot(...result);
  return result.map((value) => value / length);
}
function slerp(a, b, t) {
  let dot = a.reduce((sum, value, i) => sum + value * b[i], 0);
  if (dot < 0) {
    b = b.map((value) => -value);
    dot = -dot;
  }
  if (dot > 0.9995) {
    const q = a.map((value, i) => value + (b[i] - value) * t);
    const n = Math.hypot(...q);
    return q.map((v) => v / n);
  }
  const theta = Math.acos(Math.min(1, dot)),
    sin = Math.sin(theta);
  return a.map(
    (value, i) =>
      (value * Math.sin((1 - t) * theta) + b[i] * Math.sin(t * theta)) / sin,
  );
}
function sampleCopy(sample) {
  const result = { id: sample.id };
  for (const key of ["x", "y", "z", "vx", "vy", "vz", "wx", "wy", "wz"])
    result[key] = sample[key] == null ? undefined : Number(sample[key]);
  return result;
}
export class TrajectoryPlayer {
  constructor(ballLookup, { onComplete, onEvent } = {}) {
    this.ballLookup = ballLookup;
    this.onComplete = onComplete;
    this.onEvent = onEvent;
    this.stop();
  }
  stop() {
    this.isPlaying = false;
    this.elapsed = 0;
    this.duration = 0;
    this.frames = [];
    this.cursor = 0;
    this.activeTrajectory = null;
  }
  play(trajectory) {
    this.prepare(trajectory);
    this.start();
  }
  start() {
    this.isPlaying = true;
    this.applyFrame(0);
  }
  prepare(trajectory) {
    if (!trajectory?.frames?.length)
      throw new Error("타구 궤적이 비어 있습니다.");
    this.stop();
    this.activeTrajectory = trajectory;
    const rotations = new Map();
    for (const [id, ball] of this.ballLookup) {
      const q = ball.body?.quaternion ?? ball.mesh.quaternion;
      rotations.set(id, [q.x, q.y, q.z, q.w]);
    }
    let previous = null;
    this.frames = trajectory.frames.map((frame) => {
      if (!Number.isFinite(frame.t) || (previous && frame.t <= previous.t))
        throw new Error("궤적 시간 순서가 올바르지 않습니다.");
      const samples = new Map();
      for (const raw of frame.balls) {
        const sample = sampleCopy(raw);
        if (![sample.x, sample.z].every(Number.isFinite))
          throw new Error("공 위치가 올바르지 않습니다.");
        const before = previous?.samples.get(sample.id);
        let q = rotations.get(sample.id) ?? [0, 0, 0, 1];
        if (before) {
          // Left-hand velocity is valid up to the next event. Event times are
          // retained by the physics worker, so a collision never rotates across a bend.
          q = advanceRotation(
            q,
            [before.wx ?? 0, before.wy ?? 0, before.wz ?? 0],
            frame.t - previous.t,
          );
        }
        rotations.set(sample.id, q);
        sample.q = q;
        samples.set(sample.id, sample);
      }
      previous = { t: frame.t, samples };
      return previous;
    });
    this.duration = this.frames.at(-1).t;
  }
  update(dt) {
    if (!this.isPlaying) return;
    this.elapsed = Math.min(this.duration, this.elapsed + Math.max(0, dt));
    this.applyFrame(this.elapsed);
    if (this.elapsed >= this.duration) {
      const trajectory = this.activeTrajectory;
      this.isPlaying = false;
      // The last frame is authoritative; do not apply another coordinate conversion.
      this.onComplete?.(trajectory);
    }
  }
  applyFrame(time) {
    while (
      this.cursor < this.frames.length - 2 &&
      this.frames[this.cursor + 1].t <= time
    )
      this.cursor++;
    const a = this.frames[this.cursor],
      b = this.frames[Math.min(this.cursor + 1, this.frames.length - 1)];
    const alpha =
      b.t === a.t ? 1 : Math.max(0, Math.min(1, (time - a.t) / (b.t - a.t)));
    for (const [id, ball] of this.ballLookup) {
      const lhs = a.samples.get(id),
        rhs = b.samples.get(id);
      if (!lhs || !rhs) continue;
      const lerp = (key, fallback = 0) =>
        (lhs[key] ?? fallback) +
        ((rhs[key] ?? fallback) - (lhs[key] ?? fallback)) * alpha;
      ball.position.set(lerp("x"), lerp("y", ball.radius), lerp("z"));
      ball.mesh.position.copy(ball.position);
      ball.velocity?.set(lerp("vx"), lerp("vy"), lerp("vz"));
      ball.angularVelocity?.set(lerp("wx"), lerp("wy"), lerp("wz"));
      const q = slerp(lhs.q, rhs.q, alpha);
      (ball.body?.quaternion ?? ball.mesh.quaternion).set(...q);
    }
  }
}

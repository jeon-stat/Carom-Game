import {railEndWidth} from "../tableGeometry.js";
import { contactReport } from "./contact.js";
import { bounceFromCue, cueGap, cueImpact, liveCueShape } from "./liveCue.js";
import {
  strikeSpatial,
  slateCollision,
  sphereCollision,
  railImpulse,
  railBoxes,
  boxImpact,
} from "./spatial.js";
import {
  EPS,
  dot,
  sub,
  add,
  scale,
  norm,
  motion,
  evolve,
  classify,
  strikeCue,
  ballCollision,
  cushionCollision,
} from "./models.js";

const evaluate = (c, t) => c.reduceRight((sum, value) => sum * t + value, 0);
// Isolate real roots via derivative extrema, then bisect each monotone interval.
// This handles acceleration-aware sphere CCD (quartic), including two moving balls.
export function rootsInInterval(coefficients, lo, hi) {
  const c = [...coefficients];
  while (c.length > 1 && Math.abs(c.at(-1)) < 1e-15) c.pop();
  if (c.length === 1) return [];
  if (c.length === 2) {
    const root = -c[0] / c[1];
    return root >= lo - 1e-12 && root <= hi + 1e-12
      ? [Math.max(lo, Math.min(hi, root))]
      : [];
  }
  const derivative = c.slice(1).map((value, i) => value * (i + 1));
  const points = [
    lo,
    ...rootsInInterval(derivative, lo, hi).filter(
      (t) => t > lo + 1e-12 && t < hi - 1e-12,
    ),
    hi,
  ];
  const roots = [];
  for (let i = 0; i < points.length; i++) {
    const point = points[i],
      value = evaluate(c, point);
    if (Math.abs(value) < 1e-13) roots.push(point);
    if (i === 0) continue;
    let left = points[i - 1],
      right = point,
      fl = evaluate(c, left);
    if (fl * value >= 0) continue;
    for (let j = 0; j < 45; j++) {
      const middle = (left + right) / 2,
        fm = evaluate(c, middle);
      if (fl * fm <= 0) right = middle;
      else {
        left = middle;
        fl = fm;
      }
    }
    roots.push((left + right) / 2);
  }
  return [...new Set(roots)].sort((a, b) => a - b);
}
function validate(request, profile) {
  const finite = (value) => {
    if (!Number.isFinite(value))
      throw new Error("타구 값이 올바르지 않습니다.");
    return value;
  };
  if (request.profileId && request.profileId !== profile.id)
    throw new Error("게임을 새로고침해 주세요.");
  const cue = request.cue;
  if (!cue || finite(cue.speed) <= 0 || cue.speed > profile.cue.maxSpeed)
    throw new Error("타격 속도가 허용 범위를 벗어났습니다.");
  const { x, y } = cue.tipOffset;
  if (Math.hypot(finite(x), finite(y)) > profile.cue.maxTipOffset + 1e-9)
    throw new Error("당점이 공의 가장자리를 벗어났습니다.");
  if (finite(cue.elevation) < 0 || cue.elevation > profile.cue.maxElevation)
    throw new Error("지원 범위를 벗어난 큐 각도입니다.");
  if (Math.hypot(finite(cue.direction.x), finite(cue.direction.z)) < EPS)
    throw new Error("조준 방향이 없습니다.");
  if (
    !Array.isArray(request.balls) ||
    request.balls.length < 1 ||
    request.balls.length > 4
  )
    throw new Error("공 배치가 올바르지 않습니다.");
  const ids = new Set();
  for (const [index, ball] of request.balls.entries()) {
    if (!ball.ballId || ids.has(ball.ballId))
      throw new Error("공 식별자가 중복되었습니다.");
    ids.add(ball.ballId);
    if (
      Math.abs(finite(ball.radius) - profile.ball.radius) > 1e-9 ||
      Math.abs(finite(ball.mass) - profile.ball.mass) > 1e-9
    )
      throw new Error("공의 규격이 일치하지 않습니다.");
    const p = ball.position;
    if (
      Math.abs(finite(p.x)) > profile.table.length / 2 - ball.radius + 1e-8 ||
      Math.abs(finite(p.z)) > profile.table.width / 2 - ball.radius + 1e-8
    )
      throw new Error("공이 쿠션 밖에 있습니다.");
    for (const other of request.balls.slice(0, index))
      if (
        Math.hypot(p.x - other.position.x, p.z - other.position.z) <
        ball.radius + other.radius - 1e-8
      )
        throw new Error("공이 겹쳐 있습니다.");
    for (const key of ["velocity", "angularVelocity"])
      for (const axis of ["x", "y", "z"])
        if (Math.abs(finite(ball[key]?.[axis] ?? 0)) > 1e-9)
          throw new Error("공이 멈춘 뒤 타격해 주세요.");
  }
  if (!ids.has(request.cueBallId)) throw new Error("수구가 없습니다.");
}
function nextImpact(balls, accelerations, horizon, profile, spatial = false) {
  let best = null;
  const accept = (time, event) => {
    if (
      time >= -1e-12 &&
      time <= horizon + 1e-12 &&
      (!best || time < best.time - 1e-12)
    )
      best = { ...event, time: Math.max(0, time) };
  };
  for (let i = 0; i < balls.length; i++) {
    const ball = balls[i],
      a = accelerations[i];
    if (spatial && ball.state === 4) {
      for (const t of rootsInInterval(
        [ball.p[2] - ball.r, ball.v[2], a[2] / 2],
        0,
        horizon,
      )) {
        const p = add(ball.p, add(scale(ball.v, t), scale(a, 0.5 * t * t)));
        if (
          ball.v[2] + a[2] * t < -1e-8 &&
          Math.abs(p[0]) <= profile.table.width / 2 &&
          Math.abs(p[1]) <= profile.table.length / 2
        )
          accept(t, { kind: "slate", i });
      }
      for (const box of railBoxes(profile)) {
        const hit = boxImpact(ball, a, box, horizon, rootsInInterval);
        if (hit) accept(hit.time, { kind: "rail3d", i, normal: hit.normal });
      }
      for (let k = 0; k < 2; k++)
        for (const sign of [-1, 1]) {
          const bound =
            sign *
            ((k === 0 ? profile.table.width : profile.table.length) / 2 +
              (k===0?profile.table.railWidth:railEndWidth(profile.table)) +
              ball.r);
          for (const t of rootsInInterval(
            [ball.p[k] - bound, ball.v[k], a[k] / 2],
            0,
            horizon,
          ))
            if (sign * (ball.v[k] + a[k] * t) > 0)
              accept(t, { kind: "off-table", i });
        }
    }
    if (!(spatial && ball.state === 4))
      for (let axis = 0; axis < 2; axis++)
        for (const sign of [-1, 1]) {
          const bound =
            sign *
            ((axis === 0 ? profile.table.width : profile.table.length) / 2 -
              ball.r);
          for (const t of rootsInInterval(
            [ball.p[axis] - bound, ball.v[axis], 0.5 * a[axis]],
            0,
            horizon,
          )) {
            if (sign * (ball.v[axis] + a[axis] * t) > 1e-8)
              accept(t, { kind: "cushion", i, axis, sign, bound });
          }
        }
    for (let j = i + 1; j < balls.length; j++) {
      const other = balls[j],
        p = sub(other.p, ball.p),
        v = sub(other.v, ball.v),
        da = sub(accelerations[j], a),
        r = ball.r + other.r;
      const c = [
        dot(p, p) - r * r,
        2 * dot(p, v),
        dot(v, v) + dot(p, da),
        dot(v, da),
        0.25 * dot(da, da),
      ];
      for (const t of rootsInInterval(c, 0, horizon)) {
        const separation = add(p, add(scale(v, t), scale(da, 0.5 * t * t)));
        if (dot(separation, add(v, scale(da, t))) < -1e-10)
          accept(t, { kind: "ball", i, j });
      }
    }
  }
  return best;
}
function frame(time, balls) {
  return {
    t: time,
    balls: balls.map((b) => ({
      id: b.id,
      x: b.p[1],
      y: b.p[2],
      z: b.p[0],
      vx: b.v[1],
      vy: b.v[2],
      vz: b.v[0],
      wx: b.w[1],
      wy: b.w[2],
      wz: b.w[0],
    })),
  };
}
export function simulateShot(request, profile) {
  return runShot(request, profile).next().value;
}

export function* runShot(request, profile, liveGeometry = null) {
  validate(request, profile);
  const balls = request.balls.map((b) => ({
    id: b.ballId,
    p: [b.position.z, b.position.x, b.radius],
    v: [0, 0, 0],
    w: [0, 0, 0],
    r: b.radius,
    m: b.mass,
    state: 0,
  }));
  const spatial = request.dimensionality === 3;
  (spatial ? strikeSpatial : strikeCue)(
    balls.find((b) => b.id === request.cueBallId),
    request.cue,
    profile,
  );
  let executionStroke = request.stroke ? { ...request.stroke } : null;
  const struck = balls.find((b) => b.id === request.cueBallId);
  const live = liveGeometry && spatial
    ? liveCueShape(liveGeometry.origin, liveGeometry.axis, profile.cue) : null;
  const liveFollowSpeed = live ? Math.max(0,
    request.cue.speed - struck.m * dot(struck.v, live.axis) / profile.cue.mass) : 0;
  if (executionStroke) {
    const e = (request.cue.elevation * Math.PI) / 180,
      d = request.cue.direction;
    const projection =
      struck.v[0] * d.z * Math.cos(e) +
      struck.v[1] * d.x * Math.cos(e) -
      struck.v[2] * Math.sin(e);
    executionStroke.postSpeed = Math.max(0.02,
      request.cue.speed - (struck.m * projection) / profile.cue.mass);
    executionStroke.endTime =
      executionStroke.hitTime +
      (2 * executionStroke.follow) / executionStroke.postSpeed;
  }
  const sampleDt = 0.01,
    frames = [],
    events = [];
  const save = (time) => {
    const f = frame(time, balls);
    if (frames.length && Math.abs(frames.at(-1).t - time) < 1e-10)
      frames[frames.length - 1] = f;
    else frames.push(f);
  };
  let time = 0,
    index = 1,
    iterations = 0,
    nextSample = executionStroke && !live ? 0.00025 : sampleDt;
  save(0);
  let command, start = 0, limit = 0, offset = 0, rate = 0, eventCursor = 0;
  let primary = Boolean(live), followingImpact = Boolean(live);
  const liveRate = () => {
    const requested = (command.offset - offset) / command.dt;
    if (requested > 0) followingImpact = false;
    // The first continuous forward leg starts after the cue has lost axial
    // momentum to the ball. A withdrawal ends that leg; a subsequent stroke
    // can catch the ball again through the ordinary swept-contact path.
    return followingImpact ? Math.max(-liveFollowSpeed, requested) : requested;
  };
  if (live) {
    command = yield { frames: frames.splice(0), events: [], time, offset };
    limit = command.dt;
    rate = liveRate();
    save(0);
  }
  const moving = () => balls.some(b => b.state !== 0);
  while (time < 60 && (moving() || (live ? command.active :
    executionStroke && time < executionStroke.endTime - executionStroke.hitTime))) {
    if (live && time >= limit - 1e-10) {
      offset += rate * (limit - start);
      save(time);
      const chunk = { frames: frames.splice(0), events: events.slice(eventCursor), time, offset };
      eventCursor = events.length;
      command = yield chunk;
      start = time;
      limit = time + command.dt;
      rate = liveRate();
      save(time);
    }
    if (++iterations > 150000)
      throw new Error("타구 계산 한도를 초과했습니다. 배치를 초기화해 주세요.");
    const target = nextSample;
    if (target - time < 1e-9) {
      save(target);
      index++;
      nextSample =
        target +
        (executionStroke && !live &&
        time < executionStroke.endTime - executionStroke.hitTime
          ? 0.00025
          : sampleDt);
      continue;
    }
    const motions = balls.map((b) => motion(b, profile));
    if (primary && cueGap(struck, live, offset + rate * (time - start)) > 2e-7)
      primary = false;
    const horizon = Math.max(
      1e-10,
      Math.min(target - time, 60 - time, live ? limit - time : Infinity,
        primary ? .00025 : Infinity, ...motions.map((m) => m.transition)),
    );
    let impact = nextImpact(
      balls,
      motions.map((m) => m.a),
      horizon,
      profile,
      spatial,
    );
    if (live && command.active)
      for (const [i, ball] of balls.entries()) {
        // The strike impulse already represents this connected contact.
        if (primary && ball === struck) continue;
        const hit = cueImpact(ball, motions[i].a, impact?.time ?? horizon, live,
          offset + rate * (time - start), rate);
        if (hit && (!impact || hit.time < impact.time))
          impact = { ...hit, kind: "cue-recontact", i };
      }
    const dt = impact ? impact.time : horizon;
    for (const ball of balls) evolve(ball, dt, profile);
    time += dt;
    if (impact) {
      const one = balls[impact.i];
      if (impact.kind === "ball") {
        const two = balls[impact.j],
          n = scale(sub(two.p, one.p), 1 / norm(sub(two.p, one.p)));
        // Remove only sub-nanometre roundoff at a computed contact.
        const correction = (one.r + two.r - norm(sub(two.p, one.p))) / 2;
        one.p = sub(one.p, scale(n, correction));
        two.p = add(two.p, scale(n, correction));
        if (spatial && (one.state === 4 || two.state === 4))
          sphereCollision(one, two, profile);
        else ballCollision(one, two, profile);
        events.push({ t: time, kind: "ball", ids: [one.id, two.id] });
      } else if (impact.kind === "cue-recontact") {
        bounceFromCue(one, impact, profile.cue.recontactRestitution);
        events.push({ t: time, kind: impact.kind, ids: [one.id] });
      } else if (impact.kind === "slate") {
        slateCollision(one, profile);
        events.push({ t: time, kind: "slate", ids: [one.id] });
      } else if (impact.kind === "rail3d") {
        railImpulse(one, impact.normal, profile);
        events.push({ t: time, kind: "rail3d", ids: [one.id] });
      } else if (impact.kind === "off-table") {
        one.v = [0, 0, 0];
        one.w = [0, 0, 0];
        one.state = 0;
        one.lost = true;
        events.push({ t: time, kind: "off-table", ids: [one.id] });
      } else {
        one.p[impact.axis] = impact.bound;
        const normal = [0, 0, 0];
        normal[impact.axis] = impact.sign;
        cushionCollision(one, normal, profile);
        events.push({ t: time, kind: "cushion", ids: [one.id] });
      }
      save(time);
    } else if (balls.every((b) => b.state === 0)) save(time);
  }
  if (balls.some((b) => b.state !== 0))
    throw new Error("공이 완전히 멈추기 전에 계산 한도에 도달했습니다.");
  save(time);
  if (live) return {
    frames, events: events.slice(eventCursor), time,
    offset: offset + rate * (time - start), done: true,
    miscue: !!struck.miscue,
  };
  const result = {
    shotId: request.shotId,
    profileId: profile.id,
    backend: "browser",
    duration: time,
    frames,
    events,
    finalBalls: frames.at(-1).balls,
    dimensionality: spatial ? 3 : 2,
    stroke: executionStroke,
    miscue: !!struck.miscue,
  };
  result.contactReport = contactReport(
    result,
    request,
    profile,
    executionStroke,
  );
  return result;
}

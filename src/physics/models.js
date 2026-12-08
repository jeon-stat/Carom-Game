/* Browser port, modified from pooltool 0.6.0 (Evan Kiefl and contributors),
 * Apache-2.0. See licenses/pooltool-APACHE-2.0.txt and THIRD_PARTY_NOTICES.md.
 * Changes: plain JavaScript vectors, no NumPy/Numba/Panda3D; explicit profile.
 * Internal coordinates are Z-up; the view's Y-up mapping happens at the boundary.
 */
export const G = 9.81;
export const EPS = 1e-9;
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const add = (a, b) => a.map((x, i) => x + b[i]);
export const sub = (a, b) => a.map((x, i) => x - b[i]);
export const scale = (a, s) => a.map((x) => x * s);
export const norm = (a) => Math.hypot(...a);
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const rotate = (a, t) => [
  a[0] * Math.cos(t) - a[1] * Math.sin(t),
  a[0] * Math.sin(t) + a[1] * Math.cos(t),
  a[2],
];
const unit = (a) => (norm(a) > EPS ? scale(a, 1 / norm(a)) : [0, 0, 0]);
const slip = (b) => add(b.v, cross(b.w, [0, 0, -b.r]));
const spinRate = (profile) => 2.5 * profile.ball.spinFrictionFactor * G;

export function classify(ball) {
  if (norm(slip(ball)) > 1e-8) ball.state = 2;
  else if (norm(ball.v) > 1e-8) {
    ball.state = 3;
    ball.w[0] = -ball.v[1] / ball.r;
    ball.w[1] = ball.v[0] / ball.r;
  } else {
    ball.v = [0, 0, 0];
    ball.w[0] = 0;
    ball.w[1] = 0;
    if (Math.abs(ball.w[2]) > 1e-8) ball.state = 1;
    else {
      ball.state = 0;
      ball.w[2] = 0;
    }
  }
}
export function motion(ball, profile) {
  if (ball.state === 4) return { a: [0, 0, -G], transition: Infinity };
  if (ball.state === 2) {
    const u = slip(ball),
      speed = norm(u),
      friction = profile.ball.slidingFriction * G;
    return {
      a: scale(unit(u), -friction),
      transition: (2 * speed) / (7 * friction),
    };
  }
  if (ball.state === 3) {
    const friction = profile.ball.rollingFriction * G;
    return {
      a: scale(unit(ball.v), -friction),
      transition: norm(ball.v) / friction,
    };
  }
  return {
    a: [0, 0, 0],
    transition:
      ball.state === 1 ? Math.abs(ball.w[2]) / spinRate(profile) : Infinity,
  };
}
export function evolve(ball, dt, profile) {
  let remaining = dt;
  for (let i = 0; remaining > 1e-12 && i < 8; i++) {
    const { a, transition } = motion(ball, profile),
      t = Math.min(remaining, transition);
    ball.p = add(ball.p, add(scale(ball.v, t), scale(a, 0.5 * t * t)));
    ball.v = add(ball.v, scale(a, t));
    if (ball.state === 2) {
      ball.w[0] += (2.5 / ball.r) * a[1] * t;
      ball.w[1] -= (2.5 / ball.r) * a[0] * t;
    } else if (ball.state === 3) {
      ball.w[0] = -ball.v[1] / ball.r;
      ball.w[1] = ball.v[0] / ball.r;
    }
    if (ball.state !== 4)
      ball.w[2] =
        Math.sign(ball.w[2]) *
        Math.max(0, Math.abs(ball.w[2]) - spinRate(profile) * t);
    remaining -= t;
    if (t >= transition - 1e-12) {
      if (ball.state === 2) {
        ball.state = 3;
        ball.w[0] = -ball.v[1] / ball.r;
        ball.w[1] = ball.v[0] / ball.r;
      } else if (ball.state === 3) {
        ball.state = ball.w[2] === 0 ? 0 : 1;
        ball.v = [0, 0, 0];
        ball.w[0] = 0;
        ball.w[1] = 0;
      } else {
        ball.state = 0;
        ball.w = [0, 0, 0];
      }
    }
  }
}
export function strikeCue(ball, cue, profile) {
  const a = cue.tipOffset.x,
    b = cue.tipOffset.y,
    theta = (cue.elevation * Math.PI) / 180;
  const phi = Math.atan2(cue.direction.x, cue.direction.z),
    c = Math.sqrt(1 - a * a - b * b);
  const ca = a * ball.r,
    cc = (Math.cos(theta) * c - Math.sin(theta) * b) * ball.r;
  const cb = (Math.sin(theta) * c + Math.cos(theta) * b) * ball.r;
  const Im = 0.4 * ball.r ** 2;
  const speed =
    (2 * cue.speed) /
    (1 +
      ball.m / profile.cue.mass +
      (ca ** 2 +
        (cb * Math.cos(theta)) ** 2 +
        (cc * Math.sin(theta)) ** 2 -
        2 * cb * cc * Math.cos(theta) * Math.sin(theta)) /
        Im);
  const wLocal = scale(
    [
      -cc * Math.sin(theta) + cb * Math.cos(theta),
      ca * Math.sin(theta),
      -ca * Math.cos(theta),
    ],
    speed / Im,
  );
  const squirt = -Math.atan2(
    2.5 * a * Math.sqrt(1 - a * a),
    1 + ball.m / profile.cue.endMass + 2.5 * (1 - a * a),
  );
  ball.v = rotate(
    rotate([0, -speed * Math.cos(theta), 0], phi + Math.PI / 2),
    squirt,
  );
  ball.w = rotate(wLocal, phi + Math.PI / 2);
  classify(ball);
}
export function ballCollision(one, two, profile) {
  const theta = Math.atan2(two.p[1] - one.p[1], two.p[0] - one.p[0]);
  let v1 = rotate(one.v, -theta),
    v2 = rotate(two.v, -theta),
    w1 = rotate(one.w, -theta),
    w2 = rotate(two.w, -theta);
  const e = profile.ball.ballRestitution,
    R = one.r,
    n = [1, 0, 0];
  const vn1 = 0.5 * ((1 - e) * v1[0] + (1 + e) * v2[0]),
    vn2 = 0.5 * ((1 + e) * v1[0] + (1 - e) * v2[0]);
  v1[0] = v2[0] = w1[0] = w2[0] = 0;
  const surface1 = add(v1, cross(w1, [R, 0, 0])),
    surface2 = add(v2, cross(w2, [-R, 0, 0]));
  const relative = sub(surface1, surface2),
    s = norm(relative);
  const mu = 0.009951 + 0.108 * Math.exp(-1.088 * s);
  let dv = scale(unit(relative), -mu * Math.abs(vn2 - vn1));
  let dw = scale(cross(n, dv), 2.5 / R);
  const candidate = sub(
    add(add(v1, dv), cross(add(w1, dw), [R, 0, 0])),
    add(sub(v2, dv), cross(add(w2, dw), [-R, 0, 0])),
  );
  if (s < EPS || dot(relative, candidate) <= 0) {
    dv = scale(add(sub(v1, v2), scale(cross(add(w1, w2), n), R)), -1 / 7);
    dw = scale(add(scale(cross(n, sub(v1, v2)), 1 / R), add(w1, w2)), -5 / 14);
  }
  const result1 = add(v1, dv),
    result2 = sub(v2, dv),
    spin1 = add(w1, dw),
    spin2 = add(w2, dw);
  result1[0] = vn1;
  result2[0] = vn2;
  spin1[0] = rotate(one.w, -theta)[0];
  spin2[0] = rotate(two.w, -theta)[0];
  one.v = rotate(result1, theta);
  two.v = rotate(result2, theta);
  one.v[2] = two.v[2] = 0;
  one.w = rotate(spin1, theta);
  two.w = rotate(spin2, theta);
  classify(one);
  classify(two);
}
// Han (2005), Dynamics in Carom and Three Cushion Billiards, equations 14–23.
export function cushionCollision(ball, normal, profile) {
  const psi = Math.atan2(normal[1], normal[0]),
    v = rotate(ball.v, -psi),
    w = rotate(ball.w, -psi);
  if (v[0] <= 0) return;
  const R = ball.r,
    m = ball.m,
    s = Math.min(1, Math.max(-1, profile.table.cushionHeight / R - 1));
  const c = Math.sqrt(1 - s * s),
    sx = v[0] * s + R * w[1],
    sy = -v[1] - R * w[2] * c + R * w[0] * s;
  const pn = (1 + profile.ball.cushionRestitution) * v[0] * c * m;
  const relative = Math.hypot(sx, sy),
    A = 3.5 / m;
  const amount =
    relative / A <= profile.ball.cushionFriction * pn
      ? 1 / A
      : (profile.ball.cushionFriction * pn) / relative;
  const px = sx * amount,
    py = sy * amount,
    PX = -px * s - pn * c,
    PY = py,
    PZ = px * c - pn * s,
    I = 0.4 * m * R * R;
  v[0] += PX / m;
  v[1] += PY / m;
  w[0] += (-R / I) * PY * s;
  w[1] += (R / I) * (PX * s - PZ * c);
  w[2] += (R / I) * PY * c;
  ball.v = rotate(v, psi);
  ball.w = rotate(w, psi);
  classify(ball);
}
export function energy(ball) {
  return (
    0.5 * ball.m * dot(ball.v, ball.v) +
    0.2 * ball.m * ball.r ** 2 * dot(ball.w, ball.w)
  );
}

import { horizontalError } from "./firstPersonRig.js";
import { initialVelocity } from "./aimDiagnostics.js";
import { solveShot } from "./shotConstraints.js";
import * as THREE from "../vendor/three.module.min.js";
import {
  add,
  mul,
  rightOf,
  perimeterPoint,
  localToWorld,
  handVolumes,
} from "./posture.js";
export class DebugView {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.materials = [];
    this.lastKey = "";
    this.directionKey = "";
    this.directionSamples = [];
  }
  inspectCamera(camera, actualFeet) {
    const input = this.input;
    if (!this.group.visible || !input?.g.frame) {
      if (this.hud) this.hud.hidden = true;
      this.metrics = null;
      return;
    }
    const { g, tip, profile, speed } = input,
      f = g.frame,
      actual = new THREE.Vector3();
    camera.updateMatrixWorld(true);
    camera.getWorldDirection(actual);
    const v = initialVelocity(f, tip, g.elevation, speed, profile);
    this.metrics = {
      blocked: g.blocked,
      aim: f.direction,
      camera: { x: actual.x, y: actual.y, z: actual.z },
      cue: f.axis,
      cameraYawError: horizontalError(actual, f.direction),
      cueYawError: horizontalError(f.axis, f.direction),
      initialVelocity: v,
      initialYawDeflection: horizontalError(v, f.direction),
      eye: camera.position.toArray(),
      feet: actualFeet,
      targetFeet: g.bridge?.body.feet,
      bridge: g.bridge?.support,
    };
    if (!this.hud) {
      this.hud = document.createElement("canvas");
      this.hud.width = 340;
      this.hud.height = 300;
      this.hud.setAttribute(
        "aria-label",
        "조준 기하 진단: 위에서 본 좌표 도식",
      );
      this.hud.style.cssText =
        "position:fixed;right:14px;top:62px;width:340px;max-width:45vw;height:auto;pointer-events:none;z-index:10;background:#08151fef;border:1px solid #647b87;border-radius:8px";
      document.body.append(this.hud);
    }
    this.hud.hidden = false;
    const ctx = this.hud.getContext("2d");
    ctx.clearRect(0, 0, 340, 300);
    const feet = actualFeet || g.bridge?.body.feet || f.eye,
      points = [
        feet,
        f.eye,
        f.origin,
        {
          x: -profile.table.length / 2 - 0.15,
          z: -profile.table.width / 2 - 0.15,
        },
        {
          x: profile.table.length / 2 + 0.15,
          z: profile.table.width / 2 + 0.15,
        },
      ];
    const xs = points.map((p) => p.x),
      zs = points.map((p) => p.z),
      xmin = Math.min(...xs) - 0.15,
      zmin = Math.min(...zs) - 0.15,
      scale = Math.min(
        310 / (Math.max(...xs) - xmin + 0.15),
        185 / (Math.max(...zs) - zmin + 0.15),
      );
    const xy = (p) => [15 + (p.x - xmin) * scale, 28 + (p.z - zmin) * scale];
    const line = (a, b, color) => {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(...xy(a));
      ctx.lineTo(...xy(b));
      ctx.stroke();
    };
    const mark = (p, color, label) => {
      const [x, y] = xy(p);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = "11px sans-serif";
      ctx.fillText(label, x + 5, y - 4);
    };
    const arrow = (p, d, color) => {
      const n = Math.hypot(d.x, d.z) || 1,
        q = { x: p.x + (d.x / n) * 0.45, z: p.z + (d.z / n) * 0.45 };
      line(p, q, color);
      mark(q, color, "");
    };
    ctx.lineWidth = 1;
    const l = profile.table.length / 2,
      w = profile.table.width / 2,
      corners = [
        { x: -l, z: -w },
        { x: l, z: -w },
        { x: l, z: w },
        { x: -l, z: w },
      ];
    corners.forEach((p, i) => line(p, corners[(i + 1) % 4], "#4e7685"));
    input.balls.forEach((b) =>
      mark(b.position, "#ddd", b.id === "white" ? "수구" : ""),
    );
    mark(feet, "#ecc17c", "발");
    mark({ x: camera.position.x, z: camera.position.z }, "#8cbdff", "눈");
    if (g.bridge) mark(g.bridge.support, "#ff99d4", "지지");
    arrow(f.origin, f.direction, "#fff");
    arrow(f.origin, f.axis, "#ffd071");
    arrow(camera.position, actual, "#73aaff");
    arrow(input.balls[0].position, v, "#67edba");
    ctx.font = "12px sans-serif";
    ctx.fillStyle = "#fff";
    ctx.fillText(
      g.blocked
        ? "자세 불가 · 요청한 축 / 실제 눈·발"
        : "흰 조준 / 노랑 큐 / 파랑 눈 / 초록 v₀",
      10,
      17,
    );
    ctx.fillText(
      `카메라↔조준 ${this.metrics.cameraYawError.toFixed(6)}°`,
      10,
      237,
    );
    ctx.fillText(`큐↔조준 ${this.metrics.cueYawError.toFixed(6)}°`, 10, 255);
    ctx.fillText(
      `물리 초기 편향 ${this.metrics.initialYawDeflection.toFixed(4)}°`,
      10,
      273,
    );
    ctx.fillText("일어선 상태의 눈 방향은 자유 · v₀는 충격 직후", 10, 291);
  }
  clear() {
    while (this.group.children.length) {
      const child = this.group.children[0];
      this.group.remove(child);
      child.geometry?.dispose();
      child.material?.dispose();
    }
  }
  line(points, color = 0x88ddba) {
    const geometry = new THREE.BufferGeometry().setFromPoints(
      points.map((p) => new THREE.Vector3(p.x, p.y, p.z)),
    );
    this.group.add(
      new THREE.Line(
        geometry,
        new THREE.LineBasicMaterial({
          color,
          depthTest: false,
          transparent: true,
          opacity: 0.75,
        }),
      ),
    );
  }
  circle(center, r, color, plane = "xz") {
    const points = [];
    for (let i = 0; i <= 48; i++) {
      const a = (i * Math.PI) / 24;
      points.push({
        x: center.x + r * Math.cos(a),
        y: center.y + (plane === "xy" ? r * Math.sin(a) : 0),
        z: center.z + (plane === "xz" ? r * Math.sin(a) : 0),
      });
    }
    this.line(points, color);
  }
  update({
    enabled,
    geometry: g,
    direction,
    balls,
    profile,
    human,
    trajectory,
    elapsed = 0,
    tip = { x: 0, y: 0 },
    handedness = 1,
    speed = 1,
  }) {
    this.input = {
      g,
      direction,
      balls,
      profile,
      human,
      tip,
      handedness,
      speed,
    };
    if (this.hud) this.hud.hidden = !enabled;
    this.group.visible = enabled;
    if (!enabled) return;
    const key = JSON.stringify([
      g.contact,
      g.elevation,
      g.bridge?.body.feet,
      direction,
      trajectory?.shotId,
      Math.floor(elapsed * 5),
    ]);
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.clear();
    const ring = [];
    const total =
      2 *
      (profile.table.length +
        profile.table.width +
        4 * (profile.table.railWidth + human.footClearance));
    for (let t = 0; t <= total; t += 0.04) {
      const p = perimeterPoint(t, profile.table, human.footClearance);
      p.y = 0.004;
      ring.push(p);
    }
    this.line(ring, 0x68b7dc);
    if (g.bridge) {
      const b = g.bridge.body;
      this.circle({ ...b.feet, y: 0.003 }, human.bodyRadius, 0xe9c388);
      this.line([b.feet, b.pelvis, b.shoulders], 0xe9c388);
      this.circle(b.bridgeShoulder, human.armReach, 0x80d7ae);
      this.circle(b.gripShoulder, human.armReach, 0x80b7ff);
      this.line([b.bridgeShoulder, g.bridge.wrist], 0x80d7ae);
      this.line([b.gripShoulder, b.grip], 0x80b7ff);
      for (const c of g.candidates || [])
        this.circle(c.support, 0.015, 0xeecc88);
      for (const v of handVolumes(g.bridge.pose))
        this.line(
          [
            localToWorld(v.a, g.bridge.anchor, direction),
            localToWorld(v.b, g.bridge.anchor, direction),
          ],
          0xffca9d,
        );
    }
    const directionKey = JSON.stringify([
      balls.map((b) => [b.id, b.position.x, b.position.z]),
      tip,
      g.elevation,
      handedness,
    ]);
    if (directionKey !== this.directionKey) {
      const ball = balls.find((b) => b.id === "white");
      this.directionSamples = [];
      this.directionKey = directionKey;
    }
    // Bound developer work per update; never run 48 posture searches in one frame.
    if (this.directionSamples.length < 48) {
      const i = this.directionSamples.length,
        angle = (i * Math.PI) / 24,
        d = { x: Math.sin(angle), z: Math.cos(angle) };
      const ball = balls.find((b) => b.id === "white");
      const allowed = !solveShot({
        ball,
        balls,
        direction: d,
        tip,
        requestedElevation: g.elevation,
        profile,
        human,
        handedness,
        computeRange: false,
      }).blocked;
      this.directionSamples.push({ d, allowed });
    }
    const origin = balls.find((b) => b.id === "white").position;
    for (const { d, allowed } of this.directionSamples)
      this.line(
        [
          { x: origin.x + d.x * 0.12, y: 0.003, z: origin.z + d.z * 0.12 },
          { x: origin.x + d.x * 0.19, y: 0.003, z: origin.z + d.z * 0.19 },
        ],
        allowed ? 0x77caa7 : 0xd37565,
      );
    const back = mul(g.axis, -1),
      r = rightOf(direction);
    for (const offset of [-1, 1])
      this.line(
        [
          add(
            add(g.cueOrigin || g.contact, mul(back, -(g.maxFollow || 0))),
            mul(r, offset * profile.cue.shaftRadius),
          ),
          add(
            add(
              g.cueOrigin || g.contact,
              mul(back, profile.cue.length + (g.maxBack || 0)),
            ),
            mul(r, offset * profile.cue.buttRadius),
          ),
        ],
        0xf3c66b,
      );
    for (const ball of balls) {
      const p = ball.position;
      this.line(
        [
          p,
          {
            x: p.x + ball.velocity.x * 0.22,
            y: p.y + ball.velocity.y * 0.22,
            z: p.z + ball.velocity.z * 0.22,
          },
        ],
        0x80ffad,
      );
      this.line(
        [
          p,
          {
            x: p.x + ball.angularVelocity.x * 0.002,
            y: p.y + ball.angularVelocity.y * 0.002,
            z: p.z + ball.angularVelocity.z * 0.002,
          },
        ],
        0xcb91ff,
      );
      const slip = {
        x: ball.velocity.x - ball.radius * ball.angularVelocity.z,
        y: 0,
        z: ball.velocity.z + ball.radius * ball.angularVelocity.x,
      };
      const n = Math.hypot(slip.x, slip.z) || 1;
      this.line(
        [
          p,
          {
            x: p.x - (slip.x / n) * 0.12,
            y: 0.004,
            z: p.z - (slip.z / n) * 0.12,
          },
        ],
        0xff8877,
      );
    }
    if (trajectory)
      for (const ball of balls)
        this.line(
          trajectory.frames
            .filter((_, i) => i % 3 === 0)
            .map((f) => f.balls.find((b) => b.id === ball.id))
            .filter(Boolean),
          ball.id === "white" ? 0xf4e9ce : 0xb76868,
        );
  }
}

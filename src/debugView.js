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
  }) {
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
      for (let i = 0; i < 48; i++) {
        const angle = (i * Math.PI) / 24,
          d = { x: Math.sin(angle), z: Math.cos(angle) };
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
      this.directionKey = directionKey;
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

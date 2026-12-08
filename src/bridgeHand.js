import * as THREE from "../vendor/three.module.min.js";
import { localToWorld } from "./posture.js";

// Lightweight hand-only articulation. No body, skeleton, rig or full-body IK.
export class BridgeHand {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    const textureCanvas = document.createElement("canvas");
    textureCanvas.width = textureCanvas.height = 128;
    const ctx = textureCanvas.getContext("2d"),
      pixels = ctx.createImageData(128, 128);
    let seed = 831;
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const n = (seed / 4294967296 - 0.5) * 8;
      pixels.data[i] = 201 + n;
      pixels.data[i + 1] = 145 + n;
      pixels.data[i + 2] = 113 + n;
      pixels.data[i + 3] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
    const skinMap = new THREE.CanvasTexture(textureCanvas);
    skinMap.colorSpace = THREE.SRGBColorSpace;
    this.skin = new THREE.MeshStandardMaterial({
      map: skinMap,
      roughness: 0.72,
    });
    this.nail = new THREE.MeshStandardMaterial({
      color: 0xe2b29a,
      roughness: 0.6,
    });
    const sphere = new THREE.SphereGeometry(1, 16, 12);
    this.palm = new THREE.Mesh(sphere, this.skin);
    this.palm.scale.set(0.036, 0.014, 0.044);
    this.group.add(this.palm);
    this.wrist = new THREE.Mesh(sphere, this.skin);
    this.wrist.scale.set(0.023, 0.012, 0.034);
    this.group.add(this.wrist);
    this.fingers = [];
    for (let f = 0; f < 5; f++) {
      const segments = [],
        joints = [];
      for (let j = 0; j < 4; j++) {
        const joint = new THREE.Mesh(sphere, this.skin);
        joint.scale.setScalar(j === 0 ? 0.009 : 0.007);
        this.group.add(joint);
        joints.push(joint);
        if (j < 3) {
          const bone = new THREE.Mesh(
            new THREE.CylinderGeometry(
              j === 0 ? 0.008 : 0.0065,
              j === 0 ? 0.009 : 0.007,
              1,
              12,
            ),
            this.skin,
          );
          this.group.add(bone);
          segments.push(bone);
        }
      }
      const nail = new THREE.Mesh(sphere, this.nail);
      nail.scale.set(0.0045, 0.001, 0.008);
      this.group.add(nail);
      this.fingers.push({ joints, segments, nail });
    }
    this.group.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    this.initialized = false;
  }
  update(bridge, direction, dt, visible = true, withdraw = 0) {
    this.group.visible = visible && !!bridge;
    if (!bridge) return;
    const mix = this.initialized ? 1 - Math.exp(-dt * 18) : 1;
    const world = (p) => {
      const q = localToWorld(p, bridge.anchor, direction);
      return new THREE.Vector3(
        q.x - direction.x * withdraw * 0.12,
        q.y + withdraw * 0.09,
        q.z - direction.z * withdraw * 0.12,
      );
    };
    const set = (mesh, p) => mesh.position.lerp(world(p), mix);
    set(this.palm, bridge.pose.palm);
    set(this.wrist, bridge.pose.wrist);
    const rotation = Math.atan2(direction.x, direction.z);
    this.palm.rotation.y = this.wrist.rotation.y = rotation;
    bridge.pose.fingers.forEach((finger, f) => {
      const view = this.fingers[f];
      finger.forEach((p, j) => set(view.joints[j], p));
      for (let j = 0; j < 3; j++) {
        const a = view.joints[j].position,
          b = view.joints[j + 1].position,
          delta = b.clone().sub(a);
        view.segments[j].position.copy(a).add(b).multiplyScalar(0.5);
        view.segments[j].scale.y = delta.length();
        view.segments[j].quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          delta.normalize(),
        );
      }
      const end = view.joints[3].position;
      view.nail.position.copy(end);
      view.nail.position.y += 0.006;
      view.nail.rotation.y = rotation;
    });
    this.initialized = true;
  }
}

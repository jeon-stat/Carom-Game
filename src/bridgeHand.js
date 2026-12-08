import * as THREE from "../vendor/three.module.min.js";
import { GLTFLoader } from "../vendor/addons/GLTFLoader.js";
import { handRigData } from "./handRigData.js";
import { localToWorld } from "./posture.js";

export class BridgeHand {
  static async create(scene, profile) {
    const asset = await new GLTFLoader().loadAsync(
      new URL("../assets/models/bridge-hand.glb", import.meta.url).href,
    );
    return new BridgeHand(scene, asset, profile);
  }
  constructor(scene, asset, profile) {
    this.profile = profile;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.group.add(asset.scene);
    this.mesh = null;
    asset.scene.traverse((o) => {
      if (o.isSkinnedMesh) this.mesh = o;
    });
    this.bones = this.mesh.skeleton.bones;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.material = new THREE.MeshPhysicalMaterial({
      color: 0xb68468,
      roughness: 0.63,
      metalness: 0,
      clearcoat: 0.04,
      clearcoatRoughness: 0.5,
    });
    this.basePositions = this.mesh.geometry.attributes.position.array.slice();
    this.forearmRim = [];
    for (let i = 0; i < this.basePositions.length / 3; i++)
      if (
        this.basePositions[i * 3 + 2] <
        handRigData.wristPlane - handRigData.forearmLength + 0.001
      )
        this.forearmRim.push(i);
    this.mesh.material.side = THREE.FrontSide;
    this.initialized = false;
    this.diagnostics = null;
  }
  update(
    bridge,
    direction,
    dt,
    visible = true,
    withdraw = 0,
    strokeOffset = 0,
  ) {
    this.group.visible = visible && !!bridge;
    if (!bridge) return;
    const pose = bridge.pose,
      hand = pose.handedness || 1,
      mix = 1;
    this.group.position.set(
      bridge.anchor.x - direction.x * withdraw * 0.12,
      bridge.anchor.y + withdraw * 0.09,
      bridge.anchor.z - direction.z * withdraw * 0.12,
    );
    this.group.rotation.y = Math.atan2(direction.x, direction.z);
    this.group.scale.set(-hand, 1, 1);
    this.strokeOffset = strokeOffset;
    const poseKey = JSON.stringify([
      strokeOffset,
      pose,
      bridge.body.elbow,
      direction,
      bridge.anchor,
    ]);
    if (poseKey === this.poseKey) {
      this.group.updateMatrixWorld(true);
      return;
    }
    this.poseKey = poseKey;
    const wrist = new THREE.Vector3(
        pose.wrist.x * hand,
        pose.wrist.y,
        pose.wrist.z,
      ),
      qPalm = new THREE.Quaternion(...pose.palmRotation),
      inverse = qPalm.clone().invert();
    this.bones[0].position.lerp(wrist, mix);
    this.bones[0].quaternion.slerp(qPalm, mix);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(qPalm);
    const set = (index, head, tail, normal = up) => {
      const y = tail.clone().sub(head).normalize(),
        z = normal.clone().addScaledVector(y, -normal.dot(y)).normalize();
      if (z.lengthSq() < 0.1) z.set(1, 0, 0);
      const x = new THREE.Vector3().crossVectors(y, z).normalize();
      z.crossVectors(x, y);
      const q = new THREE.Quaternion()
        .setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
        .premultiply(inverse);
      const p = head.clone().sub(wrist).applyQuaternion(inverse),
        bone = this.bones[index];
      bone.position.lerp(p, mix);
      bone.quaternion.slerp(q, mix);
    };
    ["index", "middle", "ring", "pinky", "thumb"].forEach((name, f) => {
      const joints = pose.fingers[f].map(
        (p) => new THREE.Vector3(p.x * hand, p.y, p.z),
      );
      handRigData.fingers[name].indices.forEach((index, i) => {
        let normal =
          name === "thumb"
            ? new THREE.Vector3(0.45, 1, 0).applyQuaternion(qPalm)
            : up;
        if (name === "index" && bridge.type === "closed") {
          const channel = new THREE.Vector3(
              pose.channel.origin.x * hand,
              pose.channel.origin.y,
              pose.channel.origin.z,
            ),
            a = new THREE.Vector3(
              pose.channel.axis.x,
              pose.channel.axis.y,
              pose.channel.axis.z,
            );
          normal = joints[i]
            .clone()
            .add(joints[i + 1])
            .multiplyScalar(0.5)
            .sub(channel);
          normal.addScaledVector(a, -normal.dot(a)).normalize();
        }
        set(index, joints[i], joints[i + 1], normal);
      });
    });
    const wristWorld = localToWorld(pose.wrist, bridge.anchor, direction),
      r = { x: -direction.z, z: direction.x };
    const endWorld = bridge.body.elbow || bridge.body.bridgeShoulder;
    const delta = new THREE.Vector3(
      (endWorld.x - wristWorld.x) * r.x * hand +
        (endWorld.z - wristWorld.z) * r.z * hand,
      endWorld.y - wristWorld.y,
      (endWorld.x - wristWorld.x) * direction.x +
        (endWorld.z - wristWorld.z) * direction.z,
    ).normalize();
    // Forearm's bind direction is -Z, so orient that axis toward the shoulder.
    const qArm = new THREE.Quaternion()
      .setFromUnitVectors(new THREE.Vector3(0, 0, -1), delta)
      .premultiply(inverse);
    this.bones[16].position.lerp(new THREE.Vector3(), mix);
    this.bones[16].quaternion.slerp(qArm, mix);
    this.group.updateMatrixWorld(true);
    this.mesh.skeleton.update();
    this.correctContact(bridge);
    this.initialized = true;
  }
  // Pose-space contact corrective, bounded to 5 mm of soft tissue. This
  // changes the shared skinned surface, never camera position or depth testing.
  correctContact(bridge) {
    const profile = this.profile;
    if (!profile) return;
    const geometry = this.mesh.geometry,
      position = geometry.attributes.position;
    position.array.set(this.basePositions);
    const indices = geometry.attributes.skinIndex,
      weights = geometry.attributes.skinWeight;
    const origin = new THREE.Vector3(
        bridge.contact.x,
        bridge.contact.y,
        bridge.contact.z,
      ),
      axis = new THREE.Vector3(bridge.axis.x, bridge.axis.y, bridge.axis.z);
    const point = new THREE.Vector3(),
      delta = new THREE.Vector3(),
      target = new THREE.Vector3(),
      local = new THREE.Vector3(),
      matrix = new THREE.Matrix4(),
      boneMatrix = new THREE.Matrix4(),
      inverseWorld = this.mesh.matrixWorld.clone().invert();
    let max = 0,
      limited = 0;
    for (let i = 0; i < position.count; i++) {
      this.mesh.getVertexPosition(i, point);
      point.applyMatrix4(this.mesh.matrixWorld);
      target.copy(point);
      delta.copy(point).sub(origin);
      const s = -delta.dot(axis),
        radial = delta.addScaledVector(axis, s),
        radius =
          profile.cue.shaftRadius +
          ((profile.cue.buttRadius - profile.cue.shaftRadius) *
            (s - this.strokeOffset)) /
            profile.cue.length;
      // A small contact patch on the thumb/index web receives the shaft.
      const nearSupport = Math.abs(s - bridge.length) < 0.085;
      if (s > 0.02 && s < profile.cue.length) {
        const gap = radial.length() - radius;
        if ((gap < 0 || (nearSupport && gap < 0.0025)) && gap > -0.005) {
          target.addScaledVector(radial.normalize(), 0.00015 - gap);
        } else if (gap <= -0.005) limited++;
      }
      const rail =
        Math.abs(target.x) >= profile.table.length / 2 ||
        Math.abs(target.z) >= profile.table.width / 2;
      if (
        Math.abs(target.x) <=
          profile.table.length / 2 + profile.table.railWidth &&
        Math.abs(target.z) <= profile.table.width / 2 + profile.table.railWidth
      ) {
        const floor = rail ? profile.table.cushionHeight : 0;
        if (target.y < floor && target.y > floor - 0.0031)
          target.y = floor + 0.0001;
      }
      const deformation = target.distanceTo(point);
      if (deformation < 1e-7) continue;
      max = Math.max(max, deformation);
      // Invert the exact linear blend skinning transform for this vertex.
      matrix.elements.fill(0);
      for (let k = 0; k < 4; k++) {
        const index = indices.array[i * 4 + k],
          weight = weights.array[i * 4 + k];
        if (!weight) continue;
        boneMatrix.fromArray(this.mesh.skeleton.boneMatrices, index * 16);
        for (let n = 0; n < 16; n++)
          matrix.elements[n] += weight * boneMatrix.elements[n];
      }
      matrix
        .premultiply(this.mesh.bindMatrixInverse)
        .multiply(this.mesh.bindMatrix)
        .invert();
      local.copy(target).applyMatrix4(inverseWorld).applyMatrix4(matrix);
      position.setXYZ(i, local.x, local.y, local.z);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    this.contactCorrection = { maximum: max, limited };
    this.diagnostics = null;
  }
  applyFirstPersonVisibility(camera) {
    if (!this.group.visible) return;
    // Never expose an amputated end or move the eye to conceal it. Some rail /
    // high poses render the cue alone; the supported hand remains in geometry.
    camera.updateMatrixWorld(true);
    this.group.updateMatrixWorld(true);
    const point = new THREE.Vector3();
    let cutVisible = false;
    for (const vertex of this.forearmRim) {
      this.mesh.getVertexPosition(vertex, point);
      point.applyMatrix4(this.mesh.matrixWorld).project(camera);
      if (
        point.z > -1 &&
        point.z < 1 &&
        Math.abs(point.x) < 1.02 &&
        Math.abs(point.y) < 1.02
      ) {
        cutVisible = true;
        break;
      }
    }
    this.visibilityReason = cutVisible ? "forearm-end-in-view" : "eye-view";
    if (cutVisible) this.group.visible = false;
  }
  inspect(bridge, direction, balls, profile) {
    if (!bridge) return null;
    this.group.updateMatrixWorld(true);
    this.mesh.skeleton.update();
    let minCloth = Infinity,
      minBall = Infinity,
      minCue = Infinity,
      worstCue = null,
      worstSurface = null;
    const at = new THREE.Vector3(),
      a = new THREE.Vector3(
        bridge.contact.x,
        bridge.contact.y,
        bridge.contact.z,
      ),
      axis = new THREE.Vector3(bridge.axis.x, bridge.axis.y, bridge.axis.z);
    for (let i = 0; i < this.mesh.geometry.attributes.position.count; i++) {
      this.mesh.getVertexPosition(i, at);
      at.applyMatrix4(this.mesh.matrixWorld);
      const rail =
        Math.abs(at.x) >= profile.table.length / 2 ||
        Math.abs(at.z) >= profile.table.width / 2;
      if (
        Math.abs(at.x) <= profile.table.length / 2 + profile.table.railWidth &&
        Math.abs(at.z) <= profile.table.width / 2 + profile.table.railWidth
      ) {
        const clear = at.y - (rail ? profile.table.cushionHeight : 0);
        if (clear < minCloth) {
          minCloth = clear;
          worstSurface = {
            vertex: i,
            point: at.toArray(),
            joints: Array.from(
              this.mesh.geometry.attributes.skinIndex.array.slice(
                i * 4,
                i * 4 + 4,
              ),
            ),
          };
        }
      }
      for (const b of balls)
        minBall = Math.min(
          minBall,
          at.distanceTo(
            new THREE.Vector3(b.position.x, b.radius, b.position.z),
          ) - b.radius,
        );
      const delta = at.clone().sub(a),
        s = -delta.dot(axis);
      if (s >= 0.02 && s <= profile.cue.length) {
        const radial = delta.addScaledVector(axis, s).length(),
          radius =
            profile.cue.shaftRadius +
            ((profile.cue.buttRadius - profile.cue.shaftRadius) *
              (s - this.strokeOffset)) /
              profile.cue.length;
        if (radial - radius < minCue) {
          minCue = radial - radius;
          worstCue = {
            vertex: i,
            point: at.toArray(),
            joints: Array.from(
              this.mesh.geometry.attributes.skinIndex.array.slice(
                i * 4,
                i * 4 + 4,
              ),
            ),
          };
        }
      }
    }
    return (this.diagnostics = {
      minSurfaceClearance: minCloth,
      minBallClearance: minBall,
      minCueClearance: minCue,
      worstCue,
      worstSurface,
      vertices: this.mesh.geometry.attributes.position.count,
      correction: this.contactCorrection,
      source: handRigData.source,
    });
  }
}

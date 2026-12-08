// Offline conversion of the CC0 Innerscene/MakeHuman anatomical hand.
// Input is data only. Re-centres the existing skin, preserves skin weights,
// replaces the wrist cap with a connected, smoothly weighted partial forearm.
import { readFileSync, writeFileSync } from "node:fs";
import * as T from "../../vendor/three.module.min.js";
import { GLTFLoader } from "../../vendor/addons/GLTFLoader.js";
const bytes = readFileSync(process.argv[2]);
const asset = await new GLTFLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  "",
);
asset.scene.updateMatrixWorld(true);
let mesh;
asset.scene.traverse((o) => {
  if (o.isSkinnedMesh) mesh = o;
});
mesh.skeleton.update();
const bones = mesh.skeleton.bones,
  handInverse = bones[0].matrixWorld.clone().invert(),
  a = Math.atan(0.7),
  c = Math.cos(a),
  s = Math.sin(a);
const canonical = new T.Matrix4()
  .set(c, 0, s, 0, s, 0, -c, 0, 0, 1, 0, 0, 0, 0, 0, 1)
  .multiply(handInverse);
const vertices = [];
for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
  const p = mesh
    .getVertexPosition(i, new T.Vector3())
    .applyMatrix4(mesh.matrixWorld)
    .applyMatrix4(canonical);
  vertices.push({
    p: p.toArray(),
    uv: [
      mesh.geometry.attributes.uv.getX(i),
      mesh.geometry.attributes.uv.getY(i),
    ],
    j: [0, 1, 2, 3].map(
      (k) => mesh.geometry.attributes.skinIndex.array[i * 4 + k],
    ),
    w: [0, 1, 2, 3].map(
      (k) => mesh.geometry.attributes.skinWeight.array[i * 4 + k],
    ),
  });
}
const heads = bones.map((b) =>
  b.getWorldPosition(new T.Vector3()).applyMatrix4(canonical),
);
const tips = bones.map((b, i) => {
  if (!i) return new T.Vector3(0, 0, 0.09);
  const d = new T.Vector3(0, 1, 0)
    .transformDirection(b.matrixWorld)
    .transformDirection(canonical);
  const projections = vertices
    .filter((v) => v.j.some((j, k) => j === i && v.w[k] > 0.5))
    .map((v) => new T.Vector3(...v.p).sub(heads[i]).dot(d));
  const length = Math.max(0.014, Math.min(0.03, Math.max(...projections)));
  return heads[i].clone().addScaledVector(d, length);
});
const scale = 0.185 / tips[bones.findIndex((b) => b.name === "middle_03_r")].z;
vertices.forEach((v) => (v.p = v.p.map((x) => x * scale)));
heads.forEach((p) => p.multiplyScalar(scale));
tips.forEach((p) => p.multiplyScalar(scale));
const frames = bones.map((b, i) => {
  const end =
    i === 0
      ? new T.Vector3(0, 0, 0.1)
      : b.children.length
        ? heads[bones.indexOf(b.children[0])]
        : tips[i];
  const y = end.clone().sub(heads[i]).normalize(),
    z = new T.Vector3(0, 1, 0).addScaledVector(y, -y.y).normalize(),
    x = new T.Vector3().crossVectors(y, z).normalize();
  z.crossVectors(x, y);
  const mat =
    i === 0
      ? new T.Matrix4()
      : new T.Matrix4().makeBasis(x, y, z).setPosition(heads[i]);
  return {
    name: b.name,
    head: heads[i].toArray(),
    tail: end.toArray(),
    quaternion: new T.Quaternion().setFromRotationMatrix(mat).toArray(),
    inverse: mat.clone().invert().toArray(),
  };
});
// Clip every face at a transverse wrist plane. Interpolate positions, UVs and
// original blend weights on crossing edges instead of placing a separate tube.
const cut = 0.018,
  output = [],
  indices = [],
  weld = new Map(),
  rim = new Map();
function blend(a, b, t) {
  const weights = new Map();
  for (let k = 0; k < 4; k++) {
    weights.set(a.j[k], (weights.get(a.j[k]) || 0) + a.w[k] * (1 - t));
    weights.set(b.j[k], (weights.get(b.j[k]) || 0) + b.w[k] * t);
  }
  const top = [...weights].sort((a, b) => b[1] - a[1]).slice(0, 4);
  while (top.length < 4) top.push([0, 0]);
  const sum = top.reduce((s, a) => s + a[1], 0);
  return {
    p: a.p.map((v, i) => v + (b.p[i] - v) * t),
    uv: a.uv.map((v, i) => v + (b.uv[i] - v) * t),
    j: top.map((a) => a[0]),
    w: top.map((a) => a[1] / sum),
  };
}
function add(v) {
  const key =
    v.p.map((x) => x.toFixed(7)).join(",") +
    "|" +
    v.uv.map((x) => x.toFixed(5)).join(",");
  if (weld.has(key)) return weld.get(key);
  const i = output.length;
  output.push(v);
  weld.set(key, i);
  return i;
}
const sourceIndex = mesh.geometry.index.array;
for (let i = 0; i < sourceIndex.length; i += 3) {
  const face = [0, 1, 2].map((k) => vertices[sourceIndex[i + k]]),
    poly = [];
  for (let j = 0; j < 3; j++) {
    const a = face[j],
      b = face[(j + 1) % 3],
      insideA = a.p[2] >= cut,
      insideB = b.p[2] >= cut;
    if (insideA) poly.push(a);
    if (insideA !== insideB) {
      const v = blend(a, b, (cut - a.p[2]) / (b.p[2] - a.p[2]));
      poly.push(v);
      rim.set(v.p.map((x) => x.toFixed(7)).join(","), v);
    }
  }
  // Palm side faces down; preserve anatomical surface winding.
  for (let k = 1; k < poly.length - 1; k++)
    indices.push(add(poly[0]), add(poly[k]), add(poly[k + 1]));
}
const ring = [...rim.values()],
  cx = ring.reduce((s, v) => s + v.p[0], 0) / ring.length,
  cy = ring.reduce((s, v) => s + v.p[1], 0) / ring.length;
ring.sort(
  (a, b) =>
    Math.atan2(a.p[1] - cy, a.p[0] - cx) - Math.atan2(b.p[1] - cy, b.p[0] - cx),
);
const ringCount = ring.length,
  rings = [];
for (let level = 0; level <= 10; level++) {
  const t = level / 10,
    growth = 1 + 0.48 * t + 0.1 * Math.sin(Math.PI * t),
    z = cut - 0.27 * t,
    ids = [];
  for (const v of ring) {
    const angle = Math.atan2((v.p[1] - cy) / 0.018, (v.p[0] - cx) / 0.025),
      smooth = Math.min(1, t * 5),
      x = (v.p[0] - cx) * (1 - smooth) + 0.025 * Math.cos(angle) * smooth,
      y = (v.p[1] - cy) * (1 - smooth) + 0.018 * Math.sin(angle) * smooth;
    const q = {
      p: [cx + x * growth, cy + y * (1 + 0.75 * t), z],
      uv: [v.uv[0], v.uv[1] + t * 0.3],
      j: [0, 16, 0, 0],
      w: [1 - Math.min(1, t * 7), Math.min(1, t * 7), 0, 0],
    };
    ids.push(add(q));
  }
  rings.push(ids);
  if (level)
    for (let j = 0; j < ringCount; j++) {
      const n = (j + 1) % ringCount;
      indices.push(
        rings[level - 1][j],
        rings[level][j],
        rings[level][n],
        rings[level - 1][j],
        rings[level][n],
        rings[level - 1][n],
      );
    }
}
const cap = add({
  p: [cx, cy, cut - 0.27],
  uv: [0.5, 0.5],
  j: [16, 0, 0, 0],
  w: [1, 0, 0, 0],
});
for (let j = 0; j < ringCount; j++)
  indices.push(cap, rings.at(-1)[(j + 1) % ringCount], rings.at(-1)[j]);
frames.push({
  name: "forearm",
  head: [0, 0, 0],
  tail: [0, 0, -0.27],
  quaternion: [0, 0, 0, 1],
  inverse: new T.Matrix4().toArray(),
});
const geometry = new T.BufferGeometry();
geometry.setAttribute(
  "position",
  new T.Float32BufferAttribute(
    output.flatMap((v) => v.p),
    3,
  ),
);
geometry.setIndex(indices);
geometry.computeVertexNormals();
// Average normal across UV seams at exactly shared anatomical positions.
const normals = new Map();
for (let i = 0; i < output.length; i++) {
  const key = output[i].p.map((v) => v.toFixed(6)).join(","),
    n = new T.Vector3().fromBufferAttribute(geometry.attributes.normal, i);
  normals.set(key, (normals.get(key) || new T.Vector3()).add(n));
}
for (let i = 0; i < output.length; i++) {
  const n = normals
    .get(output[i].p.map((v) => v.toFixed(6)).join(","))
    .clone()
    .normalize();
  geometry.attributes.normal.setXYZ(i, n.x, n.y, n.z);
}
const gltf = {
  asset: {
    version: "2.0",
    generator: "Carom CC0 anatomical hand adapter",
    copyright: asset.asset.copyright,
  },
  scene: 0,
  scenes: [{ nodes: [0, 17] }],
  nodes: frames.map((f, i) => ({
    name: f.name,
    translation: f.head,
    rotation: f.quaternion,
    ...(i === 0 ? { children: frames.slice(1).map((_, j) => j + 1) } : {}),
  })),
  meshes: [],
  skins: [{ joints: frames.map((_, i) => i), skeleton: 0 }],
  materials: [
    {
      name: "anatomical skin",
      pbrMetallicRoughness: {
        baseColorFactor: [0.55, 0.31, 0.2, 1],
        metallicFactor: 0,
        roughnessFactor: 0.62,
      },
    },
  ],
  bufferViews: [],
  accessors: [],
  buffers: [],
};
gltf.nodes.push({
  name: "Anatomical hand with connected partial forearm",
  mesh: 0,
  skin: 0,
});
const chunks = [];
let byteOffset = 0;
function accessor(array, type, componentType, target) {
  const pad = (4 - (byteOffset % 4)) % 4;
  if (pad) {
    chunks.push(Buffer.alloc(pad));
    byteOffset += pad;
  }
  const buffer = Buffer.from(array.buffer, array.byteOffset, array.byteLength),
    view = gltf.bufferViews.length;
  gltf.bufferViews.push({
    buffer: 0,
    byteOffset,
    byteLength: buffer.length,
    ...(target ? { target } : {}),
  });
  chunks.push(buffer);
  byteOffset += buffer.length;
  const n = {
    bufferView: view,
    componentType,
    count:
      array.length / { VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16, SCALAR: 1 }[type],
    type,
  };
  if (type === "VEC3" && target === 34962 && gltf.accessors.length === 0) {
    n.min = [0, 1, 2].map((k) => Math.min(...output.map((v) => v.p[k])));
    n.max = [0, 1, 2].map((k) => Math.max(...output.map((v) => v.p[k])));
  }
  gltf.accessors.push(n);
  return gltf.accessors.length - 1;
}
const position = accessor(
    new Float32Array(output.flatMap((v) => v.p)),
    "VEC3",
    5126,
    34962,
  ),
  normal = accessor(geometry.attributes.normal.array, "VEC3", 5126, 34962),
  uv = accessor(
    new Float32Array(output.flatMap((v) => v.uv)),
    "VEC2",
    5126,
    34962,
  ),
  joints = accessor(
    new Uint16Array(output.flatMap((v) => v.j)),
    "VEC4",
    5123,
    34962,
  ),
  weights = accessor(
    new Float32Array(output.flatMap((v) => v.w)),
    "VEC4",
    5126,
    34962,
  ),
  index = accessor(new Uint32Array(indices), "SCALAR", 5125, 34963);
gltf.skins[0].inverseBindMatrices = accessor(
  new Float32Array(frames.flatMap((f) => f.inverse)),
  "MAT4",
  5126,
);
gltf.meshes.push({
  name: "CC0 anatomical hand and continuous forearm",
  primitives: [
    {
      attributes: {
        POSITION: position,
        NORMAL: normal,
        TEXCOORD_0: uv,
        JOINTS_0: joints,
        WEIGHTS_0: weights,
      },
      indices: index,
      material: 0,
    },
  ],
});
gltf.buffers.push({ byteLength: byteOffset });
let json = Buffer.from(JSON.stringify(gltf));
json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
let bin = Buffer.concat(chunks);
bin = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
const header = Buffer.alloc(12),
  jh = Buffer.alloc(8),
  bh = Buffer.alloc(8);
header.writeUInt32LE(0x46546c67);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
jh.writeUInt32LE(json.length);
jh.writeUInt32LE(0x4e4f534a, 4);
bh.writeUInt32LE(bin.length);
bh.writeUInt32LE(0x004e4942, 4);
writeFileSync(
  new URL("../../assets/models/bridge-hand.glb", import.meta.url),
  Buffer.concat([header, jh, json, bh, bin]),
);
const fingers = {};
for (const name of ["index", "middle", "ring", "pinky", "thumb"]) {
  const ids = [1, 2, 3].map((n) =>
    bones.findIndex((b) => b.name === `${name}_0${n}_r`),
  );
  const points = [
    ...ids.map((i) => heads[i].toArray()),
    tips[ids[2]].toArray(),
  ];
  fingers[name] = {
    indices: ids,
    points,
    lengths: points
      .slice(1)
      .map((p, i) =>
        new T.Vector3(...p).distanceTo(new T.Vector3(...points[i])),
      ),
  };
}
const metadata = {
  source:
    "https://www.innerscene.com/tools/library/3d-parts/posable-anatomical-right-hand-f6098b4f",
  license: "CC0-1.0",
  handLength: 0.185,
  scale,
  fingers,
  forearmLength: 0.27,
  wristPlane: cut,
  wristCenter: [cx, cy, cut],
  vertices: output.length,
  triangles: indices.length / 3,
};
writeFileSync(
  new URL("../../src/handRigData.js", import.meta.url),
  "// Generated from the CC0 anatomical mesh by tools/assets/prepare-hand.mjs\nexport const handRigData = " +
    JSON.stringify(metadata, null, 2) +
    ";\n",
);
console.log({
  vertices: output.length,
  triangles: indices.length / 3,
  wristRing: ringCount,
  scale,
  fingers,
});

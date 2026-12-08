// One-time migration of the existing licensed anatomical asset. Strip every
// forearm vertex/triangle and bone; leave an open wrist for the cheap shader fade.
import { readFileSync, writeFileSync } from "node:fs";
const url = new URL("../../assets/models/bridge-hand.glb", import.meta.url),
  b = readFileSync(url),
  jl = b.readUInt32LE(12),
  j = JSON.parse(b.subarray(20, 20 + jl)),
  bin = b.subarray(28 + jl);
if (
  j.skins[0].joints.length <= 16 &&
  j.nodes[16]?.name !== "removed-arm-no-mesh"
) {
  console.log("Already a hand-only asset; nothing to strip.");
  process.exit(0);
}
const sizes = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 },
  types = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
function read(id) {
  const a = j.accessors[id],
    v = j.bufferViews[a.bufferView],
    T = types[a.componentType],
    offset = (v.byteOffset || 0) + (a.byteOffset || 0);
  return new T(
    bin.buffer.slice(
      bin.byteOffset + offset,
      bin.byteOffset + offset + a.count * sizes[a.type] * T.BYTES_PER_ELEMENT,
    ),
  );
}
const primitive = j.meshes[0].primitives[0],
  pos = read(primitive.attributes.POSITION),
  map = new Map(),
  keep = [];
for (let i = 0; i < pos.length / 3; i++)
  if (pos[i * 3 + 2] >= 0.017999) {
    map.set(i, keep.length);
    keep.push(i);
  }
const oldIndex = read(primitive.indices),
  indices = [];
for (let i = 0; i < oldIndex.length; i += 3)
  if ([0, 1, 2].every((k) => map.has(oldIndex[i + k])))
    for (let k = 0; k < 3; k++) indices.push(map.get(oldIndex[i + k]));
const chunks = [],
  views = [],
  accessors = [];
let size = 0;
function add(array, type, componentType, target) {
  const pad = (4 - (size % 4)) % 4;
  if (pad) {
    chunks.push(Buffer.alloc(pad));
    size += pad;
  }
  const data = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
  views.push({
    buffer: 0,
    byteOffset: size,
    byteLength: data.length,
    ...(target ? { target } : {}),
  });
  chunks.push(data);
  size += data.length;
  const a = {
    bufferView: views.length - 1,
    componentType,
    count: array.length / sizes[type],
    type,
  };
  if (type === "VEC3") {
    a.min = [0, 1, 2].map((k) => {
      let v = Infinity;
      for (let i = k; i < array.length; i += 3) v = Math.min(v, array[i]);
      return v;
    });
    a.max = [0, 1, 2].map((k) => {
      let v = -Infinity;
      for (let i = k; i < array.length; i += 3) v = Math.max(v, array[i]);
      return v;
    });
  }
  accessors.push(a);
  return accessors.length - 1;
}
const attributes = {};
for (const [name, id] of Object.entries(primitive.attributes)) {
  const a = j.accessors[id],
    source = read(id),
    n = sizes[a.type],
    values = new types[a.componentType](keep.length * n);
  keep.forEach((v, i) =>
    values.set(source.subarray(v * n, (v + 1) * n), i * n),
  );
  attributes[name] = add(values, a.type, a.componentType, 34962);
}
const index = add(new Uint32Array(indices), "SCALAR", 5125, 34963),
  skin = j.skins[0],
  ibm = read(skin.inverseBindMatrices);
skin.inverseBindMatrices = add(ibm.slice(0, 16 * 16), "MAT4", 5126);
skin.joints = skin.joints.slice(0, 16);
j.nodes[0].children = j.nodes[0].children.filter((n) => n !== 16);
// Removed node 16 was the forearm; preserve all later mesh-node references.
j.nodes.splice(16, 1);
for (const node of j.nodes)
  if (node.children)
    node.children = node.children
      .filter((n) => n !== 16)
      .map((n) => (n > 16 ? n - 1 : n));
for (const scene of j.scenes)
  scene.nodes = scene.nodes
    .filter((n) => n !== 16)
    .map((n) => (n > 16 ? n - 1 : n));
j.meshes = [
  {
    name: "CC0 anatomical hand, fingers to wrist only",
    primitives: [{ attributes, indices: index, material: 0 }],
  },
];
j.accessors = accessors;
j.bufferViews = views;
j.buffers = [{ byteLength: size }];
let json = Buffer.from(JSON.stringify(j));
json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
let body = Buffer.concat(chunks);
body = Buffer.concat([body, Buffer.alloc((4 - (body.length % 4)) % 4)]);
const header = Buffer.alloc(12),
  jh = Buffer.alloc(8),
  bh = Buffer.alloc(8);
header.writeUInt32LE(0x46546c67);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(28 + json.length + body.length, 8);
jh.writeUInt32LE(json.length);
jh.writeUInt32LE(0x4e4f534a, 4);
bh.writeUInt32LE(body.length);
bh.writeUInt32LE(0x004e4942, 4);
writeFileSync(url, Buffer.concat([header, jh, json, bh, body]));
console.log({
  vertices: keep.length,
  triangles: indices.length / 3,
  bones: skin.joints.length,
});

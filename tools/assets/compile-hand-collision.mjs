// Compile the same CC0 skinned hand into compact bone-local collision samples.
import { readFileSync, writeFileSync } from "node:fs";
import * as T from "../../vendor/three.module.min.js";
import { GLTFLoader } from "../../vendor/addons/GLTFLoader.js";
const b = readFileSync(
    new URL("../../assets/models/bridge-hand.glb", import.meta.url),
  ),
  asset = await new GLTFLoader().parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
    "",
  );
asset.scene.updateMatrixWorld(true);
let mesh;
asset.scene.traverse((o) => {
  if (o.isSkinnedMesh) mesh = o;
});
const g = mesh.geometry,
  joints = [],
  data = [],
  v = new T.Vector3();
for (let i = 0; i < g.attributes.position.count; i++) {
  if (g.attributes.position.getZ(i) < 0.0179) continue;
  for (let k = 0; k < 4; k++) {
    const j = g.attributes.skinIndex.array[i * 4 + k],
      w = g.attributes.skinWeight.array[i * 4 + k];
    if (j > 15 && w > 0) throw new Error("Unexpected forearm influence");
    if (!w) {
      joints.push(0);
      data.push(0, 0, 0, 0);
      continue;
    }
    v.fromBufferAttribute(g.attributes.position, i)
      .applyMatrix4(mesh.bindMatrix)
      .applyMatrix4(mesh.skeleton.boneInverses[j]);
    joints.push(j);
    data.push(w, v.x * w, v.y * w, v.z * w);
  }
}
const raw = new Float32Array(data),
  encoded = Buffer.from(raw.buffer).toString("base64"),
  ids = Buffer.from(joints).toString("base64");
writeFileSync(
  new URL("../../src/handCollisionData.js", import.meta.url),
  "// Generated CC0-1.0 data from bridge-hand.glb by compile-hand-collision.mjs.\nconst decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));\nexport const joints=decode(" +
    JSON.stringify(ids) +
    ");\nexport const skin=new Float32Array(decode(" +
    JSON.stringify(encoded) +
    ").buffer);\n",
);
console.log({
  samples: joints.length / 4,
  bytes: raw.byteLength + joints.length,
});

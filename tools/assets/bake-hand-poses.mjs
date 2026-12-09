// Offline anatomical pose library: seven named families, shared bone lengths.
// Runtime performs table interpolation/FK only, never fingertip IK.
import { writeFileSync } from "node:fs";
import { anatomicalHandPose } from "./author-hand-pose.mjs";
const families = [
  ["CLOSED_BRIDGE", "closed", {}],
  ["ELEVATED_BRIDGE", "raised", {}],
  ["OVER_BALL_BRIDGE", "raised", {}],
  ["RAIL_BRIDGE", "rail", { rail: true }],
  ["FROZEN_RAIL_BRIDGE", "rail", { rail: true, frozen: true }],
  ["CORNER_BRIDGE", "rail", { rail: true }],
  ["MASSE_BRIDGE", "masse", {}],
];
// Deduplicate families whose shape is controlled by support height/elevation.
const grids = [
    families[0],
    families[3],
    families[4],
    ["CORNER_BRIDGE", "closed", { wristRoll: 0.12, fingerSpread: -0.12 }],
  ],
  data = [];
for (const [, type, options] of grids)
  for (let hi = 0; hi <= 42; hi++)
    for (let ei = 0; ei <= 17; ei++)
      for (const floor of [-0.037, 0, 0.037]) {
        const p = anatomicalHandPose(type, 0.006 + hi * 0.004, 1, ei * 5, {
          ...options,
          fingerFloors: Array(5).fill(floor),
        });
        data.push(
          p.wrist.x,
          p.wrist.y,
          p.wrist.z,
          ...p.palmRotation,
          p.closure,
          p.highBlend,
          p.tilt,
          p.roll,
        );
        for (const f of p.fingers) for (const v of f) data.push(v.x, v.y, v.z);
      }
writeFileSync(
  new URL("../../assets/models/bridge-poses.bin", import.meta.url),
  Buffer.from(new Float32Array(data).buffer),
);
writeFileSync(
  new URL("../../src/handPoseLibrary.js", import.meta.url),
  "// Generated offline by tools/assets/bake-hand-poses.mjs; CC0 anatomical pose data.\n" +
    "export const poseFamilies=" +
    JSON.stringify(families.map(([kind]) => kind)) +
    ";\n" +
    'const url=new URL("../assets/models/bridge-poses.bin",import.meta.url);\n' +
    'const raw=url.protocol==="file:" ? await (await import("node:fs/promises")).readFile(url) : new Uint8Array(await (await fetch(url)).arrayBuffer());\n' +
    "export const poseData=new Float32Array(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));\n",
);
console.log({
  families: families.length,
  grids: grids.length,
  bytes: data.length * 4,
});

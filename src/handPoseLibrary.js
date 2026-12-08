// Generated offline by tools/assets/bake-hand-poses.mjs; CC0 anatomical pose data.
export const poseFamilies = [
  "CLOSED_BRIDGE",
  "ELEVATED_BRIDGE",
  "OVER_BALL_BRIDGE",
  "RAIL_BRIDGE",
  "FROZEN_RAIL_BRIDGE",
  "CORNER_BRIDGE",
  "MASSE_BRIDGE",
];
const url = new URL("../assets/models/bridge-poses.bin", import.meta.url);
const raw =
  url.protocol === "file:"
    ? await (await import("node:fs/promises")).readFile(url)
    : new Uint8Array(await (await fetch(url)).arrayBuffer());
export const poseData = new Float32Array(
  raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
);

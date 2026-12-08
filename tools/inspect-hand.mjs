import { readFileSync, writeFileSync } from "node:fs";
import * as THREE from "../vendor/three.module.min.js";
import { GLTFLoader } from "../vendor/addons/GLTFLoader.js";
import { BridgeHand } from "../src/bridgeHand.js";
import { presets, presetPositions } from "../src/presets.js";
import { solveShot } from "../src/shotConstraints.js";
const profile = JSON.parse(
    readFileSync(new URL("../assets/physics-profile.json", import.meta.url)),
  ),
  human = JSON.parse(
    readFileSync(new URL("../assets/player-profile.json", import.meta.url)),
  );
const raw = readFileSync(
    new URL("../assets/models/bridge-hand.glb", import.meta.url),
  ),
  asset = await new GLTFLoader().parseAsync(
    raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
    "",
  );
const hand = new BridgeHand(new THREE.Scene(), asset, profile),
  results = [];
for (const preset of presets) {
  if (process.argv.includes("--closed") && preset.id !== "center") continue;
  const balls = Object.entries(presetPositions(preset)).map(([id, [x, z]]) => ({
    id,
    position: { x, y: profile.ball.radius, z },
    radius: profile.ball.radius,
    mass: profile.ball.mass,
  }));
  const direction = { x: Math.sin(preset.yaw), z: Math.cos(preset.yaw) },
    tip = { x: preset.tip?.[0] || 0, y: preset.tip?.[1] || 0 };
  const g = solveShot({
    ball: balls[0],
    balls,
    direction,
    tip,
    requestedElevation: preset.elevation || 0,
    profile,
    human,
    style: process.argv.includes("--closed") ? "closed" : "auto",
  });
  if (g.blocked) {
    results.push({ id: preset.id, blocked: true });
    continue;
  }
  hand.initialized = false;
  hand.update(g.bridge, direction, 1);
  const metrics = hand.inspect(g.bridge, direction, balls, profile);
  results.push({
    id: preset.id,
    bridge: g.bridge.type,
    angle: g.elevation,
    ...(process.argv.includes("--closed")
      ? { worst: metrics.worstCue, correction: metrics.correction }
      : {}),
    clearanceMm: {
      surface: metrics.minSurfaceClearance * 1000,
      ball: metrics.minBallClearance * 1000,
      cue: metrics.minCueClearance * 1000,
    },
  });
}
console.log(JSON.stringify(results, null, 2));
if (process.argv[2] && !process.argv[2].startsWith("--"))
  writeFileSync(process.argv[2], JSON.stringify(results, null, 2));

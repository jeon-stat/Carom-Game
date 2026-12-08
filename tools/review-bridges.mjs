// Offline geometry audit of the actual skinned asset, not surrogate fixtures.
import { readFileSync, writeFileSync } from "node:fs";
import * as T from "../vendor/three.module.min.js";
import { GLTFLoader } from "../vendor/addons/GLTFLoader.js";
import { BridgeHand } from "../src/bridgeHand.js";
import { solveShot } from "../src/shotConstraints.js";
import { presets, presetPositions } from "../src/presets.js";
import { bridgePresets } from "../src/bridgePresets.js";
const profile = JSON.parse(
    readFileSync(new URL("../assets/physics-profile.json", import.meta.url)),
  ),
  human = JSON.parse(
    readFileSync(new URL("../assets/player-profile.json", import.meta.url)),
  );
const raw = readFileSync(
  new URL("../assets/models/bridge-hand.glb", import.meta.url),
);
const asset = await new GLTFLoader().parseAsync(
  raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
  "",
);
const hand = new BridgeHand(new T.Scene(), asset, profile),
  reports = [];
for (const p of [...presets, ...bridgePresets])
  for (const handedness of [1, -1]) {
    if (process.argv[3] && !p.id.includes(process.argv[3])) continue;
    const balls = Object.entries(presetPositions(p)).map(([id, [x, z]]) => ({
      id,
      radius: profile.ball.radius,
      mass: profile.ball.mass,
      position: { x, y: profile.ball.radius, z },
    }));
    const direction = { x: Math.sin(p.yaw), z: Math.cos(p.yaw) };
    const g = solveShot({
      ball: balls[0],
      balls,
      direction,
      tip: { x: p.tip?.[0] || 0, y: p.tip?.[1] || 0 },
      requestedElevation: p.elevation || 0,
      profile,
      human,
      handedness,
      enumerateAngles: false,
    });
    const report = {
      id: p.id,
      handedness,
      blocked: g.blocked,
      elevation: g.elevation,
      kind: g.bridge?.kind,
      height: g.bridge?.height,
      length: g.bridge?.length,
    };
    if (!g.blocked) {
      hand.update(g.bridge, direction, 1);
      report.skin = hand.inspect(g.bridge, direction, balls, profile);
      const c = new T.PerspectiveCamera(58, 16 / 9, 0.015, 40);
      c.position.set(g.frame.eye.x, g.frame.eye.y, g.frame.eye.z);
      c.lookAt(g.frame.focus.x, g.frame.focus.y, g.frame.focus.z);
      hand.applyFirstPersonVisibility(c);
      report.visible = hand.group.visible;
      report.visibility = hand.visibilityReason;
    }
    reports.push(report);
    console.log(JSON.stringify(report));
  }
if (process.argv[2])
  writeFileSync(process.argv[2], JSON.stringify(reports, null, 2));

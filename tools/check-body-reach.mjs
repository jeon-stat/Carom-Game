import fs from "node:fs";
import { solveShot } from "../src/shotConstraints.js";
import { bodyPresets } from "../src/bodyPresets.js";
import { presetPositions } from "../src/presets.js";
const profile = JSON.parse(
  fs.readFileSync(new URL("../assets/physics-profile.json", import.meta.url)),
);
const human = JSON.parse(
  fs.readFileSync(new URL("../assets/player-profile.json", import.meta.url)),
);
for (const p of bodyPresets) {
  const balls = Object.entries(presetPositions(p)).map(([id, [x, z]]) => ({
    id,
    radius: profile.ball.radius,
    position: { x, y: profile.ball.radius, z },
  }));
  const start = performance.now(),
    g = solveShot({
      ball: balls.find((b) => b.id === "white"),
      balls,
      direction: { x: Math.sin(p.yaw), z: Math.cos(p.yaw) },
      tip: { x: p.tip?.[0] || 0, y: p.tip?.[1] || 0 },
      requestedElevation: p.elevation,
      profile,
      human,
      fixedFeet: p.feet
        ? { x: p.feet[0], y: -profile.table.height, z: p.feet[1] }
        : null,
      enumerateAngles: false,
    });
  console.log(
    p.id,
    JSON.stringify({
      blocked: g.blocked,
      reason: g.reason,
      type: g.bridge?.body.type,
      eye: g.frame.eye,
      feet: g.bridge?.body.feet,
      shoulder: g.bridge?.body.shoulders,
      bridge: g.bridge?.support,
      bend: g.bridge?.body.bend,
      ms: performance.now() - start,
    }),
  );
}

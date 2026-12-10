// These historical metre-valued layouts use the explicit 61.5mm/dadae fixture profile.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { solveShot } from '../src/shotConstraints.js';
import { bodyPresets } from '../src/bodyPresets.js';
import { bridgePresets } from '../src/bridgePresets.js';
import { presetPositions } from '../src/presets.js';

const profile = JSON.parse(fs.readFileSync(new URL('./fixtures/carom-615-profile.json', import.meta.url)));
const human = JSON.parse(fs.readFileSync(new URL('../assets/player-profile.json', import.meta.url)));
const ids = ['body-normal', 'body-lateral', 'body-short-deep', 'body-long-deep', 'b-rail-long', 'b-rail-short', 'b-corner'];

test('fixed feet and small reversed aim changes keep bridge support continuous', () => {
  for (const preset of [...bodyPresets, ...bridgePresets].filter(p => ids.includes(p.id))) {
    const balls = Object.entries(presetPositions(preset)).map(([id, [x, z]]) => ({
      id, radius: profile.ball.radius, mass: profile.ball.mass,
      position: { x, y: profile.ball.radius, z },
    }));
    const direction = yaw => ({ x: Math.sin(yaw), z: Math.cos(yaw) });
    const initial = solveShot({ ball: balls[0], balls, tip: { x: 0, y: 0 },
      requestedElevation: preset.elevation, profile, human, enumerateAngles: false,
      fixedFeet: preset.feet ? { x: preset.feet[0], y: -profile.table.height, z: preset.feet[1] } : null,
      direction: direction(preset.yaw) });
    assert.ok(initial.bridge, `${preset.id}: initial bridge`);
    let previous = null;
    for (let i = 0; i <= 60; i++) {
      const yaw = preset.yaw + ((i <= 30 ? i : 60 - i) - 15) * 0.001;
      const result = solveShot({ ball: balls[0], balls, tip: { x: 0, y: 0 },
        requestedElevation: initial.elevation, profile, human, enumerateAngles: false,
        computeRange: false, fixedFeet: initial.bridge.body.feet, direction: direction(yaw),
        previousBody: previous?.body, previousType: previous?.type });
      assert.ok(result.bridge, `${preset.id}: missing bridge at step ${i}`);
      if (previous) {
        const a = previous.support, b = result.bridge.support;
        assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.003,
          `${preset.id}: discontinuous support at step ${i}`);
        assert.equal(result.bridge.type, previous.type, `${preset.id}: bridge changed at step ${i}`);
      }
      previous = result.bridge;
    }
  }
});

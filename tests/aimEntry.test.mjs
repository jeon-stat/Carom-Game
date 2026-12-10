import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {prepareAim} from '../src/aimEntry.js';import {solveShot} from '../src/shotConstraints.js';
const profile=JSON.parse(fs.readFileSync(new URL('../assets/physics-profile.json',import.meta.url))),human=JSON.parse(fs.readFileSync(new URL('../assets/player-profile.json',import.meta.url)));
test('near cue entry takes a small real step back and keeps the resulting stance fixed',()=>{
 const ball={id:'white',radius:profile.ball.radius,mass:profile.ball.mass,position:{x:0,y:profile.ball.radius,z:-.4}};
 const options={ball,balls:[ball],profile,human,direction:{x:0,z:1},tip:{x:0,y:0},requestedElevation:3,fixedFeet:{x:0,y:-profile.table.height,z:-.995},enumerateAngles:false};
 const before=solveShot(options),after=prepareAim(options);assert.ok(!after.blocked);
 assert.ok(after.bridge.body.feet.z<options.fixedFeet.z);assert.ok(Math.hypot(after.bridge.body.feet.x,after.bridge.body.feet.z-options.fixedFeet.z)<.28);
 assert.ok(after.bridge.body.eye.z<before.bridge.body.eye.z-.1);
 const behind=after.contact.z-after.bridge.body.eye.z;assert.ok(behind>.3);
 const next=solveShot({...options,fixedFeet:after.bridge.body.feet,requestedElevation:after.elevation});assert.deepEqual(next.bridge.body.feet,after.bridge.body.feet);
});

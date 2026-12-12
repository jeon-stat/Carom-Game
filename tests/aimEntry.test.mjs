// These historical metre-valued layouts use the explicit 61.5mm/dadae fixture profile.
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {prepareAim} from '../src/aimEntry.js';import {solveShot} from '../src/shotConstraints.js';
const profile=JSON.parse(fs.readFileSync(new URL('./fixtures/carom-615-profile.json',import.meta.url))),human=JSON.parse(fs.readFileSync(new URL('../assets/player-profile.json',import.meta.url)));
test('near cue entry takes a small real step back and keeps the resulting stance fixed',()=>{
 const ball={id:'white',radius:profile.ball.radius,mass:profile.ball.mass,position:{x:0,y:profile.ball.radius,z:-.4}};
 const options={ball,balls:[ball],profile,human,direction:{x:0,z:1},tip:{x:0,y:0},requestedElevation:3,fixedFeet:{x:0,y:-profile.table.height,z:-.995},enumerateAngles:false};
 const before=solveShot(options),after=prepareAim(options);assert.ok(!after.blocked);
 assert.ok(after.bridge.body.feet.z<options.fixedFeet.z);assert.ok(Math.hypot(after.bridge.body.feet.x,after.bridge.body.feet.z-options.fixedFeet.z)<.75);
 assert.ok(after.bridge.body.eye.z<before.bridge.body.eye.z-.1);
 const behind=after.contact.z-after.bridge.body.eye.z;assert.ok(behind>.3);
 const next=solveShot({...options,fixedFeet:after.bridge.body.feet,requestedElevation:after.elevation});assert.deepEqual(next.bridge.body.feet,after.bridge.body.feet);
});
import {bridgePresets} from '../src/bridgePresets.js';
import {presetPositions} from '../src/presets.js';
const gameProfile=JSON.parse(fs.readFileSync(new URL('../assets/physics-profile.json',import.meta.url)));
test('fresh aim prefers the lowest playable stance at a frozen rail',()=>{
 const p=bridgePresets.find(p=>p.id==='b-frozen-long');
 const balls=Object.entries(presetPositions(p,gameProfile)).map(([id,[x,z]])=>({id,radius:gameProfile.ball.radius,mass:gameProfile.ball.mass,position:{x,y:gameProfile.ball.radius,z}}));
 const options={ball:balls[0],balls,profile:gameProfile,human,direction:{x:0,z:1},tip:{x:0,y:0},requestedElevation:0,
  fixedFeet:{x:p.white[0],y:-gameProfile.table.height,z:-.91},automaticElevation:true};
 const previous=prepareAim(options);
 const entry=prepareAim({...options,preferLowestElevation:true});
 assert.ok(!entry.blocked,entry.reason);
 assert.equal(entry.baseElevation,0);
 assert.ok(entry.elevation>0 && entry.elevation<previous.elevation);
 assert.ok(entry.bridge.body.viewComfort);
 assert.deepEqual(entry.frame.direction,options.direction);
});
test('rail and corner entries preserve eye clearance and an axial view',()=>{
 for(const p of bridgePresets.filter(p=>['b-rail-long','b-rail-short','b-frozen-long','b-frozen-short','b-corner','b-corner-frozen'].includes(p.id))){
  const balls=Object.entries(presetPositions(p)).map(([id,[x,z]])=>({id,radius:profile.ball.radius,mass:profile.ball.mass,position:{x,y:profile.ball.radius,z}}));
  const options={ball:balls[0],balls,profile,human,direction:{x:Math.sin(p.yaw),z:Math.cos(p.yaw)},tip:{x:0,y:0},requestedElevation:p.elevation,enumerateAngles:false};
  const seed=solveShot(options),g=prepareAim({...options,fixedFeet:seed.bridge.body.feet});
  assert.ok(g.bridge?.body.viewComfort,p.id);
  const e=g.bridge.body.eye,c=g.contact;
  assert.ok(Math.hypot(e.x-c.x,e.y-c.y,e.z-c.z)>=human.aimView.minimumEyeDistance,p.id);
  assert.ok(Math.abs((e.x-c.x)*options.direction.z-(e.z-c.z)*options.direction.x)<=human.aimView.maximumLateral,p.id);
 }
});

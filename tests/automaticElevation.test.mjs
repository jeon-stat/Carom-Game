// These historical metre-valued layouts use the explicit 61.5mm/dadae fixture profile.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { solveShot, cueSweepClear } from '../src/shotConstraints.js';
import { solveAutomaticElevation } from '../src/automaticElevation.js';
const profile=JSON.parse(fs.readFileSync(new URL('./fixtures/carom-615-profile.json',import.meta.url)));
const human=JSON.parse(fs.readFileSync(new URL('../assets/player-profile.json',import.meta.url)));
const ball=(id,x,z)=>({id,radius:profile.ball.radius,position:{x,y:profile.ball.radius,z}});
const direction=yaw=>({x:Math.sin(yaw),z:Math.cos(yaw)});

test('fixed-foot obstacle sweep raises the applied angle and restores the unchanged base',()=>{
  const balls=[ball('white',0,-.35),ball('red',0,-.56)];
  const options={ball:balls[0],balls,profile,human,direction:direction(-.5),
    tip:{x:0,y:0},requestedElevation:3,enumerateAngles:false};
  const seed=solveShot(options);
  const fixed={...options,fixedFeet:seed.bridge.body.feet,previousBody:seed.bridge.body};
  const angles=[];
  for(const yaw of [-.5,-.3,-.2,-.1,0,-.1,-.2,-.3,-.5]){
    const g=solveAutomaticElevation({...fixed,direction:direction(yaw)});
    assert.ok(!g.blocked); assert.deepEqual(g.bridge.body.feet,fixed.fixedFeet);
    assert.equal(g.baseElevation,3); assert.ok(g.elevation>=3);
    assert.ok(cueSweepClear(g.cueOrigin,g.axis,balls,'white',profile,.002,.002).clear);
    angles.push(g.elevation);
  }
  assert.equal(angles[0],3);assert.equal(angles.at(-1),3);assert.ok(angles[4]>3);
  assert.equal(options.requestedElevation,3);
  const identical = solveAutomaticElevation({...fixed,direction:direction(0)});
  const repeated = solveAutomaticElevation({...fixed,direction:direction(0),previousBody:identical.bridge.body,previousType:identical.bridge.type});
  assert.equal(repeated.elevation,identical.elevation);
  const high=solveAutomaticElevation({...fixed,requestedElevation:30});
  assert.ok(!high.blocked);assert.equal(high.elevation,30);assert.equal(high.automaticElevation,false);
});

test('rail clearance uses the final angle; impossible tip remains blocked',()=>{
 const balls=[ball('white',-.3,-.67925)];
 const o={ball:balls[0],balls,profile,human,direction:direction(0),tip:{x:0,y:0},requestedElevation:3,enumerateAngles:false};
 const g=solveAutomaticElevation(o);assert.ok(!g.blocked);assert.ok(g.elevation>3);
 assert.ok(solveShot({...o,requestedElevation:g.elevation,computeRange:false}).blocked===false);
 assert.ok(solveAutomaticElevation({...o,tip:{x:1,y:0}}).blocked);
});

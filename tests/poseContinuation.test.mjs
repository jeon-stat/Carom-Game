import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import{solveAutomaticElevation}from '../src/automaticElevation.js';import{prepareAim}from '../src/aimEntry.js';import{bridgePresets}from '../src/bridgePresets.js';import{presetPositions}from '../src/presets.js';import{headSupportHeight}from '../src/bodyPosture.js';import{cueSweepClear,solveShot}from '../src/shotConstraints.js';
import {aimYawOffset,boundedAimYaw,isAimYawOnRequest,MAX_AIM_YAW_STEP} from '../src/aimBoundary.js';
import {solveAimAdjustment} from '../src/aimAdjustment.js';
import {bodyPresets} from '../src/bodyPresets.js';
import {buildShotRequest} from '../src/shotRequestBuilder.js';
import {simulateShot} from '../src/physics/engine.js';
const profile=JSON.parse(fs.readFileSync(new URL('../assets/physics-profile.json',import.meta.url))),human=JSON.parse(fs.readFileSync(new URL('../assets/player-profile.json',import.meta.url)));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z),direction=y=>({x:Math.sin(y),z:Math.cos(y)});
function fixture(id,handedness=1){const p=bridgePresets.find(p=>p.id===id),balls=Object.entries(presetPositions(p,profile)).map(([id,[x,z]])=>({id,radius:profile.ball.radius,mass:profile.ball.mass,position:{x,y:profile.ball.radius,z}}));const o={ball:balls[0],balls,profile,human,handedness,direction:direction(p.yaw),tip:{x:0,y:0},requestedElevation:p.elevation,enumerateAngles:false};let g=solveAutomaticElevation(o);if(g.bridge&&g.elevation>p.elevation+1){const entry=prepareAim({...o,automaticElevation:true,fixedFeet:g.bridge.body.feet});if(!entry.blocked && entry.elevation<g.elevation)g=entry;}return{p,o,g};}
test('sphere head clearance crosses bed and rail boundaries without a height step',()=>{
 let previous;for(let x=profile.table.length/2-.2;x<profile.table.length/2+.2;x+=.0001){const y=headSupportHeight({x,z:0},profile.table,human.headRadius);if(Number.isFinite(y)&&Number.isFinite(previous))assert.ok(Math.abs(y-previous)<.005);previous=y;}
});
test('unchanged aiming input does not reselect or accumulate a different body pose',()=>{
 for(const id of ['b-closed','b-auto-obstacle','b-frozen-long','b-corner-frozen']){let{g,o}=fixture(id);assert.ok(!g.blocked,id);const start=g;
 for(let i=0;i<8;i++){g=solveAutomaticElevation({...o,continuousAim:true,fixedFeet:g.bridge.body.feet,previousBody:g.bridge.body,previousBridgeLength:g.bridge.length,previousType:g.bridge.type});assert.ok(!g.blocked,id);assert.ok(distance(g.bridge.body.eye,start.bridge.body.eye)<1e-8,id);assert.equal(g.elevation,start.elevation,id);assert.equal(g.bridge.length,start.bridge.length,id);}}
});
test('real worker keeps a connected body through repeated aim reversals and stops at its boundary',async()=>{
 const savedSelf=globalThis.self;let response;globalThis.self={postMessage:d=>response=d};
 try{await import('../src/postureWorker.js');for(const id of ['b-closed','b-auto-obstacle','b-frozen-long','b-corner-frozen']){
 let{g,o,p}=fixture(id),yaw=p.yaw;let travelled=0;
 for(let i=1;i<=36;i++){const target=p.yaw+.08*Math.sin(i/36*Math.PI*4),old=g,from=yaw;
 await self.onmessage({data:{key:id+i,aimFrom:from,profile:true,options:{...o,direction:direction(target),fixedFeet:old.bridge.body.feet,previousBody:old.bridge.body,previousBridgeLength:old.bridge.length,previousType:old.bridge.type}}});assert.ok(!response.error,response.error);g=response.geometry;assert.ok(!g.blocked,id+' '+i);yaw=response.yaw;travelled+=Math.abs(yaw-from);
 const turn=Math.abs(yaw-from);assert.ok(distance(g.bridge.body.eye,old.bridge.body.eye)<=.004+turn*.9+1e-8,id);assert.deepEqual(g.bridge.body.feet,old.bridge.body.feet);assert.equal(response.metrics.fullSearches||0,0);assert.ok(cueSweepClear(g.cueOrigin,g.axis,o.balls,'white',profile,g.maxBack,g.maxFollow).clear);}
 assert.ok(travelled>.05,id+' must actually move, not merely freeze all input');}}
 finally{globalThis.self=savedSelf;}
});

async function moveAim(o, pose, feet){
 return solveAimAdjustment({...o,continuousAim:true,editingPose:true,fixedFeet:feet,
  previousBody:pose.bridge.body,previousBridgeLength:pose.bridge.length,previousType:pose.bridge.type},()=>false,"move");
}

async function moveAimPhysical(o, pose, feet){
 return solveAutomaticElevation({...o,movingAim:true,continuousAim:true,editingPose:true,fixedFeet:feet,
  previousBody:pose.bridge.body,previousBridgeLength:pose.bridge.length,previousType:pose.bridge.type});
}

test('a long sideways input stops at alignment and leaves reverse, forward and cue edits available',async()=>{
 const {o}=fixture('b-closed');
 const start={x:.22,y:-profile.table.height,z:-1.27};
 let pose=solveShot({...o,fixedFeet:start,minimumElevationHint:5,followCueHeight:true});
 assert.ok(pose.bridge.body.lateralEye<=.003);
 let limited=false;
 for(let i=0;i<16;i++){
  const feet={...pose.bridge.body.feet,x:pose.bridge.body.feet.x+.008};
  const next=await moveAim(o,pose,feet);
  limited ||= next.alignmentLimited===true;
  if(next.blocked)break;
  assert.ok(next.bridge.body.lateralEye<=.003);
  assert.equal(next.elevation,5);
  assert.deepEqual(next.frame.direction,o.direction);
  pose=next;
 }
 assert.ok(limited);
 assert.ok(pose.bridge.body.feet.x>start.x+.01);
 const reverse={...pose.bridge.body.feet,x:pose.bridge.body.feet.x-.008};
 const after=await moveAim(o,pose,reverse);
 assert.ok(!after.blocked);
 assert.deepEqual(after.bridge.body.feet,reverse);
 const forward={...pose.bridge.body.feet,z:pose.bridge.body.feet.z+.005};
 const walked=await moveAim(o,pose,forward);
 assert.ok(!walked.blocked);
 assert.deepEqual(walked.bridge.body.feet,forward);

 // A Q tap can arrive while the last rejected A step is still outstanding.
 const savedSelf=globalThis.self;
 let response;
 globalThis.self={postMessage:value=>response=value};
 try {
  await import('../src/postureWorker.js?alignment-limit');
  const yaw=-.001;
  await self.onmessage({data:{key:'lateral-then-yaw',adjustment:'move/yaw',aimFrom:0,options:{...o,
   direction:direction(yaw),fixedFeet:{...pose.bridge.body.feet,x:pose.bridge.body.feet.x+.008},
   previousBody:pose.bridge.body,previousBridgeLength:pose.bridge.length,previousType:pose.bridge.type}}});
  assert.ok(!response.error,response.error);
  assert.ok(!response.geometry.blocked,response.geometry.reason);
  assert.ok(response.geometry.alignmentLimited);
  assert.ok(Math.abs(response.yaw-yaw)<1e-8);
  assert.ok(response.geometry.bridge.body.feet.x<pose.bridge.body.feet.x+.008);
 } finally {globalThis.self=savedSelf;}
});

test('sideways input from an off-axis stance can move back toward the cue line',async()=>{
 const {o}=fixture('b-closed');
 const start={x:.32,y:-profile.table.height,z:-1.27};
 const pose=solveShot({...o,fixedFeet:start,minimumElevationHint:5,followCueHeight:true});
 assert.ok(pose.bridge.body.lateralEye>.003);
 const toward={...start,x:start.x-.012};
 const recovered=await moveAim(o,pose,toward);
 assert.ok(!recovered.blocked);
 assert.deepEqual(recovered.bridge.body.feet,toward);
 assert.ok(recovered.bridge.body.lateralEye<pose.bridge.body.lateralEye);
 const away=await moveAim(o,pose,{...start,x:start.x+.012});
 assert.ok(away.blocked && away.alignmentLimited);
});

test('a deep short-rail stance accepts a playable forward step at the same cue angle',async()=>{
 const p=bodyPresets.find(p=>p.id==='body-short-deep');
 const balls=Object.entries(presetPositions(p,profile)).map(([id,[x,z]])=>({id,radius:profile.ball.radius,mass:profile.ball.mass,position:{x,y:profile.ball.radius,z}}));
 const start={x:p.feet[0],y:-profile.table.height,z:p.feet[1]};
 const o={ball:balls[0],balls,profile,human,handedness:1,direction:direction(p.yaw),tip:{x:0,y:0},requestedElevation:p.elevation,enumerateAngles:false};
 const pose=solveAutomaticElevation({...o,fixedFeet:start});
 assert.ok(!pose.blocked,pose.reason);
 const feet={...start,x:start.x+.00575};
 const next=await moveAim(o,pose,feet);
 assert.ok(!next.blocked,next.reason);
 assert.deepEqual(next.bridge.body.feet,feet);
 assert.deepEqual(next.frame.direction,pose.frame.direction);
 assert.equal(next.elevation,pose.elevation);
 assert.ok(distance(next.bridge.body.shoulders,pose.bridge.body.shoulders)<.04);
});

test('a corner can be crossed and retraced without jumping between cushion stances',async()=>{
 const {o}=fixture('b-corner-frozen');
 const start={x:-1.522,y:-profile.table.height,z:-.91};
 let pose=solveShot({...o,fixedFeet:start,minimumElevationHint:18,followCueHeight:true});
 for(const offset of [-.01,-.02,-.03,-.04,-.05,-.04,-.03,-.02,-.01,0,.01,.02,.03,.04,.05]){
  const previous=pose,feet={...start,x:start.x+o.direction.z*offset,z:start.z-o.direction.x*offset};
  pose=await moveAimPhysical(o,previous,feet);
  assert.ok(!pose.blocked,pose.reason);
  assert.equal(pose.elevation,18);
  assert.deepEqual(pose.bridge.body.feet,feet);
  assert.deepEqual(pose.frame.direction,o.direction);
  assert.ok(distance(pose.bridge.body.eye,previous.bridge.body.eye)<.014001);
 }
});

test('ordinary cue turns keep the eyes over the shaft in both directions',()=>{
 const {o,g,p}=fixture('b-closed');
 const entry=prepareAim({...o,automaticElevation:true,fixedFeet:g.bridge.body.feet});
 assert.ok(!entry.blocked,entry.reason);
 for(const sign of [-1,1]){
  let pose=entry;
  for(let i=1;i<=20;i++){
   const directionAtStep=direction(p.yaw+sign*i*.003);
   const next=solveAutomaticElevation({...o,direction:directionAtStep,continuousAim:true,yawContinuation:true,
    fixedFeet:pose.bridge.body.feet,previousBody:pose.bridge.body,previousBridgeLength:pose.bridge.length,
    previousType:pose.bridge.type});
   assert.ok(!next.blocked,next.reason);
   assert.ok(next.bridge.body.lateralEye<=.003);
   assert.deepEqual(next.bridge.body.feet,entry.bridge.body.feet);
   assert.ok(distance(next.bridge.body.eye,pose.bridge.body.eye)<=.004+.003*.9+1e-8);
   pose=next;
  }
 }
});

test('Q/E continues from an accepted WASD stance near a rail or obstacle',async()=>{
 for (const [id, dx, dz] of [['b-auto-obstacle',-Math.cos(-.5),Math.sin(-.5)],['b-rail-long',0,-1]]) {
  const {o,p}=fixture(id);
  let pose=solveAutomaticElevation(o);
  for(let i=0;i<5;i++){
   const feet=pose.bridge.body.feet;
   pose=await moveAimPhysical(o,pose,{...feet,x:feet.x+dx*.005,z:feet.z+dz*.005});
   assert.ok(!pose.blocked,pose.reason);
  }
  for(const offset of [-.001,.001]){
   const yaw=p.yaw+offset;
   const next=solveAutomaticElevation({...o,direction:direction(yaw),continuousAim:true,yawContinuation:true,
    fixedFeet:pose.bridge.body.feet,previousBody:pose.bridge.body,previousBridgeLength:pose.bridge.length,
    previousType:pose.bridge.type});
   assert.ok(!next.blocked,`${id}: ${next.reason}`);
   assert.ok(Math.abs(next.bridge.body.aimYaw-yaw)<1e-8);
   assert.deepEqual(next.bridge.body.feet,pose.bridge.body.feet);
   assert.ok(distance(next.bridge.body.eye,pose.bridge.body.eye)<.005);
  }
 }
});

test('near-vertical massé can be reached by raising and then struck with the spatial solver',async()=>{
 const balls=Object.entries(presetPositions({white:[0,-.44]},profile)).map(([id,[x,z]])=>({
  id,radius:profile.ball.radius,mass:profile.ball.mass,position:{x,y:profile.ball.radius,z}}));
 const o={ball:balls[0],balls,profile,human,direction:{x:0,z:1},tip:{x:-.36,y:-.36},enumerateAngles:false};
 let pose=solveAutomaticElevation({...o,requestedElevation:80});
 assert.ok(!pose.blocked,pose.reason);
 for(let i=1;i<=45;i++){
  const angle=80+i*.2;
  const next=await solveAimAdjustment({...o,requestedElevation:angle,previousBaseElevation:pose.baseElevation,
   continuousAim:true,editingPose:true,fixedFeet:pose.bridge.body.feet,previousBody:pose.bridge.body,
   previousBridgeLength:pose.bridge.length,previousType:pose.bridge.type},()=>false,'elevation');
  assert.ok(!next.blocked,next.reason);
  assert.ok(Math.abs(next.elevation-angle)<1e-8);
  pose=next;
 }
 assert.equal(pose.elevation,89);
 assert.equal(pose.bridge.type,'masse');
 assert.ok(pose.axis.y<-.999 && pose.maxBack>0 && pose.maxFollow>0);
 const previousCap=Math.sqrt(2*human.maximumAcceleration*pose.maxBack*pose.stability*human.minimumStrengthAngleFactor);
 assert.ok(pose.maxSpeed>previousCap*1.5 && pose.maxSpeed<=profile.cue.maxSpeed);
 const request=buildShotRequest({shotId:'near-vertical',profileId:profile.id,balls,cueDirection:o.direction,
  tipOffset:o.tip,power:pose.maxSpeed,elevation:pose.elevation});
 const shot=simulateShot({...request,dimensionality:3},profile);
 assert.ok(shot.events.some(e=>e.kind==='slate'));
 assert.ok(shot.frames.every(frame=>frame.balls.every(b=>[b.x,b.y,b.z,b.vx,b.vy,b.vz].every(Number.isFinite))));
 assert.ok(Math.abs(shot.finalBalls[0].x)>profile.ball.radius);
});

test('queued aim responses cannot overshoot a reversal or jump across the angle wrap',()=>{
 const anchor=Math.PI-.0003,target=-Math.PI+.0007;
 const requested=boundedAimYaw(target,anchor);
 assert.ok(Math.abs(aimYawOffset(requested,anchor)-.001)<1e-12);
 assert.ok(isAimYawOnRequest(-Math.PI+.0002,anchor,requested));
 assert.ok(!isAimYawOnRequest(-Math.PI+.0017,anchor,requested));
 assert.ok(!isAimYawOnRequest(Math.PI-.002,anchor,requested));
 assert.ok(Math.abs(boundedAimYaw(anchor+.13,anchor)-anchor-MAX_AIM_YAW_STEP)<1e-12);
});

test('a small horizontal edit can lower auto elevation without jumping a full degree',()=>{
 const {g,o,p}=fixture('b-over-45');
 assert.ok(g.elevation>o.requestedElevation);
 const target=p.yaw+.002;
 const next=solveAutomaticElevation({...o,direction:direction(target),continuousAim:true,
  yawContinuation:true,fixedFeet:g.bridge.body.feet,previousBody:g.bridge.body,
  previousBridgeLength:g.bridge.length,previousType:g.bridge.type});
 assert.ok(!next.blocked);
 assert.ok(Math.abs(next.elevation-g.elevation)<.18);
 assert.ok(Math.abs(next.frame.direction.x-Math.sin(target))<1e-10);
});

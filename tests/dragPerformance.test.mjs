import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {solveShot,cueSweepClear} from '../src/shotConstraints.js';
import {solveAutomaticElevation,solveAutomaticElevationAsync} from '../src/automaticElevation.js';
import {LatestJob} from '../src/latestJob.js';
const profile=JSON.parse(fs.readFileSync(new URL('../assets/physics-profile.json',import.meta.url)));
const human=JSON.parse(fs.readFileSync(new URL('../assets/player-profile.json',import.meta.url)));
const ball={id:'white',radius:profile.ball.radius,mass:profile.ball.mass,position:{x:0,y:profile.ball.radius,z:-.35}};
const options={ball,balls:[ball],profile,human,direction:{x:0,z:1},tip:{x:0,y:0},requestedElevation:3,enumerateAngles:false};

test('reused poses retain exact feet, collision clearance and the full original stroke envelope',()=>{
 for(const handedness of [1,-1]) {
  let g=solveAutomaticElevation({...options,handedness});
  const feet=g.bridge.body.feet,metrics={};
  for(const yaw of [.006,.012,.006,0,-.006,0]) {
   const o={...options,handedness,metrics,fixedFeet:feet,previousBody:g.bridge.body,
    previousBridgeLength:g.bridge.length,direction:{x:Math.sin(yaw),z:Math.cos(yaw)}};
   g=solveAutomaticElevation(o);assert.ok(!g.blocked);assert.deepEqual(g.bridge.body.feet,feet);
   assert.ok(cueSweepClear(g.cueOrigin,g.axis,[ball],ball.id,profile,g.maxBack,g.maxFollow).clear);
   const exact=solveShot({...o,requestedElevation:g.elevation,minimumElevationHint:g.elevation,
    previousBody:g.bridge.body,reuseBridgeLength:g.bridge.length,followCueHeight:true});
   assert.ok(!exact.blocked);assert.equal(g.maxBack,exact.maxBack);assert.equal(g.maxFollow,exact.maxFollow);
   assert.ok(Math.abs(g.maxSpeed-exact.maxSpeed)<1e-10);
  }
  assert.ok(metrics.reuseHits>0);
 }
});

test('direction probes certify minimum strokes without enumerating maximum envelopes',()=>{
 const metrics={},g=solveAutomaticElevation({...options,metrics,probeOnly:true});
 assert.ok(!g.blocked);assert.ok(g.maxSpeed>=profile.cue.minSpeed);
 assert.equal(metrics.envelopeSolves||0,0);
 const full=solveAutomaticElevation(options);assert.ok(!full.blocked);assert.ok(full.maxBack>=g.maxBack);
});

test('obsolete angle searches yield to cancellation before exhausting all candidate angles',async()=>{
 let cancelled=false;const metrics={};
 const timer=setTimeout(()=>{cancelled=true;},0);
 try {
  await assert.rejects(solveAutomaticElevationAsync({...options,metrics,fixedFeet:{x:20,y:-profile.table.height,z:20}},()=>cancelled),/superseded/);
  assert.ok(metrics.anglesTested<320);
 }finally{clearTimeout(timer);}
});

test('coalescing cancels one obsolete job and immediately dispatches the newest input',()=>{
 const sent=[],received=[],worker={postMessage:v=>sent.push(v),terminate(){}};
 const jobs=new LatestJob(worker,v=>received.push(v),true,true);
 jobs.request({key:'old'});
 for(let i=0;i<100;i++)jobs.request({key:'new-'+i});
 assert.equal(sent.length,2);assert.deepEqual(sent[1],{cancel:true,key:'old'});
 worker.onmessage({data:{key:'old',cancelled:true}});
 assert.equal(sent.length,3);assert.equal(sent[2].key,'new-99');
 worker.onmessage({data:{key:'new-99',geometry:{blocked:false}}});
 assert.equal(received.at(-1).key,'new-99');assert.equal(jobs.active,null);
});

test('a valid requested direction needs one final envelope rather than intermediate yaw envelopes',async()=>{
 const previousSelf=globalThis.self;let response;
 globalThis.self={postMessage:data=>{response=data;}};
 try {
  await import('../src/postureWorker.js');
  const seed=solveAutomaticElevation(options),yaw=.04;
  await self.onmessage({data:{key:'endpoint',aimFrom:0,profile:true,options:{...options,
    fixedFeet:seed.bridge.body.feet,previousBody:seed.bridge.body,previousBridgeLength:seed.bridge.length,
    direction:{x:Math.sin(yaw),z:Math.cos(yaw)}}}});
  assert.ok(!response.error);assert.ok(!response.geometry.blocked);assert.equal(response.yaw,yaw);
  assert.ok(response.metrics.envelopeSolves<=2);
 }finally{globalThis.self=previousSelf;}
});

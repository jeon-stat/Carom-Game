import test from 'node:test';
import assert from 'node:assert/strict';
import {perimeterCoordinate,perimeterPoint} from '../src/posture.js';
import {makeReturnWalk,advanceReturnWalk} from '../src/returnToCue.js';
const table={length:2.84,width:1.42,railWidth:.125,height:.75},clearance=.16;
test('the next cue ball selects the nearest cushion and feet stay outside the frame',()=>{
 for(const [ball,edge] of [[{x:0,z:.65},'z+'],[{x:0,z:-.65},'z-'],[{x:1.35,z:0},'x+'],[{x:-1.35,z:0},'x-']]){
  const t=perimeterCoordinate(ball,table,clearance),p=perimeterPoint(t,table,clearance);
  if(edge==='z+')assert.ok(p.z>table.width/2+table.railWidth);
  if(edge==='z-')assert.ok(p.z<-(table.width/2+table.railWidth));
  if(edge==='x+')assert.ok(p.x>table.length/2+table.railWidth);
  if(edge==='x-')assert.ok(p.x<-(table.length/2+table.railWidth));
 }
});
test('return walks follow the short perimeter arc, ease in and stop at target',()=>{
 const total=2*(table.length+table.width+4*(table.railWidth+clearance));
 const walk=makeReturnWalk(total-.1,.1,table,clearance);
 assert.ok(Math.abs(walk.delta-.2)<1e-9);
 const before=advanceReturnWalk(walk,walk.duration*.1);
 assert.ok(before.position>walk.from && before.position<walk.from+.02);
 for(let i=0;i<100;i++){
  const sample=advanceReturnWalk(walk,.02),p=perimeterPoint(sample.position,table,clearance);
  assert.ok(Math.abs(p.x)>=table.length/2+table.railWidth || Math.abs(p.z)>=table.width/2+table.railWidth);
 }
 const final=advanceReturnWalk(walk,1);
 assert.equal(final.done,true);assert.ok(Math.abs(final.position-(total+.1))<1e-9);
});

import * as THREE from '../vendor/three.module.min.js';
import {TrajectoryPlayer} from '../src/trajectoryPlayer.js';
import {newMatch,resolveShot} from '../src/matchRules.js';
test('return position uses next player cue ball only when final motion frame completes',()=>{
 const ball=id=>({id,radius:.03,position:new THREE.Vector3(),mesh:{position:new THREE.Vector3(),quaternion:new THREE.Quaternion()},velocity:new THREE.Vector3(),angularVelocity:new THREE.Vector3()});
 const balls=new Map([['white',ball('white')],['yellow',ball('yellow')]]);let result=null;
 const player=new TrajectoryPlayer(balls,{onComplete:()=>{const next=resolveShot(newMatch(),[]);const cue=balls.get(next.turn===0?'white':'yellow');result=perimeterPoint(perimeterCoordinate(cue.position,table,clearance),table,clearance)}});
 player.play({frames:[{t:0,balls:[{id:'white',x:0,y:.03,z:0},{id:'yellow',x:0,y:.03,z:0}]},{t:1,balls:[{id:'white',x:-1.3,y:.03,z:0},{id:'yellow',x:0,y:.03,z:.65}]}]});
 player.update(.5);assert.equal(result,null);
 player.update(.5);assert.ok(result.z>table.width/2+table.railWidth);
});

test('short path stays correct after multiple manual laps in either direction',()=>{
 const total=2*(table.length+table.width+4*(table.railWidth+clearance));
 for(const laps of [-20,20]){
  const walk=makeReturnWalk(laps*total+.1,total-.1,table,clearance);
  assert.ok(Math.abs(walk.delta+.2)<1e-8);
 }
});

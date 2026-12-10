import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import * as THREE from '../vendor/three.module.min.js';
import {buildTableModel} from '../src/tableModel.js';import{cushionSection,tableMarkers,railSurfaceHeight,railEndWidth}from '../src/tableGeometry.js';
import{presets,presetPositions}from '../src/presets.js';import{bridgePresets}from '../src/bridgePresets.js';import{solveAutomaticElevation}from '../src/automaticElevation.js';import{surfaceHeight}from '../src/posture.js';import{cueSweepClear}from '../src/shotConstraints.js';import{railBoxes}from '../src/physics/spatial.js';import{simulateShot}from '../src/physics/engine.js';import{buildShotRequest}from '../src/shotRequestBuilder.js';
const profile=JSON.parse(fs.readFileSync(new URL('../assets/physics-profile.json',import.meta.url))),human=JSON.parse(fs.readFileSync(new URL('../assets/player-profile.json',import.meta.url))),t=profile.table,R=profile.ball.radius;
const near=(a,b,e=1e-7)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
const ball=(id,x,z)=>({id,radius:R,mass:profile.ball.mass,position:{x,y:R,z}});
test('domestic medium render bounds, support heights and twenty 306mm points share profile dimensions',()=>{
 assert.equal(t.length,2.448);assert.equal(t.width,1.224);assert.equal(2*R,.0655);assert.equal(t.cushionHeight,.04);
 const g=new THREE.Group(),m=new THREE.MeshStandardMaterial();buildTableModel(g,profile,{frame:m,wood:m,cloth:m,cushion:m,metal:m});
 const bounds=new THREE.Box3().setFromObject(g);near(bounds.max.x-bounds.min.x,2.720);near(bounds.max.z-bounds.min.z,1.500);near(bounds.min.y,-t.height);near(bounds.max.y,.0445);
 const pts=tableMarkers(t);assert.equal(pts.length,20);for(const p of pts)near(surfaceHeight(p,t),p.y-.00025);
 const along=pts.slice(0,7);for(let i=1;i<along.length;i++)near(along[i].x-along[i-1].x,.306);
 const sec=cushionSection(t);assert.equal(sec[0][0],0);assert.equal(sec[1][0],0);assert.ok(R>sec[0][1] && R<sec[1][1]);
});
test('cue clearance and physical bridge support use the rendered rubber roof and wooden top',()=>{
 for(const d of [0,.001,.02,.044,.05,.09]){const p={x:0,z:t.width/2+d};near(surfaceHeight(p,t),railSurfaceHeight(p,t));}
 const o={x:0,y:.049,z:t.width/2+.08},axis={x:1,y:0,z:0};assert.equal(cueSweepClear(o,axis,[],'white',profile,0,0).clear,false);
 o.y=.065;assert.equal(cueSweepClear(o,axis,[],'white',profile,0,0).clear,true);
 const boxes=railBoxes(profile);assert.equal(boxes,railBoxes(profile));assert.ok(boxes.length>4);
 for(const box of boxes){assert.ok(box[0].every((v,i)=>v<=box[1][i]));assert.ok(box[1][2]<=.04400001);}
});
test('domestic-size developer layouts stay inside the nose bounds and larger balls do not overlap',()=>{
 for(const p of [...presets,...bridgePresets]){const bs=Object.entries(presetPositions(p,profile)).map(([id,[x,z]])=>ball(id,x,z));
  for(const b of bs){assert.ok(Math.abs(b.position.x)<=t.length/2-R+1e-8,p.id);assert.ok(Math.abs(b.position.z)<=t.width/2-R+1e-8,p.id);}
  for(let i=0;i<bs.length;i++)for(let j=i+1;j<bs.length;j++)assert.ok(Math.hypot(bs[i].position.x-bs[j].position.x,bs[i].position.z-bs[j].position.z)>=2*R-1e-8,p.id);
 }
});
test('domestic frozen long, short and corner supports produce real collision-clear shots',()=>{
 for(const id of ['b-closed','b-frozen-long','b-frozen-short','b-corner-frozen']){const p=bridgePresets.find(p=>p.id===id),balls=Object.entries(presetPositions(p,profile)).map(([id,[x,z]])=>ball(id,x,z));const g=solveAutomaticElevation({ball:balls[0],balls,profile,human,direction:{x:Math.sin(p.yaw),z:Math.cos(p.yaw)},tip:{x:0,y:0},requestedElevation:p.elevation,enumerateAngles:false});assert.ok(!g.blocked,id+' '+g.reason);assert.ok(cueSweepClear(g.cueOrigin,g.axis,balls,'white',profile,g.maxBack,g.maxFollow).clear,id);near(g.bridge.anchor.y,surfaceHeight(g.bridge.anchor,t));}
});
test('two successive cushion contacts use the same visible perpendicular nose planes',()=>{
 const balls=[ball('white',t.length/2-R-.18,t.width/2-R-.12)];const q=buildShotRequest({balls,cueDirection:{x:1,z:.72},power:1.5,tipOffset:{x:0,y:0},elevation:0,profileId:profile.id});q.dimensionality=3;const result=simulateShot(q,profile);const contacts=result.events.filter(e=>e.type==='cushion'||e.kind==='cushion');assert.ok(contacts.length>=2,JSON.stringify(result.events.slice(0,5)));
 for(const f of result.frames)for(const b of f.balls){assert.ok(Math.abs(b.x)<=t.length/2-R+1e-6);assert.ok(Math.abs(b.z)<=t.width/2-R+1e-6);}
});

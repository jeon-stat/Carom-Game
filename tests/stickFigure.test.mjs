import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.min.js';
import {twoLink} from '../src/stickFigure.js';

test('two-link visualization preserves segment lengths and reaches feasible targets',()=>{
  const origin=new THREE.Vector3(0,0,0);
  for(const target of [new THREE.Vector3(.3,-.4,.1),new THREE.Vector3(.6,0,0),new THREE.Vector3(0,.1,.1)]){
    const result=twoLink(origin,target,.35,.35,new THREE.Vector3(0,0,1));
    assert.ok(result.reachable);
    assert.ok(Math.abs(origin.distanceTo(result.joint)-.35)<1e-8);
    assert.ok(Math.abs(result.joint.distanceTo(result.end)-.35)<1e-8);
    assert.ok(result.end.distanceTo(target)<1e-8);
  }
});
test('unreachable visualization targets are flagged and do not stretch links',()=>{
  const start=new THREE.Vector3(), end=new THREE.Vector3(1.2,0,0);
  const result=twoLink(start,end,.35,.35,new THREE.Vector3(0,1,0));
  assert.equal(result.reachable,false);
  assert.ok(Math.abs(start.distanceTo(result.joint)-.35)<1e-8);
  assert.ok(Math.abs(result.joint.distanceTo(result.end)-.35)<1e-8);
});

import {segmentTableCollision} from '../src/stickFigure.js';
test('visual collision check distinguishes cloth, rail and clear arm segments',()=>{
  const table={length:2.84,width:1.42,railWidth:.125,cushionHeight:.037,height:.75};
  const v=(x,y,z)=>new THREE.Vector3(x,y,z);
  assert.equal(segmentTableCollision(v(0,.2,0),v(.2,.2,0),.03,table),false);
  assert.equal(segmentTableCollision(v(0,-.01,0),v(.2,-.01,0),.03,table),true);
  assert.equal(segmentTableCollision(v(0,.04,.75),v(.2,.04,.75),.03,table),true);
  assert.equal(segmentTableCollision(v(0,-.4,1.2),v(.2,-.4,1.2),.03,table),false);
});

import {armGeometry} from '../src/riggedAvatar.js';
test('first-person mesh keeps only triangles weighted to selected arm bones',()=>{
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,1,0,0,0,1,0,2,0,0,2,1,0,3,0,0],3));
  g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute([1,0,0,0,1,0,0,0,2,0,0,0,3,0,0,0,3,0,0,0,3,0,0,0],4));
  g.setAttribute('skinWeight',new THREE.Float32BufferAttribute([1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0],4));
  g.setIndex([0,1,2,3,4,5]);
  const filtered=armGeometry(g,new Set([1,2]));
  assert.deepEqual(Array.from(filtered.index.array),[0,1,2]);
  assert.equal(g.index.count,6);
});

import {slimArmGeometry} from '../src/riggedAvatar.js';
test('first-person arm becomes thinner without shortening its axis',()=>{
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute([1,2,0,0,4,2,0,0,0],3));
 g.setIndex([0,1,2]);
 slimArmGeometry(g,new THREE.Vector3(0,0,0),new THREE.Vector3(0,5,0),.6);
 const p=g.getAttribute('position');
 assert.ok(Math.abs(p.getX(0)-.6)<1e-6);assert.equal(p.getY(0),2);
 assert.ok(Math.abs(p.getZ(1)-1.2)<1e-6);assert.equal(p.getY(1),4);
});

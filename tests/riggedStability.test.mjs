import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../vendor/three.module.min.js';
import {GLTFLoader} from '../vendor/addons/GLTFLoader.js';
import {RiggedAvatar} from '../src/riggedAvatar.js';
import {solveShot} from '../src/shotConstraints.js';
import {bodyPresets} from '../src/bodyPresets.js';
import {presetPositions} from '../src/presets.js';
const profile=JSON.parse(fs.readFileSync(new URL('../assets/physics-profile.json',import.meta.url)));
const human=JSON.parse(fs.readFileSync(new URL('../assets/player-profile.json',import.meta.url)));
test('the actual rig keeps one contact vertex stable and tracks the cue while aiming',async()=>{
 const bytes=fs.readFileSync(new URL('../assets/models/polyone-stickman.glb',import.meta.url));
 const asset=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 const rig=new RiggedAvatar(new THREE.Scene(),asset.scene), preset=bodyPresets.find(p=>p.id==='body-normal');
 const balls=Object.entries(presetPositions(preset)).map(([id,[x,z]])=>({id,radius:profile.ball.radius,mass:profile.ball.mass,position:{x,y:profile.ball.radius,z}}));
 const tipIndex=rig.handTipVertex.Left;let previous;
 for(let k=0;k<12;k++){
  const yaw=preset.yaw+k*.001,direction={x:Math.sin(yaw),z:Math.cos(yaw)};
  const g=solveShot({ball:balls[0],balls,direction,tip:{x:0,y:0},requestedElevation:5,profile,human,fixedFeet:{x:preset.feet[0],y:-profile.table.height,z:preset.feet[1]},enumerateAngles:false});
  assert.ok(g.bridge,`missing bridge ${k}`);
  const axis=new THREE.Vector3(g.axis.x,g.axis.y,g.axis.z);
  rig.update({body:g.bridge.body,bridge:g.bridge,axis,pull:.015,feet:g.bridge.body.feet,direction,standing:false,firstPerson:true,handedness:1,dt:1/60});
  assert.equal(rig.handTipVertex.Left,tipIndex);
  if(previous)assert.ok(previous.angleTo(rig.bones.LeftUpperArm.quaternion)<.15,'joint rotated abruptly');
  previous=rig.bones.LeftUpperArm.quaternion.clone();
  const arm=rig.firstPersonArms.Left,point=new THREE.Vector3().fromBufferAttribute(arm.geometry.getAttribute('position'),tipIndex);
  arm.skeleton.update();arm.applyBoneTransform(tipIndex,point);arm.localToWorld(point);
  let down=new THREE.Vector3(0,-1,0).addScaledVector(axis,axis.y).normalize();
  const target=new THREE.Vector3(g.bridge.support.x,g.bridge.support.y,g.bridge.support.z).addScaledVector(down,.008);
  assert.ok(point.distanceTo(target)<1e-5,`contact drift ${point.distanceTo(target)}`);
 }
});

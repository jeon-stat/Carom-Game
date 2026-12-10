import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/addons/GLTFLoader.js';
import { twoLink } from './stickFigure.js';

// PolyOne Studio CC BY 4.0 skinned character. The game owns the stance and cue.
export class RiggedAvatar {
 static async create(scene) {
  const asset = await new GLTFLoader().loadAsync(new URL('../assets/models/polyone-stickman.glb',import.meta.url).href);
  return new RiggedAvatar(scene,asset.scene);
 }
 constructor(scene,model) {
  this.group=new THREE.Group();scene.add(this.group);this.group.add(model);this.model=model;
  const names={Hips:'Root_00',Spine:'Spine_01',Chest:'Spine1_02',
   LeftUpperArm:'LeftArm_08',LeftLowerArm:'LeftForeArm_09',LeftHand:'LeftHand_010',
   RightUpperArm:'RightArm_012',RightLowerArm:'RightForeArm_013',RightHand:'RightHand_014',
   LeftUpperLeg:'LeftUpLeg_015',LeftLowerLeg:'LeftLeg_016',LeftFoot:'LeftFoot_017',
   RightUpperLeg:'RightUpLeg_018',RightLowerLeg:'RightLeg_019',RightFoot:'RightFoot_020'};
  const original={};model.traverse(o=>{if(o.isBone)original[o.name]=o;if(o.isSkinnedMesh){o.frustumCulled=false;o.castShadow=true}});
  this.bones=Object.fromEntries(Object.entries(names).map(([k,v])=>[k,original[v]]));
  if(Object.values(this.bones).some(x=>!x))throw new Error('PolyOne stickman skeleton is incomplete');
  this.rest=Object.fromEntries(Object.entries(this.bones).map(([n,b])=>[n,b.quaternion.clone()]));
  this.scale=1.7/1.7952804565429688;this.group.scale.setScalar(this.scale);
  this.target=new THREE.Vector3();this.visible=false;
 }
 point(name){return this.bones[name].getWorldPosition(new THREE.Vector3())}
 aim(name,child,target){
  const bone=this.bones[name],a=this.point(name),b=this.point(child),from=b.sub(a).normalize(),to=target.clone().sub(a).normalize();
  if(!from.lengthSq()||!to.lengthSq())return;
  const delta=new THREE.Quaternion().setFromUnitVectors(from,to),world=bone.getWorldQuaternion(new THREE.Quaternion()),parent=bone.parent.getWorldQuaternion(new THREE.Quaternion());
  bone.quaternion.copy(parent.invert().multiply(delta.multiply(world)));this.group.updateMatrixWorld(true);
 }
 limb(prefix, upper, lower, end, target, bend){
  const a=this.point(upper),b=this.point(lower),c=this.point(end),l1=a.distanceTo(b),l2=b.distanceTo(c);
  const solved=twoLink(a,target,l1,l2,bend);
  this.aim(upper,lower,solved.joint);this.aim(lower,end,solved.end);
  return solved.reachable;
 }
 update({body,bridge,axis,pull,feet,direction,standing,firstPerson,handedness}){
  this.group.visible=!firstPerson && !!feet && !!direction;
  if(!this.group.visible)return;
  for(const [n,q] of Object.entries(this.rest))this.bones[n].quaternion.copy(q);
  const f=new THREE.Vector3(direction.x,0,direction.z).normalize();
  const right=new THREE.Vector3(-f.z,0,f.x),F=new THREE.Vector3(feet.x,feet.y,feet.z);
  const hip=standing||!body?F.clone().add(new THREE.Vector3(0,.91,0)):new THREE.Vector3(body.pelvis.x,body.pelvis.y,body.pelvis.z);
  // Match this asset's own hip-to-floor distance to the ground anchor.
  hip.y -= Math.max(0, .91 - .8155677795410156 * this.scale);
  const yaw=standing||!body?Math.atan2(f.x,f.z):body.torsoYaw;
  this.group.rotation.set(0,yaw,0);this.group.position.copy(hip).add(new THREE.Vector3(0,-.8155677795410156*this.scale,0));this.group.updateMatrixWorld(true);
  if(standing||!body||!bridge){
   for(const side of ['Left','Right']){
    const shoulder=this.point(side+'UpperArm');
    this.aim(side+'UpperArm',side+'LowerArm',shoulder.clone().add(new THREE.Vector3(0,-.3,0)));
    const elbow=this.point(side+'LowerArm');
    this.aim(side+'LowerArm',side+'Hand',elbow.clone().add(new THREE.Vector3(0,-.3,0)));
   }
  } else {
   const chest=new THREE.Vector3(body.chest.x,body.chest.y,body.chest.z);
   this.aim('Spine','Chest',chest);this.group.updateMatrixWorld(true);
   const side=handedness===-1?'Right':'Left',other=side==='Left'?'Right':'Left';
   const support=new THREE.Vector3(bridge.support.x,bridge.support.y-.025,bridge.support.z);
   const grip=new THREE.Vector3(body.grip.x,body.grip.y,body.grip.z).addScaledVector(axis,-pull);
   const bridgeReachable=this.limb(side,side+'UpperArm',side+'LowerArm',side+'Hand',support,new THREE.Vector3(0,-1,0).addScaledVector(right,-.4));
   const gripReachable=this.limb(other,other+'UpperArm',other+'LowerArm',other+'Hand',grip,new THREE.Vector3(0,1,0));
   this.diagnostics={bridgeReachable,gripReachable};
   for(const [name,sign] of [['Left',-1],['Right',1]]){
    const step=sign===1?-.16:.1,foot=F.clone().addScaledVector(right,sign*.15).addScaledVector(f,step).add(new THREE.Vector3(0,.06,0));
    this.limb(name,name+'UpperLeg',name+'LowerLeg',name+'Foot',foot,f.clone());
   }
  }
  this.group.updateMatrixWorld(true);
 }
}

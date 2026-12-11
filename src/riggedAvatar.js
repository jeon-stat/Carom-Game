import * as THREE from '../vendor/three.module.min.js';
import { GLTFLoader } from '../vendor/addons/GLTFLoader.js';
import { twoLink } from './stickFigure.js';

// Preserve the original skeleton and material; isolate the local bridge arm.
export function armGeometry(source, joints){
 const geo=source.clone(), index=source.index, skin=source.getAttribute('skinIndex'), weights=source.getAttribute('skinWeight');
 const influences=(v)=>{let sum=0;for(let k=0;k<4;k++)if(joints.has(skin.getComponent(v,k)))sum+=weights.getComponent(v,k);return sum};
 const indices=[];
 for(let i=0;i<index.count;i+=3){const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);if(influences(a)>=.5&&influences(b)>=.5&&influences(c)>=.5)indices.push(a,b,c)}
 if(!indices.length)throw new Error('The selected arm contains no mesh triangles');
 geo.setIndex(indices);return geo;
}

// Narrow only the first-person copy around the original forearm axis.
// The shipped source mesh and its skeleton remain untouched.
export function slimArmGeometry(geometry,start,end,ratio){
 const position=geometry.getAttribute('position'),axis=end.clone().sub(start).normalize(),p=new THREE.Vector3();
 for(let i=0;i<position.count;i++){
  p.fromBufferAttribute(position,i);const delta=p.clone().sub(start),along=delta.dot(axis);
  const radial=delta.addScaledVector(axis,-along);
  p.addScaledVector(radial,ratio-1);position.setXYZ(i,p.x,p.y,p.z);
 }
 position.needsUpdate=true;return geometry;
}

// PolyOne Studio CC BY 4.0 skinned character. The game owns the stance and cue.
export class RiggedAvatar {
 static async create(scene) {
  const asset = await new GLTFLoader().loadAsync(new URL('../assets/models/polyone-stickman.glb',import.meta.url).href);
  return new RiggedAvatar(scene,asset.scene);
 }
 constructor(scene,model) {
  this.group=new THREE.Group();scene.add(this.group);this.group.add(model);this.model=model;
  const names={Hips:'Root_00',Spine:'Spine_01',Chest:'Spine1_02',UpperChest:'Spine2_03',
   LeftUpperArm:'LeftArm_08',LeftLowerArm:'LeftForeArm_09',LeftHand:'LeftHand_010',
   RightUpperArm:'RightArm_012',RightLowerArm:'RightForeArm_013',RightHand:'RightHand_014',
   LeftUpperLeg:'LeftUpLeg_015',LeftLowerLeg:'LeftLeg_016',LeftFoot:'LeftFoot_017',
   RightUpperLeg:'RightUpLeg_018',RightLowerLeg:'RightLeg_019',RightFoot:'RightFoot_020'};
  const original={};this.mesh=null;
  model.traverse(o=>{if(o.isBone)original[o.name]=o;if(o.isSkinnedMesh){this.mesh=o;o.frustumCulled=false;o.castShadow=true}});
  this.bones=Object.fromEntries(Object.entries(names).map(([k,v])=>[k,original[v]]));
  if(Object.values(this.bones).some(x=>!x))throw new Error('PolyOne stickman skeleton is incomplete');
  this.mesh.material=Array.isArray(this.mesh.material)?this.mesh.material.map(m=>m.clone()):this.mesh.material.clone();
  this.rest=Object.fromEntries(Object.entries(this.bones).map(([n,b])=>[n,b.quaternion.clone()]));
  this.scale=1.60/1.7952804565429688;this.group.scale.setScalar(this.scale);
  this.group.updateMatrixWorld(true);
  this.firstPersonArms={};this.handTipVertex={};this.previousPose=null;
  for(const side of ['Left','Right']){
   const selected=new Set([side+'Arm_08',side+'ForeArm_09',side+'Hand_010'].map(n=>n.replace('RightArm_08','RightArm_012').replace('RightForeArm_09','RightForeArm_013').replace('RightHand_010','RightHand_014')));
   const skeleton=this.mesh.skeleton, ids=new Set(skeleton.bones.map((b,i)=>selected.has(b.name)?i:-1).filter(i=>i>=0));
   if(ids.size!==3)throw new Error('Cannot locate bridge arm joints in PolyOne mesh');
   const geometry=armGeometry(this.mesh.geometry,ids);
   const start=this.mesh.worldToLocal(this.point(side+'LowerArm'));
   const end=this.mesh.worldToLocal(this.point(side+'Hand'));
   slimArmGeometry(geometry,start,end,.60);
   const arm=new THREE.SkinnedMesh(geometry,this.mesh.material);
   arm.position.copy(this.mesh.position);arm.quaternion.copy(this.mesh.quaternion);arm.scale.copy(this.mesh.scale);
   arm.bind(skeleton,this.mesh.bindMatrix);arm.bindMode=this.mesh.bindMode;arm.frustumCulled=false;arm.castShadow=true;
   arm.visible=false;this.mesh.parent.add(arm);this.firstPersonArms[side]=arm;
   const handId=skeleton.bones.indexOf(this.bones[side+'Hand']);
   const skin=geometry.getAttribute('skinIndex'),weights=geometry.getAttribute('skinWeight');
   const unique=new Set(geometry.index.array),vertices=[];
   for(const v of unique){let w=0;for(let k=0;k<4;k++)if(skin.getComponent(v,k)===handId)w+=weights.getComponent(v,k);if(w>.5)vertices.push(v)}
   // Pick a fixed distal vertex once in the bind pose. Re-selecting from a
   // changing surface every frame made the whole arm jump while aiming.
   const axis=end.clone().sub(start).normalize(),position=geometry.getAttribute('position');
   let tip=-1,best=-Infinity;
   for(const v of vertices){const p=new THREE.Vector3().fromBufferAttribute(position,v);const projection=p.sub(end).dot(axis);if(projection>best){best=projection;tip=v}}
   if(tip<0)throw new Error('Cannot locate the bridge hand tip');
   this.handTipVertex[side]=tip;
  }
  this.target=new THREE.Vector3();this.visible=false;
 }
 setColor(color){
  if(this.bodyColor===color)return;this.bodyColor=color;
  for(const material of (Array.isArray(this.mesh.material)?this.mesh.material:[this.mesh.material])){
   if(!material.color)continue;material.userData.baseColor??=material.color.clone();
   material.color.copy(material.userData.baseColor).multiply(new THREE.Color(color));
  }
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
 update({body,bridge,axis,pull,feet,direction,standing,firstPerson,handedness,dt=0}){
  this.group.visible=!!feet && !!direction && (!firstPerson || (!standing && !!bridge && !!body));
  this.mesh.visible=!firstPerson;
  this.firstPersonArms.Left.visible=firstPerson && handedness!==-1;
  this.firstPersonArms.Right.visible=firstPerson && handedness===-1;
  if(!this.group.visible){this.previousPose=null;return}
  if(firstPerson && !standing && bridge){
   this.updateLocalArm(bridge,direction,handedness,body);
   return;
  }
  const poseKey=`${firstPerson}:${standing}:${handedness}`;
  this.localArmKey=null;
  const previous=this.previousPose?.key===poseKey?this.previousPose:null;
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
   // Share the bend between adjacent spine bones so the waist does not fold
   // at a single joint and the pelvis keeps its original proportions.
   this.aim('Spine','Chest',chest);
   this.bones.Spine.quaternion.slerp(this.rest.Spine,.5);
   this.group.updateMatrixWorld(true);
   this.aim('Chest','UpperChest',chest);
   this.group.updateMatrixWorld(true);
   const side=handedness===-1?'Right':'Left',other=side==='Left'?'Right':'Left';
   const support=new THREE.Vector3(bridge.support.x,bridge.support.y-.060,bridge.support.z);
   const grip=new THREE.Vector3(body.grip.x,body.grip.y,body.grip.z).addScaledVector(axis,-pull);
   const bridgeReachable=this.limb(side,side+'UpperArm',side+'LowerArm',side+'Hand',support,new THREE.Vector3(0,-1,0).addScaledVector(right,-.4));
   const gripReachable=this.limb(other,other+'UpperArm',other+'LowerArm',other+'Hand',grip,new THREE.Vector3(0,1,0));
   this.diagnostics={bridgeReachable,gripReachable};
   for(const [name,sign] of [['Left',-1],['Right',1]]){
    const step=sign===1?-.16:.1,foot=F.clone().addScaledVector(right,sign*.15).addScaledVector(f,step).add(new THREE.Vector3(0,.06,0));
    this.limb(name,name+'UpperLeg',name+'LowerLeg',name+'Foot',foot,f.clone());
   }
  }
  // Remote full-body transitions use their existing rotation blend.
  // The local arm returned above uses its fixed cue-space pose.
  const alpha=1-Math.exp(-Math.max(0,Math.min(dt,.1))*16);
  if(previous && !firstPerson)for(const [n,b] of Object.entries(this.bones)){const target=b.quaternion.clone();b.quaternion.copy(previous.bones[n]).slerp(target,alpha)}
  this.previousPose={key:poseKey,bones:Object.fromEntries(Object.entries(this.bones).map(([n,b])=>[n,b.quaternion.clone()]))};
  this.group.updateMatrixWorld(true);

 }
 // Cache one deterministic body/hand pose. A fixed hand vertex anchors it;
 // no bridge-family search or moving vertex selection occurs during rendering.
 updateLocalArm(bridge,direction,handedness,body){
  const side=handedness===-1?'Right':'Left', sign=handedness===-1?-1:1;
  this.localArms ||= {};
  if(!this.localArms[side]){
   for(const [n,q] of Object.entries(this.rest))this.bones[n].quaternion.copy(q);
   this.group.rotation.set(0,0,0);this.group.position.set(0,0,0);
   this.group.updateMatrixWorld(true);
   const shoulder=this.point(side+'UpperArm');
   const target=shoulder.clone().add(new THREE.Vector3(-sign*.18,-.12,.48));
   this.limb(side,side+'UpperArm',side+'LowerArm',side+'Hand',target,new THREE.Vector3(-sign*.4,-1,0));
   const arm=this.firstPersonArms[side],i=this.handTipVertex[side];
   const tip=new THREE.Vector3().fromBufferAttribute(arm.geometry.getAttribute('position'),i);
   this.group.updateMatrixWorld(true);arm.skeleton.update();arm.applyBoneTransform(i,tip);arm.localToWorld(tip);
   this.localArms[side]={shoulderVector:shoulder.clone().sub(tip),offset:tip.negate(),bones:Object.fromEntries(Object.entries(this.bones).map(([n,b])=>[n,b.quaternion.clone()]))};
  }
  const pose=this.localArms[side],yaw=Math.atan2(direction.x,direction.z);
  const key=[side,bridge.support.x,bridge.support.y,bridge.support.z,body?.bridgeShoulder?.x,body?.bridgeShoulder?.y,body?.bridgeShoulder?.z,body?.eye?.x,body?.eye?.y,body?.eye?.z,yaw].join('/');
  if(this.localArmKey===key)return;
  this.localArmKey=key;
  for(const [n,q] of Object.entries(pose.bones))this.bones[n].quaternion.copy(q);
  const hand=new THREE.Vector3(sign*.022,-.008,0).applyAxisAngle(new THREE.Vector3(0,1,0),yaw)
   .add(new THREE.Vector3(bridge.support.x,bridge.support.y,bridge.support.z));
  if(body?.bridgeShoulder){
   for(const [n,q] of Object.entries(this.rest))this.bones[n].quaternion.copy(q);
   this.group.rotation.set(0,yaw,0);this.group.position.set(0,0,0);this.group.updateMatrixWorld(true);
   const shoulder=new THREE.Vector3(body.bridgeShoulder.x,body.bridgeShoulder.y,body.bridgeShoulder.z);
   this.group.position.add(shoulder.sub(this.point(side+'UpperArm')));this.group.updateMatrixWorld(true);
   this.limb(side,side+'UpperArm',side+'LowerArm',side+'Hand',hand,new THREE.Vector3(0,-1,0));
   const arm=this.firstPersonArms[side],v=new THREE.Vector3().fromBufferAttribute(arm.geometry.getAttribute('position'),this.handTipVertex[side]);
   arm.skeleton.update();arm.applyBoneTransform(this.handTipVertex[side],v);arm.localToWorld(v);
   this.group.position.add(hand.clone().sub(v));
   this.group.updateMatrixWorld(true);
   // A virtual 170cm body and this 160cm asset have different reach. Do not
   // force the asset's upper arm through the head to reach the virtual shoulder.
   const eye=new THREE.Vector3(body.eye.x,body.eye.y,body.eye.z),elbow=this.point(side+'LowerArm'),upper=this.point(side+'UpperArm');
   const gap=Math.min(new THREE.Line3(upper,elbow).closestPointToPoint(eye,true,new THREE.Vector3()).distanceTo(eye),
    new THREE.Line3(elbow,hand).closestPointToPoint(eye,true,new THREE.Vector3()).distanceTo(eye));
   const blend=THREE.MathUtils.smoothstep(gap,.14,.22);
   if(blend<1){
    for(const [n,q] of Object.entries(pose.bones))this.bones[n].quaternion.slerp(q,1-blend);
    const baked=hand.clone().add(pose.offset.clone().applyQuaternion(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),yaw)));
    this.group.position.lerp(baked,1-blend);this.group.updateMatrixWorld(true);arm.skeleton.update();
    v.fromBufferAttribute(arm.geometry.getAttribute('position'),this.handTipVertex[side]);arm.applyBoneTransform(this.handTipVertex[side],v);arm.localToWorld(v);
    this.group.position.add(hand.clone().sub(v));
   }
  }else {this.group.rotation.set(0,yaw,0);this.group.position.copy(hand).add(pose.offset.clone().applyQuaternion(this.group.quaternion));}
  this.group.updateMatrixWorld(true);
  this.diagnostics={localArm:'body-oriented-fixed-pose',support:{...bridge.support},shoulder:this.point(side+'UpperArm'),elbow:this.point(side+'LowerArm'),hand,eye:body?.eye};
 }
}

import * as T from '../vendor/three.module.min.js';

// Two-link analytic joint: both bones keep their dimensions even near reach limits.
export function twoLink(a,b,l1,l2,bend){
 const d=new T.Vector3().subVectors(b,a), dist=d.length(), reach=Math.min(l1+l2-1e-5,Math.max(Math.abs(l1-l2)+1e-5,dist));
 const axis=d.lengthSq()?d.normalize():new T.Vector3(0,-1,0), end=a.clone().addScaledVector(axis,reach),along=(l1*l1-l2*l2+reach*reach)/(2*reach),alt=Math.sqrt(Math.max(0,l1*l1-along*along));
 const side=bend.clone().addScaledVector(axis,-bend.dot(axis));if(side.lengthSq()<1e-8)side.set(0,0,1).addScaledVector(axis,-axis.z);side.normalize();
 return {joint:a.clone().addScaledVector(axis,along).addScaledVector(side,alt),end,reachable:Math.abs(dist-reach)<.002};
}
// Conservative sampling for choosing visible elbow bends. A diagnostic, not a shot solver.
export function segmentTableCollision(a,b,r,table,skipEnd=false){
 if(!table)return false;
 const hx=table.length/2,hz=table.width/2,outerX=hx+table.railWidth,outerZ=hz+table.railWidth;
 for(let i=0;i<=16-(skipEnd?2:0);i++){
  const t=i/16,x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t,z=a.z+(b.z-a.z)*t;
  if(Math.abs(x)>outerX+r||Math.abs(z)>outerZ+r||y < -table.height-r)continue;
  const rail=Math.abs(x)>hx-r||Math.abs(z)>hz-r;
  if(y<(rail?table.cushionHeight:0)+r)return true;
 }
 return false;
}
function chooseArm(start,end,preferred,side,table,bridge){
 let best=null;
 for(const bend of [preferred,side,side.clone().negate(),new T.Vector3(0,1,0),new T.Vector3(0,-1,0)]){
  const pose=twoLink(start,end,.35,.35,bend);
  const collision=segmentTableCollision(start,pose.joint,.035,table)||segmentTableCollision(pose.joint,pose.end,.03,table,bridge);
  const verticalPenalty=bridge?0:Math.max(0,pose.end.y-pose.joint.y)*4;
  const score=(collision?100:0)+(pose.reachable?0:10)+verticalPenalty+pose.joint.distanceTo(start.clone().add(preferred.clone().multiplyScalar(.15)))*.04;
  if(!best||score<best.score)best={...pose,collision,score};
 }
 return best;
}
const V=p=>new T.Vector3(p.x,p.y,p.z);
// One articulated instance. No network or physics ownership; callers provide poses.
export class StickFigure {
 constructor(scene,{color=0xf3f1ec}={}){
  this.group=new T.Group();scene.add(this.group);this.parts={};this.firstPerson=false;this.initialized=false;this.previousFeet=null;this.walkPhase=0;this.targets={};
  this.skin=new T.MeshStandardMaterial({color,roughness:.66,metalness:0});
  this.outline=new T.MeshBasicMaterial({color:0x111315,side:T.BackSide});
  this.sphere=new T.SphereGeometry(1,20,14);this.link=new T.CapsuleGeometry(.04,.27,6,16);
  for(const name of ['torso','pelvis','neck','head','bridgeUpper','bridgeLower','bridgeHand','gripUpper','gripLower','gripHand','leftThigh','leftShin','leftFoot','rightThigh','rightShin','rightFoot']){
   const part=new T.Group(),geo=['torso','pelvis','head','bridgeHand','gripHand','leftFoot','rightFoot'].includes(name)?this.sphere:this.link;
   const shell=new T.Mesh(geo,this.outline),skin=new T.Mesh(geo,this.skin);shell.renderOrder=20;skin.renderOrder=21;shell.scale.setScalar(1.10);part.add(shell,skin);this.group.add(part);this.parts[name]=part;
  }
 }
 setColor(value){this.skin.color.set(value)}
 setLink(name,a,b,r){const p=this.parts[name],d=new T.Vector3().subVectors(b,a),len=d.length();p.position.copy(a).add(b).multiplyScalar(.5);p.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());p.scale.set(r/.04,Math.max(.001,(len+2*r)/.35),r/.04)}
 setBall(name,p,scale){const x=this.parts[name];x.position.copy(p);x.scale.set(...scale)}
 update({body,bridge,axis,pull=0,feet,standing=false,firstPerson=true,dt=0,direction,headFocus,table,handedness="right"}){
  if(!feet||!direction){this.group.visible=false;return}this.group.visible=true;
  const f=new T.Vector3(direction.x,0,direction.z).normalize(),right=new T.Vector3(-f.z,0,f.x),floor=feet.y;
  const F=V(feet),previous=this.previousFeet;if(previous){let speed=F.distanceTo(previous)/Math.max(dt,.001);if(speed>.02)this.walkPhase+=dt*Math.min(9,speed*15)}this.previousFeet=F.clone();
  const standingHip=F.clone().add(new T.Vector3(0,.91,0)),standingShoulder=F.clone().add(new T.Vector3(0,1.39,0));
  let hip=standing||!body?standingHip:V(body.pelvis),shoulders=standing||!body?standingShoulder:V(body.shoulders),head=standing||!body?F.clone().add(new T.Vector3(0,1.60,0)):V(body.head);
  let bs=standing||!body?shoulders.clone().addScaledVector(right,-.185):V(body.bridgeShoulder),gs=standing||!body?shoulders.clone().addScaledVector(right,.185):V(body.gripShoulder);
  let bh=standing||!bridge?bs.clone().addScaledVector(f,.06).add(new T.Vector3(0,-.53,0)):V(bridge.wrist),grip=standing||!body?gs.clone().addScaledVector(f,.13).add(new T.Vector3(0,-.42,0)):V(body.grip).addScaledVector(axis,-pull);
  // In the review rig the mitten sits below the cue axis, at the support,
  // rather than at the upstream anatomical wrist used by the hand solver.
  if(!firstPerson && !standing && bridge?.support)bh=V(bridge.support).add(new T.Vector3(0,-.032,0));
  // Interpolate pose targets, not physical shot data, before solving the limbs.
  const alpha=1-Math.exp(-Math.min(dt,.1)*10);
  const smooth=(name,value)=>{if(!this.targets[name])this.targets[name]=value.clone();else this.targets[name].lerp(value,alpha);return this.targets[name].clone()};
  hip=smooth('hip',hip);shoulders=smooth('shoulders',shoulders);head=smooth('head',head);
  bs=smooth('bridgeShoulder',bs);gs=smooth('gripShoulder',gs);bh=smooth('bridgeHand',bh);grip=smooth('gripHand',grip);
  const bridgeBend=new T.Vector3(0,-1,0).addScaledVector(right,-.6),gripBend=new T.Vector3(0,firstPerson?-1:1,0).addScaledVector(right,firstPerson?.6:.12);
  const bridgeArm=firstPerson?twoLink(bs,bh,.35,.35,bridgeBend):chooseArm(bs,bh,bridgeBend,right,table,true);
  const gripArm=firstPerson?twoLink(gs,grip,.35,.35,gripBend):chooseArm(gs,grip,gripBend,right,table,false);
  if(firstPerson){
   this.setLink('neck',shoulders,head,.052);this.setBall('head',head,[.105,.115,.105]);
  } else {
   // Chest is the 0.53 m torso endpoint; shoulders include separate scapular reach.
   const chest=standing||!body?shoulders:V(body.chest);
   const torsoAxis=chest.clone().sub(hip), torso=this.parts.torso;
   torso.position.copy(hip).add(chest).multiplyScalar(.5);
   torso.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),torsoAxis.clone().normalize());
   torso.scale.set(.145,torsoAxis.length()*.57,.085);
   this.setBall('pelvis',hip,[.125,.085,.085]);
   this.setLink('neck',chest,head,.045);this.setBall('head',head,[.09,.105,.09]);
  }
  for(const [prefix,start,end,result] of [['bridge',bs,bh,bridgeArm],['grip',gs,grip,gripArm]]){this.setLink(prefix+'Upper',start,result.joint,.038);this.setLink(prefix+'Lower',result.joint,result.end,.034);this.setBall(prefix+'Hand',result.end,[.047,.032,.047])}
  for(const [side,sgn] of [['left',-1],['right',1]]){
   const root=hip.clone().addScaledVector(right,sgn*.09);
   const backSign=handedness==='left'?-1:1;
   const step=standing?Math.sin(this.walkPhase+(sgn>0?Math.PI:0))*.08:(sgn===backSign?-.19:.12);
   const target=F.clone().addScaledVector(right,sgn*.16).addScaledVector(f,step);target.y=floor+.055;
   // Keep the soles outside the table footprint; never move the stance anchor.
   if(!firstPerson && table){
    const hx=table.length/2+table.railWidth+.035, hz=table.width/2+table.railWidth+.035;
    if(Math.abs(target.x)<hx && Math.abs(target.z)<hz){
     if(Math.abs(F.x)-hx>Math.abs(F.z)-hz)target.x=Math.sign(F.x||1)*hx;
     else target.z=Math.sign(F.z||1)*hz;
    }
   }
   const leg=twoLink(root,target,.45,.45,f.clone().add(new T.Vector3(0,.15,0)));
   this.setLink(side+'Thigh',root,leg.joint,.055);this.setLink(side+'Shin',leg.joint,leg.end,.045);this.setBall(side+'Foot',leg.end.clone().addScaledVector(f,.055),[.075,.045,.13]);
  }
  // First-person shows only the bridge forearm and hand; never place body on HUD.
  for(const [name,part] of Object.entries(this.parts))part.visible=firstPerson?(name==='bridgeLower'||name==='bridgeHand') : true;
  if(firstPerson && (standing||!bridge))this.group.visible=false;
  this.diagnostics={bridgeReachable:bridgeArm.reachable,gripReachable:gripArm.reachable,bridgeArmCollision:!!bridgeArm.collision,gripArmCollision:!!gripArm.collision};
 }
}

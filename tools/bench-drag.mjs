import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const root=path.resolve(process.argv[2] || '.');
const load=f=>import(pathToFileURL(path.join(root,'src',f)));
const {solveShot}=await load('shotConstraints.js');
const {solveAutomaticElevation}=await load('automaticElevation.js');
const {constrainAimYaw}=await load('aimBoundary.js');
const {perimeterPoint}=await load('posture.js');
const profile=JSON.parse(fs.readFileSync(path.join(root,'assets/physics-profile.json')));
const human=JSON.parse(fs.readFileSync(path.join(root,'assets/player-profile.json')));
const balls=[['white',0,-.35],['red',0,-.56],['red2',1.05,.45],['yellow',-.85,.4]]
 .map(([id,x,z])=>({id,radius:profile.ball.radius,mass:profile.ball.mass,position:{x,y:profile.ball.radius,z}}));
const direction=yaw=>({x:Math.sin(yaw),z:Math.cos(yaw)});
const o={ball:balls[0],balls,profile,human,tip:{x:0,y:0},requestedElevation:3,enumerateAngles:false,direction:direction(-.5)};
const initial=solveShot(o);o.fixedFeet=perimeterPoint(initial.bridge.body.perimeter,profile.table,human.footClearance);
o.previousBody=initial.bridge.body;o.previousBridgeLength=initial.bridge.length;
let yaw=-.5;
for(const delta of [.27,-.27,.27,-.27]){
 let probes=0;const start=performance.now(),metrics={};
 const allowed=value=>{probes++;const g=process.argv.includes('--fixed-angle') ? solveShot({...o,direction:direction(value),computeRange:false}) : solveAutomaticElevation({...o,metrics,direction:direction(value),probeOnly:process.argv.includes('--probe')});
  if(process.argv.includes('--probe') && !g.blocked && g.bridge){o.previousBody=g.bridge.body;o.previousBridgeLength=g.bridge.length;}
  return !g.blocked;};
 const target=yaw+delta;
 const to=process.argv.includes('--target-first') && allowed(target)?target:constrainAimYaw(yaw,target,allowed);
 const g=solveAutomaticElevation({...o,direction:direction(to)});
 console.log(JSON.stringify({delta,probes,ms:performance.now()-start,yaw:to,elevation:g.elevation,blocked:g.blocked,metrics}));
 if(g.bridge){o.previousBody=g.bridge.body;o.previousBridgeLength=g.bridge.length;}yaw=to;
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {ManualStroke,holdDistance,inputIntent,walkStep,FpsControls,keyCode} from '../src/fpsControls.js';
import {roomBounds,roomFurniture,roomWalkable} from '../src/roomLayout.js';
import fs from 'node:fs';
const profile=JSON.parse(fs.readFileSync(new URL('../assets/physics-profile.json',import.meta.url)));
test('cue keys compose with movement or shifted tip input and cancel their opposites',()=>{
 const keys=new Set(['KeyW','KeyD','KeyR','KeyQ']);
 assert.deepEqual(inputIntent(keys),{move:[1,1],tip:[0,0],cue:[-1,1]});
 keys.add('ShiftLeft');
 assert.deepEqual(inputIntent(keys),{move:[0,0],tip:[1,1],cue:[-1,1]});
 assert.deepEqual(inputIntent(keys,true),{move:[1,1],tip:[0,0],cue:[0,0]});
 keys.add('KeyE');keys.add('KeyF');
 assert.deepEqual(inputIntent(keys),{move:[0,0],tip:[1,1],cue:[0,0]});
});
test('a held cue key integrates identically at 30, 60, 144 FPS; a tap stays fine',()=>{
 const run=fps=>Array.from({length:fps*2},(_,i)=>holdDistance(i/fps,1/fps,.012,.20)).reduce((a,b)=>a+b,0);
 assert.ok(Math.abs(run(30)-run(144))<1e-12);assert.ok(Math.abs(run(60)-run(144))<1e-12);
 assert.ok(holdDistance(0,.05,.012,.20)<.001);assert.ok(holdDistance(1,.05,.012,.20)>.007);
});
test('free movement cannot tunnel through table, room walls or wall furniture',()=>{
 const table=profile.table,p={x:-2,y:-table.height,z:0};
 const a=walkStep(p,5,0,table);assert.ok(a.x<-table.length/2-table.railWidth-.16);
 const b=walkStep(p,0,10,table);assert.ok(b.z<=roomBounds.z-.18);
 const sofa=roomFurniture.sofa;
 const c=walkStep({x:sofa.x,y:0,z:-1.3},0,-2,table);
 assert.ok(c.z>=sofa.z+sofa.d/2+.18-1e-8);
 assert.ok(roomWalkable(c.x,c.z,.18));
 const d=walkStep({x:1.80,y:0,z:roomFurniture.counter.z},2,0,table);
 assert.ok(d.x<=roomFurniture.counter.x-roomFurniture.counter.w/2-.18+1e-8);
 const e=walkStep(d,0,1,table);
 assert.ok(e.z>d.z+.95,"the player can slide away from a furniture face");
 let player={x:-2.08,y:0,z:1.54};
 for(const [x,z] of [[-2.08,-1.42],[1.98,-1.42],[1.98,1.54],[-2.08,1.54]]){
  player=walkStep(player,x-player.x,z-player.z,table);
  assert.ok(Math.hypot(player.x-x,player.z-z)<1e-8,"all four table sides stay connected");
 }
});
test('manual cue follows mouse displacement and measures speed in event time',()=>{
 const g={maxBack:.25,maxFollow:.20};const a=new ManualStroke(g,0);
 a.move(100,100);assert.ok(Math.abs(a.offset-.195)<1e-12);
 a.move(-50,120);assert.equal(a.hit,false);const speed=a.move(-100,140);
 assert.ok(Math.abs(speed-9)<1e-8);assert.ok(a.offset<0);
 a.hit=true;assert.equal(a.move(-100,160),null);assert.equal(a.move(1000,180),null);assert.equal(a.offset,.25);
 const b=new ManualStroke(g,0);for(let i=0;i<10;i++)b.move(10,(i+1)*10);
 assert.ok(Math.abs(a.back-.25)<1e-10);assert.ok(Math.abs(b.offset-.195)<1e-10);
});
test('controller routing freezes all other channels during a held stroke',()=>{
 const calls=[];const c=Object.create(FpsControls.prototype);
 Object.assign(c,{canvas:{},keys:new Set(['KeyW','ShiftLeft']),stroke:{},cb:{cue:()=>calls.push('cue')},controlTime:0});
 const old=globalThis.document;globalThis.document={pointerLockElement:c.canvas};
 try{c.update(.016);assert.deepEqual(calls,[]);}finally{globalThis.document=old;}
});

test('head-only mouse never calls cue, tip or body, then right-return and stroke remain independent',()=>{
 const calls=[],c=Object.create(FpsControls.prototype);
 let aimYaw=1;
 Object.assign(c,{yaw:1,pitch:0,followingAim:false,stroke:null,keys:new Set(),signature:'',hold:0,tipClock:0,moveClock:0,tipTravel:0,
  cb:{minSpeed:.25,standing:()=>false,aimView:()=>({yaw:aimYaw,pitch:0}),canControl:()=>true,
   cue:()=>calls.push('cue'),tip:()=>calls.push('tip'),move:()=>calls.push('move'),
   begin:()=>({maxBack:.3,maxFollow:.2}),hit:()=>calls.push('hit'),end:()=>calls.push('end')}});
 c.pointerMotion(100,-30,10);assert.ok(Math.abs(c.yaw-.846)<1e-12);assert.ok(Math.abs(c.pitch-.0462)<1e-12);assert.deepEqual(calls,[]);
 c.alignView();for(let i=0;i<60;i++)c.stepInput(1/60);
 assert.ok(Math.abs(c.yaw-1)<.001);
 aimYaw=1.1;
 for(let i=0;i<60;i++)c.stepInput(1/60);
 assert.ok(Math.abs(c.yaw-aimYaw)<.001);
 c.pointerMotion(50,0,980);
 const freeYaw=c.yaw;
 aimYaw=.95;
 for(let i=0;i<60;i++)c.stepInput(1/60);
 assert.equal(c.yaw,freeYaw);
 c.beginStroke(1000);const yaw=c.yaw,pitch=c.pitch;
 c.pointerMotion(-100,400,1100);c.keys=new Set(['ShiftLeft','KeyW']);c.stepInput(.1);
 c.pointerMotion(180,400,1140);assert.equal(c.yaw,yaw);assert.equal(c.pitch,pitch);
 assert.deepEqual(calls,['hit']);c.endStroke();assert.deepEqual(calls,['hit','end']);
});
test('very short tip taps are flushed, and tip travel stays independent of frame rate',()=>{
 const run=fps=>{let x=0;const c=Object.create(FpsControls.prototype);Object.assign(c,{keys:new Set(['ShiftLeft','KeyD']),signature:'',hold:0,tipClock:0,moveClock:0,tipTravel:0,stroke:null,
  cb:{canControl:()=>true,tip:a=>x+=a,standing:()=>false}});
  for(let i=0;i<fps;i++)c.stepInput(1/fps);return x;};
 assert.ok(Math.abs(run(30)-run(144))<1e-12);
});

test('trusted accessibility keyboard events without scan codes retain WASD, Space and modifier bindings',()=>{
 assert.equal(keyCode({code:'',key:' '}),'Space');assert.equal(keyCode({code:'',key:'W'}),'KeyW');
 assert.equal(keyCode({code:'',key:'z'}),'KeyZ');
 assert.equal(keyCode({code:'',key:'Control'}),'ControlLeft');assert.equal(keyCode({code:'KeyA',key:'q'}),'KeyA');
});

test('Z fires once per press and is ignored during a stroke or while controls are unavailable',()=>{
 let repeats=0,canControl=true;
 const c=Object.assign(Object.create(FpsControls.prototype),{
  keys:new Set(),controlTime:100,
  cb:{canControl:()=>canControl,standing:()=>true,repeat:()=>repeats++}
 });
 c.keyInput('KeyZ',true,100);
 c.keyInput('KeyZ',true,101);
 c.tickKeys(160);
 c.keyInput('KeyZ',false,170);
 assert.equal(repeats,1);
 c.stroke={};
 c.keyInput('KeyZ',true,180);
 c.keyInput('KeyZ',false,190);
 c.stroke=null;
 canControl=false;
 c.keyInput('KeyZ',true,200);
 c.keyInput('KeyZ',false,210);
 assert.equal(repeats,1);
});

test('keydown emits a fine adjustment immediately; repeat and keyup add no extra tap',()=>{
 const calls=[], c=Object.create(FpsControls.prototype);
 Object.assign(c,{keys:new Set(),controlTime:100,cb:{canControl:()=>true,
  standing:()=>false,input:change=>calls.push(change)}});
 c.keyInput('KeyR',true,100);assert.ok(calls[0].elevation>0);
 c.keyInput('KeyR',true,101);c.keyInput('KeyR',false,102);c.tickKeys(120);
 assert.equal(calls.length,1);
 c.keyInput('KeyF',true,120);assert.equal(calls[1].elevation,-calls[0].elevation);
 c.keyInput('KeyQ',true,120);assert.ok(calls[2].yaw<0);
 c.keyInput('KeyQ',false,120);c.keyInput('KeyE',true,120);assert.ok(calls[3].yaw>0);
 c.keyInput('ShiftLeft',true,120);c.keyInput('KeyD',true,120);
 assert.ok(calls[4].tipX>0);assert.equal(calls[4].dx,0);
});

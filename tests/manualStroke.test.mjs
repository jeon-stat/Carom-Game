import test from 'node:test';import assert from 'node:assert/strict';
import {ManualStroke,FpsControls,INPUT_TUNING} from '../src/fpsControls.js';
import {manualStrokeEnvelope,strokeAt} from '../src/stroke.js';
const geometry={maxBack:.22,maxFollow:.1,maxSpeed:5};
test('held horizontal input retracts left and strikes right; vertical input changes nothing',()=>{
 const calls=[],c=Object.create(FpsControls.prototype);Object.assign(c,{yaw:.4,pitch:.1,stroke:new ManualStroke(geometry,0),cb:{minSpeed:.25,hit:v=>calls.push(v)}});
 const initial=JSON.stringify(c.stroke);c.pointerMotion(0,900,10);assert.equal(JSON.stringify(c.stroke),initial);
 c.pointerMotion(-20,800,20);assert.ok(c.stroke.offset>.015);const back=c.stroke.offset;
 c.pointerMotion(0,-900,25);assert.equal(c.stroke.offset,back);assert.equal(c.stroke.last,20);
 c.pointerMotion(60,-800,40);assert.equal(calls.length,1);assert.ok(c.stroke.offset<0);
 assert.equal(c.yaw,.4);assert.equal(c.pitch,.1);
});
test('large input crossing contact retains incoming velocity even with 2mm follow space',()=>{
 const s=new ManualStroke({...geometry,maxFollow:.002},0);const v=s.move(-50,20);
 assert.ok(Math.abs(v-4.5)<1e-12);assert.equal(s.offset,-.002);assert.ok(Math.abs(s.contactTime-3.333333333333333)<1e-10);
});
test('backstroke and reversal cannot dilute a short quick impact',()=>{
 const s=new ManualStroke(geometry,0);s.move(10,20);const v=s.move(-50,30);
 assert.equal(v,5);assert.ok(s.acceleration>0);assert.ok(s.contactTime>20&&s.contactTime<30);
});
test('weak, medium and strong real cue velocities survive 60,125,1000Hz event streams',()=>{
 for(const rate of [60,125,1000])for(const speed of [.35,1.5,4.5]){
  const s=new ManualStroke(geometry,0);let time=100;s.move(80,time);let hit;
  for(let i=0;i<rate*2;i++){time+=1000/rate;const v=s.move(-speed/INPUT_TUNING.stroke/rate,time);if(v!==null){hit=v;break;}}
  assert.ok(Math.abs(hit-speed)<1e-9,rate+'/'+speed+': '+hit);assert.ok(s.offset>=-geometry.maxFollow);
 }
});
test('practice reversals, follow-through and retraction remain directly controlled with one impulse',()=>{
 const calls=[],c=Object.create(FpsControls.prototype);Object.assign(c,{stroke:new ManualStroke(geometry,0),cb:{minSpeed:.25,hit:(v,s)=>calls.push(v)}});
 c.pointerMotion(-(30),0,100);c.pointerMotion(-(-10),0,140);c.pointerMotion(-(10),0,180);
 assert.equal(calls.length,0);c.pointerMotion(-(-100),0,230);assert.equal(calls.length,1);
 const impact=calls[0];c.pointerMotion(-(-50),0,250);assert.equal(c.stroke.offset,-.1);
 c.pointerMotion(-(100),0,300);c.pointerMotion(-(-100),0,350);assert.equal(calls.length,1);assert.equal(c.stroke.impactSpeed,impact);
});
test('a subminimum approach rests at contact and can accelerate without passing through the ball',()=>{
 const calls=[],c=Object.create(FpsControls.prototype);Object.assign(c,{stroke:new ManualStroke(geometry,0),cb:{minSpeed:.25,hit:v=>calls.push(v)}});
 for(let i=1;i<=10;i++)c.pointerMotion(-(-1),0,i*100);
 assert.equal(c.stroke.offset,0);assert.equal(c.stroke.contactBlocked,true);assert.equal(calls.length,0);
 c.pointerMotion(-(-20),0,1020);assert.equal(calls.length,1);assert.equal(c.stroke.contactBlocked,false);
});
test('aim walking covers 30 percent of standing travel; modifiers keep their original rates',()=>{
 const run=standing=>{let distance=0;const c=Object.create(FpsControls.prototype);Object.assign(c,{keys:new Set(['KeyW']),stroke:null,signature:'',hold:0,tipClock:0,moveClock:0,tipTravel:0,yaw:0,cb:{standing:()=>standing,canControl:()=>true,move:(x,z)=>distance+=z}});
  for(let i=0;i<60;i++)c.stepInput(1/60);c.flushFineInput();return distance;};
 assert.ok(Math.abs(run(false)/run(true)-.3)<1e-12);assert.ok(Math.abs(INPUT_TUNING.look/.0022-.7)<1e-12);
});

test('practice strokes do not inflate the final forward stroke distance or elapsed time',()=>{
 const s=new ManualStroke(geometry,0);s.move(100,100);s.move(-90,300);s.move(5,400);
 const finalStart=s.offset;const v=s.move(-100,450);
 assert.ok(v>0);assert.ok(Math.abs(s.impactBack-finalStart)<1e-12);assert.ok(s.impactBack<s.back);
 assert.equal(s.forwardStartTime,400);assert.ok(s.contactTime>400&&s.contactTime<450);
});

test('contact reconstruction has a positive consistent follow interval after excluding rehearsals',()=>{
 const s=manualStrokeEnvelope({speed:2,back:.1,follow:.08,hitTime:.1,endTime:.18},
  {start:0,last:825,forwardStartTime:800,contactTime:820,back:.1,impactBack:.03});
 assert.equal(s.back,.03);assert.equal(s.inputDuration,.02);assert.equal(s.hitTime,.03);assert.equal(s.endTime,.11);
 assert.ok(Math.abs(strokeAt(s,s.hitTime).offset)<1e-12);assert.equal(strokeAt(s,s.hitTime).speed,2);
 assert.ok(Math.abs(strokeAt(s,s.endTime).offset+.08)<1e-12);
 const rest=manualStrokeEnvelope({speed:2,follow:.08},{impactBack:0,start:0,last:10});
 assert.deepEqual(strokeAt(rest,0),{offset:0,speed:2});
});

test('waiting after the backswing is excluded from the next active input leg',()=>{
 const s=new ManualStroke(geometry,0);s.move(20,20);const v=s.move(-60,2000);
 assert.equal(v,5);assert.ok(s.forwardStartTime>1900);assert.ok(s.contactTime<=2000);
 const estimate=manualStrokeEnvelope({speed:v,back:.1,follow:.1},s);
 assert.ok(estimate.inputDuration<.04);assert.ok(estimate.endTime>estimate.hitTime);
});

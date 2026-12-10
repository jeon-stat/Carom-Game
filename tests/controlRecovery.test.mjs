import test from 'node:test';import assert from 'node:assert/strict';
import {LatestJob} from '../src/latestJob.js';import {FpsControls} from '../src/fpsControls.js';import {validPose} from '../src/poseCommit.js';
test('a failed continuity result cannot become a renderable pose',()=>{
 assert.equal(validPose({blocked:true,maxSpeed:0,elevation:5}),false);
 assert.equal(validPose({blocked:false,maxSpeed:1,axis:{x:NaN,y:0,z:1}}),false);
 const p={x:0,y:0,z:1};assert.equal(validPose({blocked:false,maxSpeed:1,axis:p,contact:p,frame:{direction:p},bridge:{body:{eye:p}}}),true);
});
test('cancelled same-key work cannot overwrite a new aim session',()=>{
 const sent=[],got=[],w={postMessage:j=>sent.push(j),terminate(){}};const q=new LatestJob(w,d=>got.push(d));
 q.request({key:'same'});const old=sent[0];q.cancel();q.request({key:'same'});const current=sent.at(-1);
 w.onmessage({data:{...old,geometry:{blocked:false}}});assert.equal(got.length,0);assert.equal(q.active.jobId,current.jobId);
 w.onmessage({data:{...current,geometry:{blocked:false}}});assert.equal(got.length,1);assert.equal(q.active,null);q.dispose();
});
test('a stalled worker times out, restarts and accepts the queued input',async()=>{
 const workers=[],got=[];const createWorker=()=>{const w={sent:[],postMessage(j){this.sent.push(j);},terminate(){this.dead=true;}};workers.push(w);return w;};
 const q=new LatestJob(createWorker(),d=>got.push(d),true,false,{timeoutMs:15,createWorker});
 q.request({key:'stuck'});q.request({key:'recover'});
 await new Promise(r=>setTimeout(r,22));assert.equal(workers[0].dead,true);assert.ok(got[0].error);assert.equal(workers[1].sent[0].key,'recover');
 workers[1].onmessage({data:workers[1].sent[0]});assert.equal(got.at(-1).key,'recover');q.dispose();
});
test('focus loss discards queued fine input and releases a held stroke exactly once',()=>{
 const got=[],c=Object.create(FpsControls.prototype);Object.assign(c,{keys:new Set(['ControlLeft','KeyW']),pendingTip:[1,0],pendingMove:[1,1],tipTravel:1,tipClock:1,moveClock:1,hold:1,signature:'tip/0/1',returning:true,stroke:{hit:true},cb:{end:s=>got.push(s),tip:()=>assert.fail('stale tip'),move:()=>assert.fail('stale move')}});
 c.resetInput();c.resetInput();c.flushFineInput();assert.equal(got.length,1);assert.equal(c.keys.size,0);assert.equal(c.returning,false);assert.equal(c.signature,'');assert.equal(c.hold,0);
});

import test from 'node:test';import assert from 'node:assert/strict';import {FpsControls} from '../src/fpsControls.js';
test('standing follows gaze, aiming follows cue even after turning the head',()=>{
 const run=(standing,yaw)=>{let x=0,z=0;const c=Object.create(FpsControls.prototype);Object.assign(c,{keys:new Set(['KeyW']),stroke:null,signature:'',hold:0,tipClock:0,moveClock:0,tipTravel:0,yaw,cb:{standing:()=>standing,cueYaw:()=>0,canControl:()=>true,move:(a,b)=>{x+=a;z+=b;}}});for(let i=0;i<60;i++)c.stepInput(1/60);c.flushFineInput();return{x,z};};
 assert.deepEqual(run(false,0),run(false,1.2));const a=run(true,Math.PI/2);assert.ok(a.x>1);assert.ok(Math.abs(a.z)<1e-9);assert.ok(Math.abs(run(false,1).z/a.x-.3)<1e-12);
});

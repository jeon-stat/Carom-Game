import test from 'node:test';
import assert from 'node:assert/strict';
import {practiceOpening,dragPosition,BallPlacement} from '../src/ballPlacement.js';
const table={length:2.44,width:1.22},radius=.03275;
test('photo opening keeps the two pairs on quarter points and yellow above the right red',()=>{
  const p=practiceOpening(table);
  assert.equal(p.red[0],-table.length/4);assert.equal(p.red2[0],table.length/4);
  assert.equal(p.yellow[0],p.red2[0]);assert.ok(p.yellow[1]<p.red2[1]);
  for(const [id,point]of Object.entries(p))assert.deepEqual(dragPosition(id,point,p,table,radius),point);
});
test('placement clips at physical cushion boundaries and rejects overlapping balls',()=>{
  const p=practiceOpening(table),saved=structuredClone(p);
  assert.deepEqual(dragPosition('white',[-9,9],p,table,radius),[-1.22+radius,.61-radius]);
  assert.equal(dragPosition('white',p.red,p,table,radius),null);
  assert.deepEqual(p,saved);
});
test('editor drag keeps pointer offset, commits only valid positions, and ends capture',()=>{
  const handlers={},capture=new Set(),ctx=new Proxy({},{get:()=>()=>{}});
  const canvas={width:0,height:0,addEventListener:(n,fn)=>handlers[n]=fn,getContext:()=>ctx,
    getBoundingClientRect:()=>({left:20,top:10,width:500,height:266}),setPointerCapture:id=>capture.add(id),
    hasPointerCapture:id=>capture.has(id),releasePointerCapture:id=>capture.delete(id)};
  let changes=0;const editor=new BallPlacement(canvas,table,radius,()=>changes++);editor.set(practiceOpening(table));
  const screen=p=>({clientX:20+(32+(p[0]+1.22)*editor.scale)/2,clientY:10+(32+(p[1]+.61)*editor.scale)/2,
    button:0,pointerId:1,preventDefault(){}});
  const initial=editor.positions.white;handlers.pointerdown(screen([initial[0]+.01,initial[1]]));
  handlers.pointermove(screen([-.5,.2]));assert.ok(Math.abs(editor.positions.white[0]+.51)<1e-10);
  assert.ok(Math.abs(editor.positions.white[1]-.2)<1e-10);assert.equal(changes,1);
  handlers.pointermove(screen([editor.positions.red[0]+.01,editor.positions.red[1]]));assert.equal(changes,1);
  handlers.pointerup(screen([-.5,.2]));assert.equal(capture.size,0);
  handlers.pointermove(screen([0,.3]));assert.equal(changes,1);
});

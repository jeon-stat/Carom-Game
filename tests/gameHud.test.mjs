import test from 'node:test';
import assert from 'node:assert/strict';
import {GameHud} from '../src/gameHud.js';
import {newMatch,resolveShot} from '../src/matchRules.js';
function fixture(){
  let writes=0;const nodes=new Map();
  const node=id=>{if(!nodes.has(id))nodes.set(id,{
    dataset:{control:id},attributes:new Map(),hidden:false,
    set textContent(v){this.text=v;writes++;},get textContent(){return this.text;},
    getAttribute(k){return this.attributes.get(k)??null;},setAttribute(k,v){this.attributes.set(k,v);writes++;},
    style:new Proxy({},{set(o,k,v){o[k]=v;writes++;return true;}})
  });return nodes.get(id);};
  const rows=['move','look','posture','yaw','angle','tip','return','stroke','menu'].map(node);
  const doc=new EventTarget();doc.getElementById=node;doc.querySelectorAll=q=>q==='[data-control]'?rows:rows.slice(3,8);
  const old=globalThis.window;globalThis.window=new EventTarget();const hud=new GameHud(doc);
  const state={standing:false,phase:'aim',geometry:{elevation:12.4,blocked:false},baseElevation:3,tip:{x:.2,y:-.1},match:newMatch(),ready:true,pending:false,fps:{keys:new Set(),stroke:null}};
  return {hud,node,state,writes:()=>writes,clear:()=>{hud.dispose();globalThis.window=old;}};
}
test('HUD reads actual angle, cue colour and tip without mutating gameplay; identical frames write no DOM',()=>{
  const f=fixture();try{
    const before=structuredClone(f.state);f.hud.update(f.state,100);
    assert.deepEqual(f.state,before);assert.equal(f.node('hudAngleNumber').text,'12.40');
    assert.equal(f.node('hudAuto').text,'자동 조절');assert.equal(f.node('spinThumb').style.left,'60%');assert.equal(f.node('spinThumb').style.top,'55%');
    const writes=f.writes();for(let i=0;i<300;i++)f.hud.update(f.state,100+i);
    assert.equal(f.writes(),writes);
    f.state.match.turn=1;f.hud.update(f.state,500);assert.equal(f.node('spinPad').getAttribute('data-cue'),'yellow');
    assert.equal(f.node('hudYellow').getAttribute('data-active'),'true');
  }finally{f.clear();}
});
test('guide state and key emphasis are independent of pose search pending states',()=>{
  const f=fixture();try{
    f.state.fps.keys=new Set(['KeyE']);f.hud.update(f.state,100);
    assert.equal(f.node('yaw').getAttribute('data-active'),'true');assert.equal(f.node('move').getAttribute('data-active'),'false');
    f.state.pending=true;f.hud.update(f.state,110);assert.equal(f.node('yaw').getAttribute('data-available'),'true');
    f.state.standing=true;f.hud.update(f.state,120);assert.equal(f.node('yaw').getAttribute('data-available'),'false');assert.equal(f.node('hudMove').text,'이동');
  }finally{f.clear();}
});
test('score and foul feedback consume final match results; names can be supplied without changing rules',()=>{
  const f=fixture();try{
    const e=ids=>({kind:'ball',ids});f.state.match=resolveShot(f.state.match,[e(['white','red']),e(['white','red2'])]);
    f.hud.update({...f.state,playerNames:['Player One','Player Two']},100);
    assert.equal(f.node('scoreWhite').text,'1');assert.equal(f.node('hudResult').text,'득점 +1 · 연속 공격');
    assert.equal(f.node('whiteName').text,'Player One');
    f.state.match=resolveShot(f.state.match,[e(['white','yellow'])]);f.hud.update(f.state,200);
    assert.equal(f.node('scoreWhite').text,'0');assert.equal(f.node('hudResult').text,'빡 −1 · 턴 전환');assert.equal(f.node('spinPad').getAttribute('data-cue'),'yellow');
    f.hud.update(f.state,6000);assert.equal(f.node('hudResult').text,'');
  }finally{f.clear();}
});
test('the repeat shortcut appears with a practice result and clears on restore',()=>{
 const f=fixture();try{
  f.state.match=resolveShot(f.state.match,[{kind:'ball',ids:['white','red']}]);
  f.hud.update({...f.state,mode:'practice',canRepeat:false},100);
  assert.equal(f.node('hudRepeat').hidden,true);
  f.hud.update({...f.state,mode:'practice',canRepeat:true},110);
  assert.equal(f.node('hudRepeat').hidden,false);
  f.hud.update({...f.state,canRepeat:true},120);
  assert.equal(f.node('hudRepeat').hidden,true);
  f.hud.clearResult(f.state.match.last);
  f.hud.update({...f.state,mode:'practice',canRepeat:true},130);
  assert.equal(f.node('hudResult').text,'');
  assert.equal(f.node('hudRepeat').hidden,true);
 }finally{f.clear();}
});

test('F1 toggles only the guide and ignores key repeat',()=>{
  const f=fixture();try{
    const event=repeat=>{const e=new Event('keydown',{cancelable:true});Object.assign(e,{code:'F1',repeat});return e;};
    const first=event(false);window.dispatchEvent(first);assert.ok(first.defaultPrevented);assert.equal(f.node('controlGuide').hidden,true);
    window.dispatchEvent(event(true));assert.equal(f.node('controlGuide').hidden,true);
    window.dispatchEvent(event(false));assert.equal(f.node('controlGuide').hidden,false);
  }finally{f.clear();}
});

test('stroke-only HUD shows the certified interval, contact plane and clipped-space advice',()=>{
 const f=fixture();try{
  f.hud.update(f.state,100);assert.equal(f.node('strokeHud').hidden,true);
  const s={offset:.03,maxBack:.1,maxFollow:.01,speed:1.2,hit:false};f.state.fps.stroke=s;
  f.hud.update(f.state,110);assert.equal(f.node('strokeHud').hidden,false);
  assert.equal(f.node('strokePosition').text,'수구까지 3.0 cm');assert.match(f.node('strokeHint').text,/WASD/);
  assert.equal(f.node('strokeContact').style.left,'90.91%');
  s.hit=true;s.impactSpeed=2.8;s.offset=-.007;f.hud.update(f.state,120);
  assert.equal(f.node('strokeSpeed').text,'타격 2.8 m/s');assert.equal(f.node('strokePosition').text,'팔로우 0.7 cm');
  f.state.fps.stroke=null;f.hud.update(f.state,130);assert.equal(f.node('strokeHud').hidden,true);
 }finally{f.clear();}
});

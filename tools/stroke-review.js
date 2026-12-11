// Background, localhost-only replay of the production controller and physics.
// Does not claim native Pointer Lock or a human mouse-feel assessment.
export async function runStrokeReview(fps,menu){
 menu.hidden=true;const panel=document.createElement('pre');panel.id='strokeReviewResult';
 panel.style.cssText='position:fixed;left:40%;top:12%;z-index:100;max-height:55vh;overflow:auto;max-width:440px;color:white;background:#182a31e8;padding:12px;font:12px monospace';document.body.append(panel);if(new URLSearchParams(location.search).get('strokeReview')==='shadow'){panel.style.left='12px';panel.style.maxHeight='70px';}
 const results=[],errors=[],frameTimes=[];let previous=performance.now();
 addEventListener('error',e=>errors.push(e.message));addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
 const frame=()=>new Promise(resolve=>requestAnimationFrame(now=>{const dt=Math.min(.05,(now-previous)/1000);frameTimes.push(now-previous);previous=now;resolve({dt,now});}));
 const report=name=>{results.push({name,...fps.cb.inspect(),stroke:fps.stroke?{offset:fps.stroke.offset,back:fps.stroke.back,impactBack:fps.stroke.impactBack,forwardStartTime:fps.stroke.forwardStartTime,contactTime:fps.stroke.contactTime,follow:fps.stroke.follow,speed:fps.stroke.speed,acceleration:fps.stroke.acceleration,hit:fps.stroke.hit,impactSpeed:fps.stroke.impactSpeed}:null});panel.textContent=JSON.stringify({errors,results},null,2);};
 const run=async(seconds,motion)=>{const until=performance.now()+seconds*1000;while(performance.now()<until){const {dt,now}=await frame();motion?.(dt,now);}};
 const settle=async()=>{const end=performance.now()+4000;while(performance.now()<end){await frame();const s=fps.cb.inspect();if(!s.pending&&s.ready)return;}};
 const preset=async id=>{document.querySelector('#resetButton').onclick();document.querySelector('#preset').value=id;document.querySelector('#applyPreset').onclick();await settle();
  if(new URLSearchParams(location.search).has('strokeAdvanced')||new URLSearchParams(location.search).has('strokeHold')){const a=fps.cb.aimView();fps.setView(a.yaw,a.pitch);}
 };
 if(new URLSearchParams(location.search).has('strokeMovement')){
  for(const id of ['b-closed','b-rail-long','b-corner-frozen'])for(const key of ['KeyW','KeyS','KeyA','KeyD']){
    await preset(id);const view=fps.cb.aimView();fps.setView(view.yaw,view.pitch);
    const before=fps.cb.inspect();fps.keys=new Set([key]);await run(.6,dt=>fps.stepInput(dt));fps.flushFineInput();fps.keys.clear();await settle();
    report(id+' '+key);const s=results.at(-1);s.travel=Math.hypot(s.feet.x-before.feet.x,s.feet.z-before.feet.z);
  }
  panel.textContent=JSON.stringify({errors,results},null,2);panel.dataset.complete='true';
  await fetch('/__perf?id=stroke-movement',{method:'POST',body:JSON.stringify({errors,results},null,2)});return;
 }
 const profiles=[
  ['weak',250,.14,500,'b-closed'],['medium',900,.14,500,'b-closed'],['strong',2400,.14,500,'b-closed'],
  ['short-snap',3200,.025,350,'b-closed'],['long-follow',1100,.3,750,'b-closed'],
  ['rail',1800,.16,500,'b-frozen-long'],['corner',1800,.16,500,'b-corner-frozen'],
  ['smooth-acceleration',2100,.3,750,'b-closed'],['long-strong',2800,.3,750,'b-closed'],
  ['off-centre',900,.14,500,'b-closed'],['high-angle',1100,.2,500,'b-masse-60']];
 const advanced=new URLSearchParams(location.search).has('strokeAdvanced');
 for(const [name,speed,backSeconds,backPixels,presetId] of profiles.filter(p=>advanced?['smooth-acceleration','short-snap','long-follow','long-strong','off-centre','high-angle'].includes(p[0]):!['smooth-acceleration','long-strong','off-centre','high-angle'].includes(p[0]))){
   await preset(presetId);if(name==='off-centre'){fps.cb.tip(.2,.15);await settle();}report(name+' ready');fps.beginStroke(performance.now());
   if(!fps.stroke){report(name+' rejected');continue;}
   await run(backSeconds,(dt,now)=>fps.pointerMotion(-(dt*backPixels),0,now));report(name+' back');
   if(name==='weak' && new URLSearchParams(location.search).has('strokePause')){await run(2);report('two second pause');}
   if(name==='weak' && new URLSearchParams(location.search).has('strokeHold')){
    const button=document.createElement('button');button.textContent='검증 계속';panel.after(button);button.style.cssText='position:fixed;top:70px;left:45%;z-index:110';
    await new Promise(resolve=>button.onclick=resolve);button.remove();previous=performance.now();
   }
   for(let n=0;n<(name==='long-follow'?3:0);n++){
    await run(.04,(dt,now)=>fps.pointerMotion(-(-dt*200),0,now));await run(.04,(dt,now)=>fps.pointerMotion(-(dt*200),0,now));
   }
   const forwardStart=performance.now(),until=forwardStart+1600;
   while(fps.stroke&&!fps.stroke.hit&&performance.now()<until){const {dt,now}=await frame();const rate=name==='smooth-acceleration'?250+Math.min(1,(now-forwardStart)/300)*1850:speed;fps.pointerMotion(-(-dt*rate),0,now);}
   report(name+' contact');await run(name==='short-snap'?.02:.18,(dt,now)=>fps.pointerMotion(-(dt*(name==='short-snap'?1500:-speed)),0,now));report(name+' follow');
   const hit=fps.stroke?.hit;fps.endStroke();const end=performance.now()+22000;
   while(hit&&performance.now()<end){await frame();const s=fps.cb.inspect();if(s.phase==='aim'&&s.standing)break;}
   report(name+' result');
 }
 await preset('b-closed');const before=fps.cb.inspect();fps.keys=new Set(['KeyD']);await run(1,dt=>fps.stepInput(dt));fps.flushFineInput();fps.keys.clear();await settle();report('aim move one second');
 const after=fps.cb.inspect();results.push({name:'movement',distance:Math.hypot(after.feet.x-before.feet.x,after.feet.z-before.feet.z)});
 fps.setView(0,0);fps.pointerMotion(100,0,performance.now());report('look 100 pixels');results.at(-1).headYaw=fps.yaw;
 const sorted=frameTimes.filter(x=>x<2000).sort((a,b)=>a-b),data={errors,results,frameMs:{median:sorted[Math.floor(sorted.length*.5)],p95:sorted[Math.floor(sorted.length*.95)],p99:sorted[Math.floor(sorted.length*.99)]}};
 panel.textContent=JSON.stringify(data,null,2);panel.dataset.complete='true';
 await fetch('/__perf?id=stroke-'+(new URLSearchParams(location.search).get('strokeReview')||'run'),{method:'POST',body:JSON.stringify(data,null,2)});
}

// Local development replay: real renderer/worker/physics; not native keyboard lock.
export async function runStabilityReview(fps,menu) {
  menu.hidden=true;
  const panel=document.createElement('pre');panel.id='stabilityResult';
  panel.style.cssText='position:fixed;top:90px;right:12px;z-index:100;max-height:70vh;overflow:auto;max-width:480px;color:white;background:#14232ae8;padding:12px;font:12px monospace';document.body.append(panel);
  const results=[],errors=[];let frames=0;
  addEventListener('error',e=>errors.push(e.message));
  addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
  let previous=performance.now();
  const frame=()=>new Promise(resolve=>requestAnimationFrame(now=>{frames++;const dt=Math.min(.05,(now-previous)/1000);previous=now;resolve({dt,now});}));
  const report=name=>{results.push({name,...fps.cb.inspect(),stroke:fps.stroke?{hit:fps.stroke.hit,impactSpeed:fps.stroke.impactSpeed,speed:fps.stroke.speed,offset:fps.stroke.offset,maxBack:fps.stroke.maxBack,maxFollow:fps.stroke.maxFollow}:null});panel.textContent=JSON.stringify({frames,errors,results},null,2);};
  const run=async(name,seconds,keys=[],motion=null)=>{fps.keys=new Set(keys);const until=performance.now()+seconds*1000;
    while(performance.now()<until){const {dt,now}=await frame();fps.stepInput(dt);motion?.(dt,now);}fps.flushFineInput();fps.keys.clear();report(name);};
  const settle=async()=>{const until=performance.now()+5000;while(performance.now()<until){await frame();const s=fps.cb.inspect();if(!s.pending&&(s.standing||s.ready))return;}report('settle timeout');};
  if(new URLSearchParams(location.search).has('stabilitySuite')){
    const select=id=>{document.querySelector('#resetButton').onclick();document.querySelector('#preset').value=id;document.querySelector('#applyPreset').onclick();};
    const target=document.querySelector('#targetScore');target.value=1;target.onchange();
    const shoot=async(name)=>{
      await settle();fps.beginStroke(performance.now());
      if(!fps.stroke){report(name+' rejected');return;}
      await run('practice backswing',.16,[],(dt,now)=>fps.pointerMotion(-(dt*500),0,now));
      await run('practice forward',.08,[],(dt,now)=>fps.pointerMotion(-(-dt*450),0,now));
      await run('final backswing',.1,[],(dt,now)=>fps.pointerMotion(-(dt*450),0,now));
      await run('impact',.24,[],(dt,now)=>fps.pointerMotion(-(-dt*(name==='match-score'?900:1800)),0,now));
      fps.endStroke();
      const until=performance.now()+25000;
      while(performance.now()<until){await frame();const s=fps.cb.inspect();if(s.phase==='aim'&&s.standing)break;}
      report(name+' result');
    };
    for(const id of (new URLSearchParams(location.search).get('stabilitySuite')==='shots'?[]:['b-closed','b-rail-long','b-rail-short','b-frozen-long','b-frozen-short','b-corner-frozen','b-auto-obstacle'])){
      select(id);await settle();report(id+' entry');
      for(let i=0;i<3;i++){
        await run(id+' yaw right',.5,['ShiftLeft','KeyD']);
        await run(id+' yaw left',.5,['ShiftLeft','KeyA']);
        await run(id+' tip',.1,['ControlLeft','ShiftLeft','KeyD']);
        await run(id+' tip reverse',.1,['ControlLeft','KeyA']);
        await run(id+' body',.1,['KeyW']);await run(id+' body reverse',.1,['KeyS']);
      }
      await settle();fps.cb.toggle();await run(id+' standing move',.3,['KeyD']);fps.cb.toggle();await settle();report(id+' reentry');
    }
    for(const id of ['match-foul','match-miss','match-score','match-score','match-score']){
      select(id);await shoot(id);
      // Use the real reset/settings path after each completed short match/turn.
      fps.resetInput();await run('post-result movement',.2,['KeyA']);
    }
    report('suite complete');await fetch('/__perf?id=stability-'+(new URLSearchParams(location.search).get('stabilityReview')||'suite'),{method:'POST',body:JSON.stringify({frames,errors,results},null,2)});return;
  }
  await run('standing',1);
  fps.cb.toggle();await settle();report('entry');
  await run('long cue turn to boundary',7,['ShiftLeft','KeyD']);await settle();
  await run('reverse from boundary',.4,['ShiftLeft','KeyA']);await settle();
  await run('raise angle',4,['ShiftLeft','KeyW']);await settle();
  await run('lower angle',4,['ShiftLeft','KeyS']);await settle();
  for(let i=0;i<12;i++){
    await run('rapid cue '+i,.08,['ShiftLeft',i%2?'KeyA':'KeyD']);
    await run('rapid tip '+i,.08,['ControlLeft','ShiftLeft',i%2?'KeyA':'KeyD']);
    await run('rapid body '+i,.08,[i%2?'KeyS':'KeyW']);
    if(i%3===0){fps.cb.toggle();await frame();fps.cb.toggle();await settle();}
  }
  await settle();report('recovered controls');
  const s=fps.cb.inspect();if(s.standing){fps.cb.toggle();await settle();}
  fps.beginStroke(performance.now());
  if(fps.stroke){let {now}=await frame();fps.pointerMotion(-(100),0,now);await run('backswing',.15);({now}=await frame());fps.pointerMotion(-(-250),0,now);fps.endStroke();await run('shot and next turn',15);}
  report('complete');
  await fetch('/__perf?id=stability-'+(new URLSearchParams(location.search).get('stabilityReview')||'run'),{method:'POST',body:JSON.stringify({frames,errors,results},null,2)});
}

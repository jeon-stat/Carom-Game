// Localhost-only input replay. It DOES NOT emulate browser Pointer/Keyboard Lock.
// Exercises the same input router, pose solver and physics client used by gameplay.
export async function runFpsReview(fps,menu) {
  menu.hidden=true;
  const panel=document.createElement('section');panel.style.cssText='position:fixed;right:16px;top:80px;z-index:90;background:#152d39ec;color:white;padding:14px;max-width:400px;max-height:75vh;overflow:auto;font:12px monospace';
  panel.innerHTML='<strong>개발용 입력 재생 · 실제 Pointer Lock 검증 아님</strong><p id="fpsReplayStep">준비</p><pre id="fpsReplayResult"></pre>';
  document.body.append(panel);
  const label=panel.querySelector('#fpsReplayStep'),out=panel.querySelector('#fpsReplayResult');
  let recorder,chunks=[];
  if(new URLSearchParams(location.search).has('fpsVideo')){
    recorder=new MediaRecorder(document.querySelector('#scene').captureStream(30),{mimeType:'video/webm;codecs=vp9'});
    recorder.ondataavailable=e=>chunks.push(e.data);
    recorder.onstop=()=>fetch('/__record?id=fps-input-replay',{method:'POST',body:new Blob(chunks,{type:'video/webm'})});
    recorder.start();
  }
  const hudIds=['controlGuide','cueHud','matchScore','spinPad'],hudNodes=hudIds.map(id=>document.getElementById(id));
  const hudBounds=new Map();let hudMaxLayoutDelta=0,hudReplaced=false;
  const inspectHud=()=>{
    const context=document.getElementById('hudMove')?.textContent;if(!context)return;
    hudIds.forEach((id,i)=>{const el=document.getElementById(id);if(el!==hudNodes[i])hudReplaced=true;
      const r=el.getBoundingClientRect(),a=[r.x,r.y,r.width,r.height],key=context+'/'+id;
      if(!hudBounds.has(key))hudBounds.set(key,a);else a.forEach((v,j)=>hudMaxLayoutDelta=Math.max(hudMaxLayoutDelta,Math.abs(v-hudBounds.get(key)[j])));
    });
  };
  const results=[],frames=[];let previous=performance.now();
  const frame=()=>new Promise(resolve=>requestAnimationFrame(now=>{const dt=Math.min(.05,(now-previous)/1000);previous=now;frames.push(dt*1000);inspectHud();resolve({dt,now});}));
  const run=async(name,seconds,keys=[],motion=null)=>{
    label.textContent=name;fps.keys=new Set(keys);const start=performance.now();
    while((performance.now()-start)/1000<seconds){const {dt,now}=await frame();fps.stepInput(dt);motion?.(dt,now);}
    fps.flushFineInput();fps.keys.clear();results.push({name,...fps.cb.inspect(),headYaw:fps.yaw,headPitch:fps.pitch});
    out.textContent=JSON.stringify(results.at(-1),null,2);
  };
  const settle=async()=>{for(let i=0;i<240;i++){await frame();if(fps.cb.inspect().ready&&!fps.cb.inspect().pending)return;}};
  await run('초기 서 있는 시점',1.5);
  const original=fps.cb.inspect();
  await run('서서 오른쪽 이동',.3,['KeyD']);
  await run('서서 왼쪽 이동',.3,['KeyA']);
  await run('서서 고개만 회전',.5,[],(dt,now)=>fps.pointerMotion(dt*180,0,now));
  fps.setView(original.cueYaw,-.15);
  fps.cb.toggle();await settle();await run('조준 진입',.5);
  const before=fps.cb.inspect();
  await run('조준 중 고개만 회전',.8,[],(dt,now)=>fps.pointerMotion(dt*100,dt*-20,now));
  const after=fps.cb.inspect();
  const invariant=JSON.stringify([before.cueYaw,before.tip,before.feet,before.bridge,before.direction])===JSON.stringify([after.cueYaw,after.tip,after.feet,after.bridge,after.direction]);
  fps.returning=true;await run('우클릭 시선 복귀 경로',.8);
  await run('Shift+D 큐 미세 조준',.2,['ShiftLeft','KeyD']);await settle();
  await run('Shift+A 큐 복귀',.2,['ShiftLeft','KeyA']);await settle();
  await run('Shift+W 큐 각도 상승',.5,['ShiftLeft','KeyW']);await settle();
  await run('Shift+S 큐 각도 하강',.5,['ShiftLeft','KeyS']);await settle();
  await run('Ctrl+D 당점 이동',.4,['ControlLeft','KeyD']);await settle();
  await run('Ctrl+A 당점 복귀',.4,['ControlLeft','KeyA']);await settle();
  await run('조준 중 몸 전진',.35,['KeyW']);await settle();
  await run('조준 중 몸 후진',.35,['KeyS']);await settle();
  fps.beginStroke(performance.now());
  await run('백스윙',.16,[],(dt,now)=>fps.pointerMotion(-(dt*500),0,now));
  await run('예비 전진 스트로크',.1,[],(dt,now)=>fps.pointerMotion(-(-dt*450),0,now));
  await run('다시 백스윙',.1,[],(dt,now)=>fps.pointerMotion(-(dt*450),0,now));
  await run('전진 타격과 팔로우스루',.13,[],(dt,now)=>fps.pointerMotion(-(-dt*1800),0,now));
  const hit=!!fps.stroke?.hit,impactSpeed=fps.stroke?.impactSpeed;
  fps.endStroke();await run('공 이동 및 결과',12);
  const sorted=frames.slice().sort((a,b)=>a-b);
  out.textContent=JSON.stringify({realPointerLock:!!document.pointerLockElement,headOnlyInvariant:invariant,hit,impactSpeed,
    hud:{maxLayoutDeltaPx:hudMaxLayoutDelta,replaced:hudReplaced},frameMs:{median:sorted[Math.floor(sorted.length*.5)],p95:sorted[Math.floor(sorted.length*.95)]},results},null,2);
  recorder?.stop();
  label.textContent='입력 재생 완료';
}

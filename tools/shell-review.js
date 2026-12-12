// Developer replay: no fake native input/Pointer Lock; real shot worker/rendering.
export async function reviewShell(fps,menu,shell){
 const out=document.createElement('pre');out.id='shellReplayResult';out.style.cssText='position:fixed;top:10px;left:30%;max-height:150px;overflow:auto;z-index:120;color:white;background:#1239;font:11px monospace';document.body.append(out);
 const results=[],errors=[];addEventListener('error',e=>errors.push(e.message));
 const frame=()=>new Promise(r=>requestAnimationFrame(r));
 const wait=async predicate=>{const end=performance.now()+22000;while(performance.now()<end){await frame();if(predicate())return true;}return false;};
 const move=async(pixelsPerSecond,seconds)=>{let last=performance.now(),end=last+seconds*1000;while(performance.now()<end){const now=await frame();const elapsed=now-last,n=Math.max(1,Math.ceil(elapsed/8));for(let i=1;i<=n;i++)fps.pointerMotion(elapsed/1000/n*pixelsPerSecond,0,last+elapsed*i/n);last=now;}};
 if(new URLSearchParams(location.search).has('repeatKey')){
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const repeat=()=>{const t=performance.now();fps.keyInput('KeyZ',true,t);fps.keyInput('KeyZ',false,t);};
  for(const mode of ['practice','local']){
   shell.launch(mode,10);
   fps.cb.reviewTurn(0);
   document.getElementById('preset').value='match-score';
   document.getElementById('applyPreset').click();
   const ready=await wait(()=>fps.cb.inspect().ready&&!fps.cb.inspect().pending);
   const before=fps.cb.inspect();
   repeat();
   fps.beginStroke(performance.now());
   await move(-500,.16);await move(350,.25);
   const hit=!!fps.stroke?.hit;
   repeat();
   const heldUnchanged=!!fps.stroke?.hit;
   fps.endStroke();
   const finished=await wait(()=>fps.cb.inspect().phase==='aim'&&fps.cb.inspect().standing);
   await frame();
   const final=fps.cb.inspect(),hint=!document.getElementById('hudRepeat').hidden;
   repeat();
   await frame();
   const after=fps.cb.inspect();
   results.push({mode,ready,hit,heldUnchanged,finished,hint,shotMovedBalls:!same(before.balls,final.balls),
    restored:same(before.balls,after.balls),matchRestored:same(before.match,after.match),
    finalUnchanged:same(final.balls,after.balls)&&same(final.match,after.match),
    hintCleared:document.getElementById('hudRepeat').hidden});
   out.textContent=JSON.stringify({errors,results},null,2);
  }
  out.dataset.complete='true';
  return;
 }
 for(const mode of (new URLSearchParams(location.search).has('shellMid')?[]:['practice','local']))for(const id of ['match-foul','match-miss','match-score']){
  shell.launch(mode,1);if(mode==='local')shell.roster=[{id:0,name:'민수',cueBall:'white',color:'#ffffff'},{id:1,name:'지수',cueBall:'yellow',color:'#e7b72d'}];
  document.getElementById('preset').value=id;document.getElementById('applyPreset').onclick();
  await wait(()=>fps.cb.inspect().ready&&!fps.cb.inspect().pending);const before=fps.cb.inspect();fps.beginStroke(performance.now());
  await move(-500,.16);await move(id==='match-score'?350:700,.25);const hit=!!fps.stroke?.hit;fps.endStroke();
  if(mode==='practice'&&id==='match-foul'){
    await wait(()=>fps.cb.inspect().phase==='playing');const frozen=JSON.stringify(fps.cb.inspect().balls);
    shell.bypass=false;shell.render('pause');const end=performance.now()+1200;while(performance.now()<end)await frame();
    results.push({name:'pause',sameBalls:frozen===JSON.stringify(fps.cb.inspect().balls)});
    shell.bypass=true;menu.hidden=true;document.body.classList.remove('shell-open');
  }
  const finished=await wait(()=>fps.cb.inspect().phase==='aim'&&fps.cb.inspect().standing);await frame();
  const after=fps.cb.inspect();results.push({mode,id,hit,finished,after});
  if(mode==='practice'){document.getElementById('undoButton').onclick();await frame();results.push({name:'repeat',sameBalls:JSON.stringify(before.balls)===JSON.stringify(fps.cb.inspect().balls)});}
  out.textContent=JSON.stringify({errors,results},null,2);
 }
 shell.launch('practice');document.getElementById('preset').value='match-miss';document.getElementById('applyPreset').onclick();
 await wait(()=>fps.cb.inspect().ready);const start=fps.cb.inspect();fps.beginStroke(performance.now());await move(-500,.16);await move(700,.25);fps.endStroke();
 await wait(()=>fps.cb.inspect().phase==='playing');shell.cb.repeat();await frame();results.push({name:'midshot-repeat',sameBalls:JSON.stringify(start.balls)===JSON.stringify(fps.cb.inspect().balls)});out.textContent=JSON.stringify({errors,results},null,2);
 out.dataset.complete='true';await fetch('/__perf?id='+(new URLSearchParams(location.search).has('shellMid')?'shell-midshot':'shell-modes'),{method:'POST',body:JSON.stringify({errors,results},null,2)});
}

export async function reviewArms(fps,menu){
 menu.hidden=true;const bar=document.createElement('div');bar.style.cssText='position:fixed;top:100px;left:10px;z-index:100';document.body.append(bar);
 const out=document.createElement('pre');out.id='armResult';out.style.cssText='max-height:110px;overflow:auto;font-size:10px;background:#1229';bar.append(out);
 const frame=()=>new Promise(r=>requestAnimationFrame(r));
 for(const id of ['body-near-entry','body-normal','body-forward','body-short-deep','body-long-deep','body-lateral']){
  const b=document.createElement('button');b.textContent=id;bar.prepend(b);b.onclick=async()=>{
   document.getElementById('resetButton').onclick();document.getElementById('preset').value=id;document.getElementById('applyPreset').onclick();
   for(let n=0;n<100;n++){await frame();if(fps.cb.inspect().ready)break;}
   const a=fps.cb.aimView();fps.setView(a.yaw,a.pitch);await frame();out.textContent=JSON.stringify(fps.cb.inspect());
  };
 }
 const move=document.createElement('button');move.textContent='고개 회전 후 큐 기준 이동';bar.append(move);move.onclick=async()=>{
  const before=fps.cb.inspect();fps.pointerMotion(300,0,performance.now());fps.keys=new Set(['KeyS']);let last=performance.now(),end=last+400;
  while(performance.now()<end){const now=await frame();fps.stepInput(Math.min(.05,(now-last)/1000));last=now;}
  fps.flushFineInput();fps.keys.clear();out.textContent=JSON.stringify({before,after:fps.cb.inspect()});
 };
}

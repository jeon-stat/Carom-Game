// Local replay through game input, posture worker and actual rendered frames.
export async function reviewKeys(fps, shell) {
  const output = document.createElement("pre");
  output.id = "keysReviewResult";
  output.style.cssText = "position:fixed;right:2%;top:20%;color:white;background:#102029e8;padding:10px;z-index:99;max-height:70%;overflow:auto";
  document.body.append(output);
  const results = [];
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
  const read = () => fps.cb.inspect();
  async function wait(check, duration = 3000) {
    const limit = performance.now()+duration;
    while (!check() && performance.now()<limit) await frame();
    return check();
  }
  const params = new URLSearchParams(location.search);
  shell.launch("practice");
  fps.cb.reviewTurn(0);
  document.getElementById("preset").value = "body-near-entry";
  document.getElementById("applyPreset").click();
  await wait(() => !read().standing && read().ready && !read().pending,8000);
  const aim=fps.cb.aimView();
  fps.setView(aim.yaw,aim.pitch);
  const initial=read();
  results.push({setup:{standing:initial.standing,ready:initial.ready,base:initial.base,actual:initial.actual,feet:initial.feet}});
  async function trial(name, keys, duration, measure) {
    const baseline = measure(read()), start = performance.now();
    const dispatch = (code, down, stamp) => {
      if (fps.keyInput) fps.keyInput(code,down,stamp);
      else if (down) fps.keys.add(code);
      else { fps.flushFineInput?.(); fps.keys.delete(code); }
    };
    for (const code of keys) dispatch(code,true,start);
    let first = null, last = start;
    while (last-start < duration) {
      await frame();
      const now = performance.now();
      if (fps.keyInput) {fps.controlTime=last;fps.tickKeys(now);}
      else fps.stepInput((now-last)/1000);
      if (first===null && Math.abs(measure(read())-baseline)>1e-8) first=now-start;
      last=now;
    }
    for (const code of keys) dispatch(code,false,last);
    await frame();
    await wait(() => {
      const changed = Math.abs(measure(read())-baseline)>1e-8;
      if (changed && first===null) first=performance.now()-start;
      return changed && !read().pending;
    },900);
    const settled=measure(read());
    for(let i=0;i<4;i++) await frame();
    results.push({name,firstMs:first===null?null:Math.round(first),delta:settled-baseline,base:read().base,actual:read().actual,pending:read().pending,
      stopped: Math.abs(measure(read())-settled)<1e-8});
    output.textContent=JSON.stringify(results,null,2);
  }
  const old=params.has("baseline"), angle=i=>i.actual, yaw=i=>i.direction?.x||0, tip=i=>i.appliedTip?.x??i.tip.x;
  await trial("first angle tap",old?["ShiftLeft","KeyW"]:["KeyR"],12,angle);
  await trial("lower held",old?["ShiftLeft","KeyS"]:["KeyF"],320,angle);
  await trial("raise held",old?["ShiftLeft","KeyW"]:["KeyR"],320,angle);
  if(!old){
    await trial("F short tap",["KeyF"],12,angle);
    await trial("R short tap again",["KeyR"],12,angle);
    await trial("Q short tap",["KeyQ"],12,yaw);
    await trial("E short tap",["KeyE"],12,yaw);
    await trial("Shift+D tip",["ShiftLeft","KeyD"],12,tip);
    await trial("Shift+A tip",["ShiftLeft","KeyA"],12,tip);
    await trial("A movement",["KeyA"],30,i=>i.feet.x);
    await trial("Q+R+Shift+D",["KeyQ","KeyR","ShiftLeft","KeyD"],150,
      i=>angle(i)+yaw(i)+tip(i));
    // Press and release each key before the next frame at the same nominal
    // timestamp, then let the worker render the final combined request.
    const before=read(),now=performance.now();
    for (const key of ["KeyR","KeyF","KeyR","KeyQ","KeyE","KeyQ"]) {
      fps.keyInput(key,true,now);
      fps.keyInput(key,false,now);
    }
    await wait(()=>!read().pending);
    results.push({name:"rapid alternating taps", elevationDelta:angle(read())-angle(before),
      yawDelta:yaw(read())-yaw(before), keysHeld:fps.keys.size});
    output.textContent=JSON.stringify(results,null,2);
  }
  output.dataset.complete="true";
}

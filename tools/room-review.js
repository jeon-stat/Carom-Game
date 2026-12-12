// Run in the same browser/viewport and graphics preset for both revisions.
const views = {
  entry: [[2.66,.88,1.78],[-1.75,.40,-1.95]],
  floor: [[1.85,.85,-1.45],[-1.9,.48,1.9]],
  table: [[.22,.84,1.05],[-.42,.37,-2.33]],
  lounge: [[-.52,.73,.72],[-1.10,.38,-2.2]],
  counter: [[1.24,.87,1.36],[2.75,.42,-.4]],
  score: [[.82,1.08,-.92],[.82,1.05,-2.36]],
};
export function reviewRoom({ camera, renderer, fps, shell }) {
  const params = new URLSearchParams(location.search);
  const view = params.get("roomReview");
  const quality = params.get("quality");
  if (quality === "low") {
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = false;
    const canvas = renderer.domElement;
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  }
  const output = document.createElement("pre");
  output.id = "roomReviewResult";
  output.style.cssText = "color:white;background:#24322cce;position:fixed;bottom:0;right:0;z-index:99;margin:0;padding:8px;pointer-events:none";
  document.body.append(output);
  const values = [];
  let warmup, last;
  const gameView = ["aim","stroke","walk"].includes(view);
  const frame = () => new Promise(resolve=>requestAnimationFrame(resolve));
  if (view==="score") void reviewScore(fps,shell,frame,params.has("capture"));
  if (params.has("capture")){
    output.style.display="none";
    if(!gameView && view!=="menu"){
      const style=document.createElement("style");
      style.textContent=".game-hud,#matchScore,.hud-brand{visibility:hidden}";
      document.head.append(style);
    }
  }
  if (gameView) void (async()=>{
    shell.launch("practice");
    if(view==="walk"){
      const route=[[-2.08,1.54],[-2.08,-1.42],[1.98,-1.42],[1.98,1.54],[-2.08,1.54]];
      let reached=0;
      for(const [x,z] of route){
        for(let step=0;step<220;step++){
          await frame();
          const feet=fps.cb.inspect().feet;
          if(Math.hypot(x-feet.x,z-feet.z)<.045){reached++;break;}
          const turn=Math.atan2(-feet.x,-feet.z);
          fps.setView(turn,-.15);
          const length=Math.hypot(x-feet.x,z-feet.z);
          fps.cb.move((x-feet.x)*.043/length,(z-feet.z)*.043/length);
        }
      }
      document.body.dataset.walkReached=String(reached);
      return;
    }
    fps.cb.reviewTurn(0);
    document.getElementById("preset").value="match-score";
    document.getElementById("applyPreset").click();
    const limit=performance.now()+14000;
    while(performance.now()<limit){
      await frame();
      const info=fps.cb.inspect();
      if(info.ready && !info.pending && !info.standing && info.range?.maxSpeed>.25)break;
    }
    const look=fps.cb.aimView();
    fps.setView(look.yaw,look.pitch);
    if(view==="stroke"){
      let now;
      const waitForGrip=performance.now()+4000;
      do {
        await frame();
        now=performance.now();
        fps.beginStroke(now);
      } while(!fps.stroke && now<waitForGrip);
      fps.pointerMotion(-30,0,now+45);
      const stroke=fps.stroke;
      if (!stroke) {
        document.body.dataset.roomReviewError=JSON.stringify(fps.cb.inspect());
        return;
      }
      const distance=stroke.offset+1e-7;
      fps.pointerMotion(distance/stroke.sensitivity,0,now+45+1000*distance/.63);
      const waitForContact=performance.now()+5000;
      while(performance.now()<waitForContact && fps.cb.inspect().phase!=="stroke")await frame();
      if (fps.cb.inspect().phase!=="stroke") {
        document.body.dataset.roomReviewError=JSON.stringify(fps.cb.inspect());
        return;
      }
    }
    document.body.dataset.roomViewReady=view;
  })();
  return {
    before(now) {
      if (view !== "menu" && !gameView) {
        const [eye, focus] = views[view] || views.entry;
        camera.position.set(...eye);
        camera.lookAt(...focus);
        camera.fov = 58;
        camera.updateProjectionMatrix();
      }
      warmup ??= now;
    },
    after(now, cpu) {
      if (now-warmup < 1200) return;
      if (last && values.length < 150) {
        const { calls, triangles } = renderer.info.render;
        values.push({frame:now-last,cpu,calls,triangles});
      }
      last=now;
      if (values.length !== 150 || output.dataset.complete) return;
      const mean = key => +(values.reduce((n,x)=>n+x[key],0)/values.length).toFixed(2);
      const p95 = key => +values.map(v=>v[key]).sort((a,b)=>a-b)[Math.ceil(values.length*.95)-1].toFixed(2);
      output.textContent=JSON.stringify({
        view, quality:quality||"high", frames:values.length,
        viewport:[renderer.domElement.clientWidth,renderer.domElement.clientHeight],
        dpr:renderer.getPixelRatio(),fps:+(1000/mean("frame")).toFixed(1),
        frameMs:mean("frame"),p95FrameMs:p95("frame"),cpuSubmitMs:mean("cpu"),
        drawCalls:mean("calls"),triangles:mean("triangles"),
      });
      output.dataset.complete="true";
    },
  };
}

async function reviewScore(fps,shell,frame,capture) {
  const out=document.createElement("pre");
  out.id="roomScoreReview";
  out.style.cssText="position:fixed;top:12px;right:12px;z-index:98;color:white;background:#24322cd9;padding:8px";
  if(capture)out.style.display="none";
  document.body.append(out);
  const results=[];
  const wait=async check=>{
    const stop=performance.now()+12000;
    do {await frame();if(check())return;} while(performance.now()<stop);
    throw new Error("Timed out waiting for the real game state");
  };
  function read(label) {
    const {roomScore,match}=fps.cb.inspect();
    const points=roomScore.scores.map(s=>Number(s.replace("−","-")));
    if (points.some((points,i)=>points!==match.scores[i]) || roomScore.active!==(match.winner??match.turn))
      throw new Error(`Wall display differs from the match after ${label}`);
    results.push({label,points,active:roomScore.active,result:roomScore.result,
      headline:roomScore.headline});
    out.textContent=JSON.stringify(results,null,2);
  }
  const play=async (id,speed,label)=>{
    fps.cb.reviewTurn(0);
    document.querySelector("#preset").value=id;
    document.querySelector("#applyPreset").click();
    await wait(()=>{const i=fps.cb.inspect();return i.ready && !i.pending && i.range?.maxSpeed>=speed;});
    const now=performance.now();
    fps.beginStroke(now);
    fps.pointerMotion(-30,0,now+45);
    if(!fps.stroke)throw new Error("Manual stroke unavailable");
    const distance=fps.stroke.offset+1e-8;
    fps.pointerMotion(distance/fps.stroke.sensitivity,0,now+45+1000*distance/speed);
    if(!fps.stroke.hit)throw new Error("No contact on the stroke");
    fps.endStroke();
    await wait(()=>{const i=fps.cb.inspect();return i.standing && i.phase==="aim";});
    await frame();
    read(label);
  };
  try {
    shell.roster=shell.roster.map((p,i)=>({...p,name:["민수","지수"][i]}));
    shell.launch("local",2);
    await wait(()=>fps.cb.inspect().roomScore.headline.includes("목표 2") &&
      fps.cb.inspect().roomScore.names[1]==="지수");
    read("yellow opening");
    await play("match-score",.63,"scored");
    await play("match-foul",.63,"foul and turn change");
    document.getElementById("undoButton").click();
    await frame();
    read("undo");
    shell.launch("practice");
    await frame();
    read("practice reset");
    await play("match-score",.63,"practice scored");
  } catch(error) {
    out.textContent=JSON.stringify([...results,{error:error.message}],null,2);
  }
  out.dataset.complete="true";
}

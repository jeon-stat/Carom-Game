// Local browser rehearsal through the same input controller, worker and renderer.
export async function reviewLiveCue(fps, shell) {
  const out = document.createElement("pre");
  out.id = "liveCueReviewResult";
  out.style.cssText = "position:fixed;top:16%;right:1%;z-index:120;color:white;background:#123d;font-size:12px;padding:8px";
  document.body.append(out);
  const results = [];
  const log = row => { results.push(row); out.textContent = JSON.stringify(results, null, 2); };
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
  async function wait(predicate, ms = 14000) {
    const timeout = performance.now() + ms;
    while (performance.now() < timeout) {
      await frame();
      if (predicate(fps.cb.inspect())) return true;
    }
    return false;
  }
  async function preset(id, mode = "local") {
    shell.launch(mode);
    // The review fixtures were authored for the white cue ball.
    fps.cb.reviewTurn(0);
    document.querySelector("#preset").value = id;
    document.querySelector("#applyPreset").click();
    return wait(info => info.ready && !info.pending && info.range?.maxSpeed > .25);
  }
  async function move(rate, ms, untilHit = false) {
    let last = performance.now();
    const end = last + ms;
    while (last < end && !(untilHit && fps.stroke?.hit)) {
      const now = await frame(), elapsed = now-last, packets = Math.max(1,Math.ceil(elapsed/8));
      for (let i = 1; i <= packets; i++) {
        fps.pointerMotion(rate * elapsed / 1000 / packets, 0, last + elapsed * i / packets);
        if (untilHit && fps.stroke?.hit) return;
      }
      last = now;
    }
  }
  function hitAt(speed) {
    const now = performance.now();
    fps.beginStroke(now);
    fps.pointerMotion(-30,0,now+45);
    const stroke = fps.stroke, distance = stroke.offset + 1e-8;
    fps.pointerMotion(distance/stroke.sensitivity,0,now+45+1000*distance/speed);
  }
  try {
    const params=new URLSearchParams(location.search);
    if(params.has("impactReview")){
      const cases=[
        ["center","review-impact-straight",0,0,1.45],
        ["follow","review-impact-straight",0,.42,1.45],
        ["draw","review-impact-straight",0,-.42,1.45],
        ["right","b-closed",.20,0,1.6],
        ["left","b-closed",-.20,0,1.6],
        ["cut","match-score",0,0,1.10],
        ["cushion","b-closed",0,0,1.70],
        ["masse","masse",0,0,1.50],
      ];
      for (const [name,id,x,y,speed] of cases){
        if(!await preset(id,"practice")){log({name,ready:false});continue;}
        const initial=fps.cb.inspect(),view=fps.cb.aimView();
        fps.setView(view.yaw,view.pitch);
        if(x||y){
          fps.cb.tip(x,y);
          await frame();
          await wait(i=>!i.pending && Math.abs(i.appliedTip.x-x)<1e-8 && Math.abs(i.appliedTip.y-y)<1e-8);
        }
        const pose=fps.cb.inspect();
        hitAt(Math.min(speed,pose.range.maxSpeed));
        if(!fps.stroke?.hit){log({name,hit:false,pose});fps.endStroke();continue;}
        await move(1800,75);
        const shot=fps.cb.inspect().shot;
        fps.endStroke();
        const finished=await wait(i=>i.standing && i.phase==="aim",15000);
        const t=fps.cb.reviewTrajectory();
        const start=t?.frames[0]?.balls.find(b=>b.id==="white");
        const first=t?.events.find(e=>e.kind==="ball");
        const beforeCushion=t?.events.find(e=>e.kind==="cushion"||e.kind==="rail3d");
        const sample=t?.frames.find(f=>first&&f.t>first.t+.08)?.balls;
        const afterContact=sample?.find(b=>b.id==="white");
        const object=sample?.find(b=>b.id===first.ids.find(id=>id!=="white"));
        const d=pose.direction, head=b=>Math.atan2(b.vz*d.x-b.vx*d.z,b.vx*d.x+b.vz*d.z)*180/Math.PI;
        const noRail=t?.frames.filter(f=>f.t<(beforeCushion?.t??Infinity))??[];
        const sideDeviation=Math.max(0,...noRail.map(f=>{
          const b=f.balls.find(b=>b.id==="white");
          return Math.abs((b.z-start.z)*d.x-(b.x-start.x)*d.z);
        }));
        log({name,finished,sameAim:Math.hypot(pose.direction.x-initial.direction.x,pose.direction.z-initial.direction.z)<1e-9,
          shotDirection:shot?.direction, elevation:pose.actual,tip:pose.appliedTip,speed:shot?.speed,
          launchDeg:start?head(start):null,spin:start&&[start.wx,start.wy,start.wz],
          cueForwardAfterObject:afterContact&&(afterContact.vx*d.x+afterContact.vz*d.z),
          objectVelocity:object&&[object.vx,object.vz], objectHit:!!first,cushion:!!beforeCushion,
          sideDeviation,launchLift:Math.max(0,...noRail.map(f=>f.balls.find(b=>b.id==="white").y-start.y)),
          recontacts:t?.events.filter(e=>e.kind==="cue-recontact").length});
      }
      out.dataset.complete="true";
      return;
    }
    const combinedOnly = params.has("combined");
    for (const id of combinedOnly ? [] : ["b-rail-long", "b-corner", "body-long-deep"]) {
      if (!await preset(id)) { log({ id, ready:false }); continue; }
      const before = fps.cb.inspect();
      fps.cb.cue(0, 1);
      await frame();
      await wait(i=>!i.pending);
      fps.cb.tip(.04,.04);
      await frame();
      await wait(i=>!i.pending);
      fps.cb.move(.025,0);
      await frame();
      await wait(i=>!i.pending);
      const after = fps.cb.inspect();
      log({ id, sameYaw:Math.abs(before.cueYaw-after.cueYaw)<1e-9,
        feetTravel:Math.hypot(after.feet.x-before.feet.x,after.feet.z-before.feet.z),
        base:after.base, actual:after.actual, tip:after.tip });
    }
    for (const release of combinedOnly ? [] : [false,true]) {
      if (!await preset("match-miss")) throw new Error("Stroke layout unavailable");
      fps.beginStroke(performance.now());
      await move(-440,.22*1000);
      await move(1500,350,true);
      if (!fps.stroke?.hit) throw new Error("The stroke did not hit");
      if (!release) await wait(i=>i.cueEvents?.length > 0, 8500);
      fps.endStroke();
      const finished = await wait(i=>i.standing && i.phase==="aim");
      const info = fps.cb.inspect();
      log({ release, finished, recontacts:info.cueEvents, outcome:info.match.last });
    }
    if (!combinedOnly && await preset("match-score")) {
      hitAt(.63);
      fps.endStroke();
      const finished=await wait(i=>i.standing && i.phase==="aim");
      log({ normalScore:true, finished, outcome:fps.cb.inspect().match.last });
    }
    if (await preset("review-score-recontact", "practice")) {
      const pose = fps.cb.inspect();
      hitAt(3.3931419953471047);
      log({ combinedStart:true, hit:!!fps.stroke?.hit, elevation:pose.actual, tip:pose.tip, speed:fps.stroke?.speed });
      const touched = await wait(i=>i.cueEvents?.length > 0, 12500);
      fps.endStroke();
      const finished=await wait(i=>i.standing && i.phase==="aim", 22000);
      const info=fps.cb.inspect();
      log({ scoreAndRecontact:true, touched, finished, phase:info.phase,
        outcome:info.match.last, scores:info.match.scores, turn:info.match.turn, events:info.cueEvents });
    }
  } catch (error) { log({ error:error.message }); }
  out.dataset.complete = "true";
}

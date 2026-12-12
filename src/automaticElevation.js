import { solveShot, cueSweepClear } from "./shotConstraints.js";
import { cueTipFrame, clamp } from "./shotGeometry.js";
import { comfortableCueView, aimDirection } from "./firstPersonRig.js";

// Certify a usable pose while searching; calculate the complete stroke envelope
// only for the pose that will actually be displayed or struck.
function* elevationSteps(options) {
  options = { ...options, direction: aimDirection(options.direction) };
  const { profile, human, metrics } = options;
  const count = name => { if (metrics) metrics[name]=(metrics[name] || 0)+1; };
  const base=clamp(options.requestedElevation,0,Math.min(profile.cue.maxElevation,human.maximumElevation));
  const maximum=Math.min(profile.cue.maxElevation,human.maximumElevation);
  const previous=options.previousBody;
  const yaw=Math.atan2(options.direction.x,options.direction.z);
  const yawChange=previous ? Math.abs(Math.atan2(Math.sin(yaw-previous.aimYaw),Math.cos(yaw-previous.aimYaw))) : 0;
  const pitchStep=.10+(.6*yawChange*180)/Math.PI;
  const limits=options.yawContinuation && previous
    ? [Math.max(base,previous.elevation-pitchStep),Math.min(maximum,previous.elevation+pitchStep)]
    : [base,maximum];
  let last;
  const visible=g=>g.bridge && comfortableCueView(g.bridge.body.eye,g.contact,options.direction,g.elevation,human);
  const connected=g=>{
    if(!options.continuousAim || !options.previousBody)return true;
    const b=options.previousBody,n=g.bridge.body,yaw=Math.atan2(options.direction.x,options.direction.z);
    const turn=Math.hypot(Math.atan2(Math.sin(yaw-b.aimYaw),Math.cos(yaw-b.aimYaw)),
      options.editingPose ? (g.elevation-b.elevation)*Math.PI/180 : 0);
    const travel=(options.translationDistance || 0)+(options.tipTravel || 0)*.25;
    return Math.hypot(n.eye.x-b.eye.x,n.eye.y-b.eye.y,n.eye.z-b.eye.z)<=.004+turn*.9+travel &&
      Math.hypot(n.shoulders.x-b.shoulders.x,n.shoulders.y-b.shoulders.y,n.shoulders.z-b.shoulders.z)<=.006+turn+travel;
  };
  const solve=(elevation,reuse,probeOnly)=>{
    count(probeOnly ? "poseProbes" : "envelopeSolves");
    return solveShot({...options,requestedElevation:elevation,minimumElevationHint:elevation,
      computeRange:!probeOnly,probeOnly,enumerateAngles:false,followCueHeight:true,
      previousBody:reuse ? options.previousBody : null,previousType:reuse ? options.previousType : null,
      reuseBridgeLength:reuse ? options.previousBridgeLength : null});
  };
  const attempt=elevation=>{
    if(elevation<limits[0]-1e-8 || elevation>limits[1]+1e-8)return null;
    count("anglesTested");
    const cap=cueTipFrame(options.ball,options.direction,options.tip,elevation,profile);
    if(!cap.allowed || !cueSweepClear(cap.origin,cap.axis,options.balls,options.ball.id,profile,.002,.002).clear) return null;
    let g;
    if(options.previousBody && Number.isFinite(options.previousBridgeLength)) {
      count("reuseAttempts");
      const saved=options.previousBridgeLength;
      const lengths=options.continuousAim ? [saved,saved-.004,saved+.004,saved-.008,saved+.008] : [saved];
      for(const length of lengths){
        if(length<Math.min(...human.bridgeLengths) || length>Math.max(...human.bridgeLengths))continue;
        options.previousBridgeLength=length;
        g=solve(elevation,true,true);
        if(!g.blocked && visible(g) && connected(g)){count("reuseHits");break;}
        g=null;
      }
      options.previousBridgeLength=saved;
    }
    if(!g && !options.continuousAim) { count("fullSearches");g=solve(elevation,false,true); }
    if(!g)return null;
    last=g;
    if(g.blocked || !visible(g)) return null;
    return {...g,baseElevation:base,automaticElevation:elevation>base+.001};
  };
  const certify = candidate => {
    if (!candidate) return null;
    const elevation = candidate.elevation;
    let g = candidate;
    if(!options.probeOnly) {
      // The certified support/body is rebuilt at exactly the same axis. All
      // original maximum backswing/follow-through sweeps still run here.
      const savedBody=options.previousBody,savedLength=options.previousBridgeLength;
      options.previousBody=g.bridge.body;options.previousBridgeLength=g.bridge.length;
      g=solve(elevation,true,false);
      options.previousBody=savedBody;options.previousBridgeLength=savedLength;
      if((g.blocked || !visible(g)) && !options.continuousAim) {
        g=solve(elevation,false,false);
        if(g.blocked || !visible(g)) return null;
      }
      if(g.blocked || !visible(g))return null;
    }
    if(!connected(g))return null;
    return {...g,baseElevation:base,automaticElevation:elevation>base+.001};
  };
  if(options.continuousAim && options.previousBody && Number.isFinite(options.previousBridgeLength)){
    const old=options.previousBody.elevation;
    if(Number.isFinite(options.minimumElevationHint)){
      const g=certify(attempt(options.minimumElevationHint));if(g)return g;
    }else{
      const yaw=Math.atan2(options.direction.x,options.direction.z),prior=options.previousBody.aimYaw ?? yaw;
      const turn=Math.abs(Math.atan2(Math.sin(yaw-prior),Math.cos(yaw-prior)))*180/Math.PI;
      const start=Math.max(base,old),limit=Math.min(limits[1],start+(options.editingPose ? 3 : .5+turn*3));
      let g=attempt(start);
      if(g){
        // Walk down the connected angle interval; never jump across an invalid
        // gap to an unrelated low-angle body just because it scores better.
        let best=g;
        for(let e=Math.max(limits[0],Math.ceil(start*4-1)/4);e<start;e=Math.max(limits[0],e-.25)){
          const next=attempt(e);if(!next)break;best=next;yield;if(e===limits[0])break;
        }
        const certified=certify(best);
        if(certified)return certified;
        const previous=best===g?null:certify(g);
        if(previous)return previous;
      }
      yield;
      const first=Math.min(limit,Math.floor(start*4+1)/4);
      for(let e=first;e>start && e<=limit;e=Math.min(limit,e+.25)){
        g=certify(attempt(e));if(g)return g;yield;if(e===limit)break;
      }
    }
    return {blocked:true,maxSpeed:0,baseElevation:base,elevation:old,automaticElevation:old>base+.001,
      reason:"이 자세에서 이어서 조준할 수 있는 범위의 끝입니다. 일어서서 자리를 바꿔 주세요."};
  }
  const start=Math.max(base,options.minimumElevationHint ?? base);
  let result=certify(attempt(start));
  if(result) return result;
  yield;
  // Quarter-degree accuracy and disconnected feasible intervals are retained.
  for(let e=Math.floor(start*4+1)/4;e<=maximum;e+=.25) {
    result=certify(attempt(e));if(result)return result;yield;
  }
  return {...(last || solveShot({...options,computeRange:false})),blocked:true,maxSpeed:0,
    baseElevation:base,automaticElevation:false,
    ...(!last?.blocked && last ? {reason:"이 방향에서는 큐 각도를 높여도 조준 시야를 확보할 수 없습니다."} : {})};
}

export function solveAutomaticElevation(options) {
  const steps=elevationSteps(options);
  let step;do {step=steps.next();} while(!step.done);
  return step.value;
}

// Yield the worker's event loop only to receive newer input/cancellation.
// This does not delay or smooth the mouse input, and keeps decoded assets alive.
export async function solveAutomaticElevationAsync(options,cancelled=()=>false) {
  const steps=elevationSteps(options);
  let slice=performance.now();
  for(;;) {
    if(cancelled()) throw new Error("superseded");
    const step=steps.next();if(step.done)return step.value;
    if(performance.now()-slice>=4) {
      await new Promise(resolve=>setTimeout(resolve,0));
      slice=performance.now();
    }
  }
}

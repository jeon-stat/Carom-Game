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
  let last;
  const visible=g=>g.bridge && comfortableCueView(g.bridge.body.eye,g.contact,options.direction,g.elevation,human);
  const solve=(elevation,reuse,probeOnly)=>{
    count(probeOnly ? "poseProbes" : "envelopeSolves");
    return solveShot({...options,requestedElevation:elevation,minimumElevationHint:elevation,
      computeRange:!probeOnly,probeOnly,enumerateAngles:false,followCueHeight:true,
      previousBody:reuse ? options.previousBody : null,previousType:reuse ? options.previousType : null,
      reuseBridgeLength:reuse ? options.previousBridgeLength : null});
  };
  const attempt=elevation=>{
    count("anglesTested");
    const cap=cueTipFrame(options.ball,options.direction,options.tip,elevation,profile);
    if(!cap.allowed || !cueSweepClear(cap.origin,cap.axis,options.balls,options.ball.id,profile,.002,.002).clear) return null;
    let g;
    if(options.previousBody && Number.isFinite(options.previousBridgeLength)) {
      count("reuseAttempts");
      g=solve(elevation,true,true);
      if(!g.blocked && visible(g)) count("reuseHits"); else g=null;
    }
    if(!g) { count("fullSearches");g=solve(elevation,false,true); }
    last=g;
    if(g.blocked || !visible(g)) return null;
    if(!options.probeOnly) {
      // The certified support/body is rebuilt at exactly the same axis. All
      // original maximum backswing/follow-through sweeps still run here.
      const savedBody=options.previousBody,savedLength=options.previousBridgeLength;
      options.previousBody=g.bridge.body;options.previousBridgeLength=g.bridge.length;
      g=solve(elevation,true,false);
      options.previousBody=savedBody;options.previousBridgeLength=savedLength;
      if(g.blocked || !visible(g)) {
        g=solve(elevation,false,false);
        if(g.blocked || !visible(g)) return null;
      }
    }
    return {...g,baseElevation:base,automaticElevation:elevation>base+.001};
  };
  const start=Math.max(base,options.minimumElevationHint ?? base);
  let result=attempt(start);
  if(result) return result;
  yield;
  // Quarter-degree accuracy and disconnected feasible intervals are retained.
  for(let e=Math.floor(start*4+1)/4;e<=maximum;e+=.25) {
    result=attempt(e);if(result)return result;yield;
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

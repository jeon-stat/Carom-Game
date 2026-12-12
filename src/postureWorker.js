// Install the listener before the pose-data module's top-level await completes.
const solver=import("./automaticElevation.js");
const boundary=import("./aimBoundary.js");
// Resolve the edit module while the first scene and ball layout are loading.
let adjustmentSolver;
const active=new Map();
self.onmessage=async({data})=>{
  if(data.warm){adjustmentSolver ??= import("./aimAdjustment.js");return;}
  if(data.cancel){const job=active.get(data.key);if(job)job.cancelled=true;return;}
  const start=performance.now(),job={cancelled:false};active.set(data.key,job);
  try {
    const module=await solver;
    const {constrainAimYawAsync}=await boundary;
    const solve=module.solveAutomaticElevationAsync || (async o=>module.solveAutomaticElevation(o));
    const options={...data.options},metrics=data.profile?{}:null;
    const turning=data.aimFrom!==null && data.aimFrom!==undefined;
    options.continuousAim=turning || Boolean(data.adjustment);
    options.yawContinuation=turning && data.adjustment==="yaw";
    options.metrics=metrics;
    const cancelled=()=>job.cancelled;
    let edit=data.adjustment, alignmentLimited=false, moved=null;
    const previous=options.previousBody;
    if (edit?.startsWith('move/') && previous) {
      const {hasSidewaysAimStep,solveAimAdjustment}=await (adjustmentSolver ??= import('./aimAdjustment.js'));
      const direction={x:Math.sin(previous.aimYaw),z:Math.cos(previous.aimYaw)};
      if(hasSidewaysAimStep(previous.feet,options.fixedFeet,direction)) {
        // Settle the lateral step against the prior shot before applying any
        // queued cue edit. Rejected movement cannot consume a Q/E tap.
        moved=await solveAimAdjustment({...options,direction,tip:options.previousTip ?? options.tip,
          requestedElevation:options.previousBaseElevation ?? options.requestedElevation},cancelled,'move');
        alignmentLimited=moved.alignmentLimited;
        if(!moved.blocked){
          options.previousBody=moved.bridge.body;
          options.previousType=moved.bridge.type;
          options.previousBridgeLength=moved.bridge.length;
        }
        options.fixedFeet=options.previousBody.feet;
        edit=edit.slice('move/'.length);
        options.yawContinuation=turning && edit==='yaw';
        options.editingPose=edit!=='yaw';
      }
    }
    const poses=new Map();
    const atYaw=async yaw=>{
      if(!poses.has(yaw)) {
        const direction={x:Math.sin(yaw),z:Math.cos(yaw)};
        let g=await solve({...options,probeOnly:true,direction},cancelled);
        const feet=options.previousBody?.feet, anchor=options.fixedFeet;
        if(g.blocked && feet && anchor && Math.hypot(feet.x-anchor.x,feet.z-anchor.z)>1e-6)
          g=await solve({...options,probeOnly:true,direction,fixedFeet:feet},cancelled);
        poses.set(yaw,g);
        if(!options.continuousAim && !g.blocked && g.bridge){options.previousBody=g.bridge.body;options.previousBridgeLength=g.bridge.length;}
      }
      return poses.get(yaw);
    };
    let yaw,geometry;
    if(data.aimFrom!==null && data.aimFrom!==undefined) {
      const target=Math.atan2(options.direction.x,options.direction.z);
      const requested=data.aimFrom+Math.atan2(Math.sin(target-data.aimFrom),Math.cos(target-data.aimFrom));
      // A valid final direction needs one solution, not dozens of discarded
      // intermediate poses. Every displayed/struck pose remains fully checked.
      const requestedPose=await atYaw(requested);
      yaw=requestedPose.blocked ? await constrainAimYawAsync(data.aimFrom,requested,
        async value=>!(await atYaw(value)).blocked) : requested;
      const probe=await atYaw(yaw);
      geometry=probe.blocked?probe:await solve({...options,
        direction:{x:Math.sin(yaw),z:Math.cos(yaw)},fixedFeet:probe.bridge.body.feet,
        minimumElevationHint:probe.elevation},cancelled);
      if(geometry.blocked) {
        yaw=await constrainAimYawAsync(data.aimFrom,yaw,async value=>!(await solve({...options,
          direction:{x:Math.sin(value),z:Math.cos(value)}},cancelled)).blocked);
        geometry=await solve({...options,direction:{x:Math.sin(yaw),z:Math.cos(yaw)}},cancelled);
      }
      if (geometry.blocked && moved && !moved.blocked && edit==='yaw') {
        geometry=moved;
        yaw=data.aimFrom;
      }
    } else if (edit) {
      const { solveAimAdjustment } = await (adjustmentSolver ??= import("./aimAdjustment.js"));
      geometry = await solveAimAdjustment(options, cancelled, edit);
      // A different supported bridge can succeed after the local continuation
      // runs out. This search holds both the requested yaw and contact point.
      if (geometry.blocked && edit !== "move")
        geometry = await solve({ ...options, continuousAim:false }, cancelled);
    } else geometry=await solve(options,cancelled);
    if (alignmentLimited) geometry={...geometry,alignmentLimited};
    if(job.cancelled)throw new Error("superseded");
    self.postMessage({key:data.key,jobId:data.jobId,geometry,yaw,metrics,adjustment:data.adjustment,inputAt:data.inputAt,elapsed:performance.now()-start});
  } catch(error) {
    self.postMessage({key:data.key,jobId:data.jobId,elapsed:performance.now()-start,
      ...(job.cancelled?{cancelled:true}:{error:error.message})});
  } finally {if(active.get(data.key)===job)active.delete(data.key);}
};

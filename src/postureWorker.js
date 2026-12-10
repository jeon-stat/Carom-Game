// Install the listener before the pose-data module's top-level await completes.
const solver=import("./automaticElevation.js");
const boundary=import("./aimBoundary.js");
const active=new Map();
self.onmessage=async({data})=>{
  if(data.cancel){const job=active.get(data.key);if(job)job.cancelled=true;return;}
  const start=performance.now(),job={cancelled:false};active.set(data.key,job);
  try {
    const module=await solver;
    const {constrainAimYawAsync}=await boundary;
    const solve=module.solveAutomaticElevationAsync || (async o=>module.solveAutomaticElevation(o));
    const options={...data.options},metrics=data.profile?{}:null;
    options.continuousAim=data.aimFrom!==null && data.aimFrom!==undefined;
    options.metrics=metrics;
    const cancelled=()=>job.cancelled;
    const poses=new Map();
    const atYaw=async yaw=>{
      if(!poses.has(yaw)) {
        const g=await solve({...options,probeOnly:true,
          direction:{x:Math.sin(yaw),z:Math.cos(yaw)}},cancelled);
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
        direction:{x:Math.sin(yaw),z:Math.cos(yaw)},minimumElevationHint:probe.elevation},cancelled);
      if(geometry.blocked) {
        yaw=await constrainAimYawAsync(data.aimFrom,yaw,async value=>!(await solve({...options,
          direction:{x:Math.sin(value),z:Math.cos(value)}},cancelled)).blocked);
        geometry=await solve({...options,direction:{x:Math.sin(yaw),z:Math.cos(yaw)}},cancelled);
      }
    } else geometry=await solve(options,cancelled);
    if(job.cancelled)throw new Error("superseded");
    self.postMessage({key:data.key,jobId:data.jobId,geometry,yaw,metrics,inputAt:data.inputAt,elapsed:performance.now()-start});
  } catch(error) {
    self.postMessage({key:data.key,jobId:data.jobId,elapsed:performance.now()-start,
      ...(job.cancelled?{cancelled:true}:{error:error.message})});
  } finally {if(active.get(data.key)===job)active.delete(data.key);}
};

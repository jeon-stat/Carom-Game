import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { buildShotRequest } from "../src/shotRequestBuilder.js";
import { cueTipFrame } from "../src/shotGeometry.js";
import { runShot } from "../src/physics/engine.js";

const profile=JSON.parse(readFileSync(new URL("../assets/physics-profile.json",import.meta.url)));
const output=process.argv[2];
if(!output)throw new Error("Usage: node tools/impact-audit.mjs <output-prefix>");
mkdirSync(dirname(output),{recursive:true});
const direction={x:1,z:0};
const ball={id:"white",position:{x:-.63,z:0},radius:profile.ball.radius,mass:profile.ball.mass};
const tips=[[0,0]];
for(const amount of [.1,.2,.3,.4,.5])tips.push([amount,0],[-amount,0],[0,amount],[0,-amount]);
for(const amount of [.2,.35])for(const x of [-amount,amount])for(const y of [-amount,amount])tips.push([x,y]);
const distances=[.05,.10,.25,.50,1,1.5];
const toSolver=v=>[v.z,v.x,v.y];
const round=value=>+value.toFixed(9);
const beforeRail=kind=>kind==="cushion"||kind==="rail3d"||kind==="off-table";
const heading=b=>Math.atan2(b.vz,b.vx)*180/Math.PI;
const speed=b=>Math.hypot(b.vx,b.vy,b.vz);

function measure(elevation,power,x,y,follow) {
  const tipOffset={x,y};
  const {contact,origin,axis,allowed}=cueTipFrame(ball,direction,tipOffset,elevation,profile);
  if(!allowed)throw new Error("Sample lies beyond the rendered cue tip.");
  const normal={x:(ball.position.x-contact.x)/ball.radius,y:(ball.radius-contact.y)/ball.radius,z:(ball.position.z-contact.z)/ball.radius};
  const request=buildShotRequest({shotId:"impact-audit",profileId:profile.id,cueBallId:ball.id,cueDirection:direction,
    tipOffset,elevation,power,table:profile.table,balls:[ball]});
  request.dimensionality=3;
  const shot=runShot(request,profile,{origin:toSolver(origin),axis:toSolver(axis)});
  const initial=shot.next().value.frames[0].balls[0];
  const frames=[],events=[];
  let offset=0;
  for(let i=0;i<6000;i++){
    const active=follow&&i<4;
    if(active)offset=-Math.min(.12,.016*(i+1)*Math.min(5,1.85*power));
    const chunk=shot.next({dt:.016,active,offset}).value;
    frames.push(...chunk.frames);events.push(...chunk.events);
    if(chunk.done||events.some(e=>beforeRail(e.kind)))break;
  }
  const railTime=events.find(e=>beforeRail(e.kind))?.t??Infinity;
  const track=frames.filter(f=>f.t<railTime).map(f=>{
    const b=f.balls[0];
    return [round(f.t),round(b.x-ball.position.x),round(b.z-ball.position.z),round(b.y),round(heading(b))];
  });
  const first=b=>frames.find(f=>f.t>=b)?.balls[0];
  const settled=first(.005),seen=first(.010);
  const slate=events.find(e=>e.kind==="slate");
  const slateFrame=slate&&frames.find(f=>f.t===slate.t)?.balls[0];
  const bias=distances.map(distance=>{
    const i=track.findIndex(p=>p[1]>=distance);
    if(i<1)return null;
    const a=track[i-1],b=track[i];
    return round(a[2]+(b[2]-a[2])*(distance-a[1])/(b[1]-a[1]));
  });
  return {elevation,power,tipX:x,tipY:y,follow,direction,axis,contact,normal,
    launchDeg:round(heading(initial)),slateDeg:slateFrame?round(heading(slateFrame)):null,
    fiveMsDeg:settled?round(heading(settled)):null,tenMsDeg:seen?round(heading(seen)):null,
    speed:round(speed(initial)),velocity:[initial.vx,initial.vy,initial.vz],spin:[initial.wx,initial.wy,initial.wz],
    impulse:[initial.vx,initial.vy,initial.vz].map(v=>round(ball.mass*v)),
    angularImpulse:[initial.wx,initial.wy,initial.wz].map(w=>round(.4*ball.mass*ball.radius**2*w)),
    bias,events:events.filter(e=>e.kind.startsWith("cue-")),track};
}
const records=[];
for(const elevation of [0,3,10,20,45,65])
  for(const power of [.65,1.6,3.2])
    for(const [x,y] of tips)
      for(const follow of [false,true])records.push(measure(elevation,power,x,y,follow));
const scalarColumns=["elevation","power","tipX","tipY","follow","launchDeg","slateDeg","fiveMsDeg","tenMsDeg","speed"];
const vectorColumns=["direction","axis","contact","normal","velocity","spin","impulse","angularImpulse"];
const columns=[...scalarColumns,...vectorColumns.flatMap(k=>["X","Y","Z"].map(axis=>k+axis)),
  ...distances.map(distance=>"lateralM_at_"+distance+"m"),"cueFollowContacts","cueRecontacts"];
const rows=records.map(r=>[...scalarColumns.map(k=>r[k]),...vectorColumns.flatMap(k=>Array.isArray(r[k])?r[k]:[r[k].x,r[k].y??0,r[k].z]),
  ...r.bias,r.events.filter(e=>e.kind==="cue-follow-contact").length,r.events.filter(e=>e.kind==="cue-recontact").length]);
writeFileSync(output+".json",JSON.stringify({distances,trackFields:["seconds","forwardM","rightM","heightM","headingDeg"],records}));
writeFileSync(output+".csv",[columns,...rows].map(row=>row.join(",")).join("\n")+"\n");
const matches=records.filter(r=>r.follow&&r.elevation===3&&r.power===1.6&&r.tipY===0&&r.tipX>=0)
  .map(({tipX,launchDeg,tenMsDeg,events,bias})=>({tipX,launchDeg,tenMsDeg,events,bias}));
const held=records.filter(r=>r.follow);
console.log(JSON.stringify({shots:records.length,withFollowContact:held.filter(r=>r.events.some(e=>e.kind==="cue-follow-contact")).length,
  withRecontact:held.filter(r=>r.events.some(e=>e.kind==="cue-recontact")).length,samples:matches},null,2));

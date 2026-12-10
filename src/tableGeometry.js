// SI dimensions shared by display, cue clearance and bridge support.
// Nose height is measured from the cloth, not the top of the wooden rail.
export const railEndWidth = t => t.railEndWidth ?? t.railWidth;
export const railTop = t => t.railTopHeight ?? t.cushionHeight;
export const rubberWidth = t => t.cushionWidth ?? .05;
export function cushionSection(t) {
  const h=t.cushionHeight, top=railTop(t), w=rubberWidth(t);
  // Measured profile data is unavailable: these bevels are an engineering model.
  // A short vertical nose band contains the resting ball's equator, so the
  // visible tangent plane and the retained ground-ball collision plane agree.
  return [[0,h-.012],[0,h],[.002,h+.0015],[w-.006,top],
    [w,top],[w,.003],[.023,.003],[.002,h-.02]];
}
export function railSurfaceHeight(p,t) {
  return railSurfaceAt(p.x,p.z,t);
}
export function railSurfaceAt(px,pz,t) {
  const x=Math.abs(px)-t.length/2,z=Math.abs(pz)-t.width/2;
  if(x<0 && z<0)return 0;
  if(x>railEndWidth(t) || z>t.railWidth)return null;
  if(!t.railTopHeight)return t.cushionHeight;
  const d=Math.max(x,z), h=t.cushionHeight, w=rubberWidth(t),top=railTop(t);
  if(d<=.002)return h+(Math.max(0,d)/.002)*.0015;
  if(d<w-.006)return h+.0015+(top-h-.0015)*(d-.002)/(w-.008);
  const edge=Math.min(railEndWidth(t)-x,t.railWidth-z);
  return d>=w && edge<.004 ? top-.004+Math.max(0,edge) : top;
}
export function railBreaks(t){return t.railTopHeight ? [0,.002,rubberWidth(t)-.006,rubberWidth(t),t.railWidth] : [0,t.railWidth];}
export function tableMarkers(t) {
  const out=[],y=railTop(t)+.00025;
  for(const side of [-1,1]){
    for(let i=1;i<8;i++)out.push({x:-t.length/2+t.length*i/8,y,z:side*(t.width/2+t.railWidth*.67)});
    for(let i=1;i<4;i++)out.push({x:side*(t.length/2+railEndWidth(t)*.67),y,z:-t.width/2+t.width*i/4});
  }
  return out;
}

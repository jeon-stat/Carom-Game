// A failed search is a rejected input transaction, never a renderable pose.
export function validPose(g){
  const point=p=>p && ['x','y','z'].every(k=>Number.isFinite(p[k]));
  return !!g && !g.blocked && point(g.axis) && point(g.contact) &&
    Number.isFinite(g.frame?.direction?.x) && Number.isFinite(g.frame?.direction?.z) &&
    point(g.bridge?.body?.eye) && Number.isFinite(g.maxSpeed);
}

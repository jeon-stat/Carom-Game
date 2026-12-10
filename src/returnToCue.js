// A standing player's feet travel on the perimeter, with zero-speed endpoints.
export function makeReturnWalk(from,to,table,clearance){
 const total=2*(table.length+table.width+4*(table.railWidth+clearance));
 const delta=(((to-from+total/2)%total)+total)%total-total/2;
 return {from,delta,elapsed:0,duration:Math.max(.35,Math.abs(delta)/1.2*1.5)};
}
export function advanceReturnWalk(walk,dt){
 walk.elapsed=Math.min(walk.duration,walk.elapsed+Math.max(0,dt));
 const u=walk.elapsed/walk.duration,ease=u*u*(3-2*u);
 return {position:walk.from+walk.delta*ease,done:u>=1};
}

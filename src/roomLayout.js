// Floor plan in world metres. Large furniture uses these same anchors for
// rendering, baked contact shadows and player clearance.
export const roomBounds = { x: 2.96, z: 2.46 };
export const roomFurniture = {
  sofa: { x:-1.62, z:-2.11, w:1.72, d:.66 },
  sideTable: { x:-.47, z:-2.13, w:.48, d:.46 },
  counter: { x:2.66, z:-.54, w:.60, d:1.48 },
  cooler: { x:2.66, z:-1.81, w:.82, d:.70 },
  bench: { x:-2.67, z:.92, w:.57, d:1.52 },
  plant: { x:-2.68, z:-1.92, w:.43, d:.45 },
};

export function roomWalkable(x, z, radius = .16) {
  if (Math.abs(x) > roomBounds.x-radius || Math.abs(z) > roomBounds.z-radius)
    return false;
  return Object.values(roomFurniture).every(f => {
    const dx=Math.max(0,Math.abs(x-f.x)-f.w/2);
    const dz=Math.max(0,Math.abs(z-f.z)-f.d/2);
    return dx*dx+dz*dz >= radius*radius-1e-10;
  });
}

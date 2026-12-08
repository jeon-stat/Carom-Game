// Shared pure math. Physics must never import hand assets or posture searches.
export const axisOf = (d, e) => ({
  x: d.x * Math.cos((e * Math.PI) / 180),
  y: -Math.sin((e * Math.PI) / 180),
  z: d.z * Math.cos((e * Math.PI) / 180),
});

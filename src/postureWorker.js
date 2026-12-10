import { solveAutomaticElevation } from "./automaticElevation.js";
import { constrainAimYaw } from "./aimBoundary.js";

self.onmessage = ({ data }) => {
  const start = performance.now();
  try {
    const options = { ...data.options };
    const poses = new Map();
    const atYaw = (yaw) => {
      if (!poses.has(yaw)) poses.set(yaw, solveAutomaticElevation({ ...options,
        direction: { x: Math.sin(yaw), z: Math.cos(yaw) } }));
      return poses.get(yaw);
    };
    let yaw, geometry;
    if (data.aimFrom !== null && data.aimFrom !== undefined) {
      const target = Math.atan2(options.direction.x, options.direction.z);
      const requested = data.aimFrom + Math.atan2(Math.sin(target - data.aimFrom),
        Math.cos(target - data.aimFrom));
      // Search elevations before restricting horizontal aim.
      yaw = constrainAimYaw(data.aimFrom, requested, value => !atYaw(value).blocked);
      geometry = atYaw(yaw);
    } else geometry = solveAutomaticElevation(options);
    self.postMessage({ key: data.key, geometry, yaw, elapsed: performance.now() - start });
  } catch (error) {
    self.postMessage({ key: data.key, error: error.message });
  }
};

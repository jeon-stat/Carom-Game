const solver = import("./shotConstraints.js");
const boundary = import("./aimBoundary.js");
// Exact geometry signature; elevation-only changes reuse the proven minimum.
const minima = new Map();
self.onmessage = async ({ data }) => {
  const start = performance.now();
  try {
    const { solveShot } = await solver;
    const options = { ...data.options };
    let yaw;
    if (data.aimFrom !== null && data.aimFrom !== undefined) {
      const { constrainAimYaw } = await boundary;
      const target = Math.atan2(options.direction.x, options.direction.z);
      const requested =
        data.aimFrom +
        Math.atan2(
          Math.sin(target - data.aimFrom),
          Math.cos(target - data.aimFrom),
        );
      yaw = constrainAimYaw(
        data.aimFrom,
        requested,
        (value) => {
          const result=solveShot({
            ...options,
            direction: { x: Math.sin(value), z: Math.cos(value) },
            computeRange: false,
            enumerateAngles: false,
          });
          return !result.blocked && (!options.previousBody?.viewComfort ||
            options.requestedElevation > (options.human.aimView?.maximumElevation ?? 45) || result.bridge?.body.viewComfort) && (!options.previousBody?.alignedAim ||
            options.requestedElevation > 15 || result.bridge?.body.alignedAim);
        },
      );
      options.direction = { x: Math.sin(yaw), z: Math.cos(yaw) };
    }
    const minimumKey = JSON.stringify([
      options.ball.id,
      options.balls,
      options.direction,
      options.tip,
      options.handedness,
      options.style,
      options.fixedFeet,
    ]);
    const geometry = solveShot({
      ...options,
      minimumElevationHint: minima.get(minimumKey) ?? null,
    });
    if (!geometry.blocked) {
      if (minima.size >= 16) minima.delete(minima.keys().next().value);
      minima.set(minimumKey, geometry.minElevation);
    }
    self.postMessage({
      key: data.key,
      geometry,
      yaw,
      elapsed: performance.now() - start,
    });
  } catch (error) {
    self.postMessage({ key: data.key, error: error.message });
  }
};

const solver = import("./shotConstraints.js");
self.onmessage = async ({ data }) => {
  try {
    const { solveShot, feasibleTipMap } = await solver;
    const g = solveShot(data.options);
    self.postMessage({
      key: data.key,
      angleRanges: g.angleRanges || [],
      map: feasibleTipMap(data.options),
    });
  } catch (e) {
    self.postMessage({ key: data.key, error: e.message });
  }
};

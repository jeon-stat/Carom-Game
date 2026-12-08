import { solveShot, feasibleTipMap } from "./shotConstraints.js";
self.onmessage = ({ data }) => {
  try {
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

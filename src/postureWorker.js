const solver = import("./shotConstraints.js");
self.onmessage = async ({ data }) => {
  const start = performance.now();
  try {
    const { solveShot } = await solver;
    const geometry = solveShot(data.options);
    self.postMessage({
      key: data.key,
      geometry,
      elapsed: performance.now() - start,
    });
  } catch (error) {
    self.postMessage({ key: data.key, error: error.message });
  }
};

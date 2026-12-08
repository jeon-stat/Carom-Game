import { simulateShot } from "./engine.js";
self.onmessage = (event) => {
  try {
    self.postMessage({
      trajectory: simulateShot(event.data.request, event.data.profile),
    });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};

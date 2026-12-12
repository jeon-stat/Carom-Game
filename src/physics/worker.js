import { runShot, simulateShot } from "./engine.js";
let live;
self.onmessage = (event) => {
  try {
    if (event.data.step) {
      self.postMessage(live.next(event.data.step).value);
      return;
    }
    if (event.data.liveCue) {
      live = runShot(event.data.request, event.data.profile, event.data.liveCue);
      self.postMessage(live.next().value);
      return;
    }
    self.postMessage({
      trajectory: simulateShot(event.data.request, event.data.profile),
    });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};

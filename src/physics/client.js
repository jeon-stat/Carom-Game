export class BrowserPhysics {
  constructor(profile) {
    this.profile = profile;
  }
  openLiveShot(request, liveCue, signal) {
    const worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
    let closed = false, pending, timer;
    const close = () => {
      closed = true;
      clearTimeout(timer);
      worker.terminate();
      signal?.removeEventListener("abort", close);
      pending?.reject(new DOMException("취소됨", "AbortError"));
      pending = null;
    };
    const fail = error => {
      const reply = pending;
      pending = null;
      close();
      reply?.reject(error);
    };
    const send = message => new Promise((resolve, reject) => {
      if (closed || pending) { reject(new Error("물리 계산이 준비되지 않았습니다.")); return; }
      pending = { resolve, reject };
      timer = setTimeout(() => fail(new Error("타구 계산 시간이 초과되었습니다.")), 15000);
      worker.postMessage(message);
    });
    worker.onmessage = ({ data }) => {
      if (data.error) { fail(new Error(data.error)); return; }
      clearTimeout(timer);
      const reply = pending;
      pending = null;
      reply?.resolve(data);
      if (data.done) close();
    };
    worker.onerror = () => fail(new Error("물리 계산을 시작하지 못했습니다."));
    signal?.addEventListener("abort", close, { once: true });
    if (signal?.aborted) close();
    return { ready: send({ request, profile: this.profile, liveCue }), close,
      step: (dt, offset, active) => send({ step: { dt, offset, active } }) };
  }
  simulateShot(request, { signal } = {}) {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(new DOMException("취소됨", "AbortError"));
        return;
      }
      const worker = new Worker(new URL("./worker.js", import.meta.url), {
        type: "module",
      });
      let timer;
      const cleanup = () => {
        worker.terminate();
        clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
      };
      const abort = () => {
        cleanup();
        reject(new DOMException("취소됨", "AbortError"));
      };
      signal?.addEventListener("abort", abort, { once: true });
      worker.onmessage = ({ data }) => {
        cleanup();
        if (data.error) reject(new Error(data.error));
        else resolve(data.trajectory);
      };
      worker.onerror = () => {
        cleanup();
        reject(
          new Error("물리 계산을 시작하지 못했습니다. 새로고침해 주세요."),
        );
      };
      timer = setTimeout(() => {
        cleanup();
        reject(
          new Error("타구 계산이 너무 오래 걸립니다. 다시 시도해 주세요."),
        );
      }, 15000);
      worker.postMessage({ request, profile: this.profile });
    });
  }
}

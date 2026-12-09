// Opt-in development measurements. Disabled in normal gameplay.
export class FrameProfiler {
  constructor(renderer, version) {
    this.enabled = new URLSearchParams(location.search).has("perf");
    this.handOff = new URLSearchParams(location.search).get("hand") === "off";
    this.version = version;
    this.stats = {};
    this.active = false;
    this.renderer = renderer;
    if (!this.enabled) return;
    const box = document.createElement("section");
    box.id = "performance-panel";
    box.style.cssText =
      "position:fixed;left:12px;top:60px;z-index:100;background:#07121eee;color:#eee;padding:10px;width:480px;max-width:70vw;font:12px monospace;border:1px solid #789;border-radius:8px";
    box.innerHTML =
      "<strong>프레임 프로파일 · " +
      version +
      (this.handOff ? " · 손 표시 OFF" : " · 손 표시 ON") +
      "</strong><div>" +
      [
        ["idle", "정지"],
        ["aim", "빠른 조준"],
        ["elevation", "연속 큐 각도"],
        ["stroke", "타격·공 이동"],
      ]
        .map(
          ([id, text]) =>
            '<button id="perf-' +
            id +
            '" type="button">' +
            text +
            " 측정</button>",
        )
        .join("") +
      '</div><output id="perf-status">준비</output><pre id="perf-results" style="max-height:220px;overflow:auto;white-space:pre-wrap"></pre>';
    document.body.append(box);
    for (const id of ["idle", "aim", "elevation", "stroke"])
      document.getElementById("perf-" + id).onclick = () => this.start(id);
    try {
      this.observer = new PerformanceObserver((list) => {
        if (this.active)
          for (const e of list.getEntries()) this.longTasks.push(e.duration);
      });
      this.observer.observe({ type: "longtask", buffered: false });
    } catch {}
  }
  bind(hooks) {
    this.hooks = hooks;
    if (
      this.enabled &&
      new URLSearchParams(location.search).get("suite") === "1"
    ) {
      this.suite = ["idle", "aim", "elevation"];
      this.suiteResults = [];
      setTimeout(() => this.start(this.suite.shift()), 0);
    }
  }
  start(scenario) {
    if (!this.enabled) return;
    this.active = false;
    this.preparing = true;
    this.scenario = scenario;
    this.hooks.prepare();
    this.warmStart = performance.now();
    document.getElementById("perf-status").textContent =
      "준비 중 · " + scenario;
  }
  measure(name, fn) {
    if (!this.active) return fn();
    const t = performance.now();
    try {
      return fn();
    } finally {
      const d = performance.now() - t,
        s =
          this.stats[name] ||
          (this.stats[name] = { calls: 0, totalMs: 0, maxMs: 0 });
      s.calls++;
      s.totalMs += d;
      s.maxMs = Math.max(s.maxMs, d);
    }
  }
  sample(name, duration) {
    if (!this.active) return;
    const sample =
      this.stats[name] ||
      (this.stats[name] = { calls: 0, totalMs: 0, maxMs: 0 });
    sample.calls++;
    sample.totalMs += duration;
    sample.maxMs = Math.max(sample.maxMs, duration);
  }
  count(name) {
    if (this.active) this.stats[name] = (this.stats[name] || 0) + 1;
  }
  beginFrame(now) {
    this.frameStart = performance.now();
    if (this.preparing && now - this.warmStart >= 1200 && this.hooks.ready()) {
      this.preparing = false;
      this.active = true;
      this.startTime = now;
      this.previous = now;
      this.frames = [];
      this.cpu = [];
      this.stats = {};
      this.longTasks = [];
      this.heapStart = performance.memory?.usedJSHeapSize;
      this.hooks.begin(this.scenario);
    }
    if (this.active) {
      const t = (now - this.startTime) / 1000;
      this.hooks.input(this.scenario, t);
      if (now - this.previous > 0) this.frames.push(now - this.previous);
      this.previous = now;
      if (!this.lastHud || now - this.lastHud > 500) {
        document.getElementById("perf-status").textContent =
          this.scenario + " 측정 중 " + t.toFixed(1) + " / 8초";
        this.lastHud = now;
      }
    }
  }
  endFrame() {
    if (!this.active) return;
    this.cpu.push(performance.now() - this.frameStart);
    if (performance.now() - this.startTime < 8000) return;
    const elapsed = performance.now() - this.startTime;
    this.active = false;
    this.hooks.end();
    const summarize = (a) => {
      const s = [...a].sort((x, y) => x - y);
      return {
        mean: a.reduce((x, y) => x + y, 0) / (a.length || 1),
        p50: s[Math.floor(s.length * 0.5)] || 0,
        p95: s[Math.floor(s.length * 0.95)] || 0,
        p99: s[Math.floor(s.length * 0.99)] || 0,
        max: s.at(-1) || 0,
      };
    };
    this.result = {
      version: this.version,
      validation: this.hooks.status?.(),
      scenario: this.scenario,
      handVisible: !this.handOff,
      durationMs: elapsed,
      frames: this.frames.length,
      fps:
        1000 /
        (this.frames.reduce((x, y) => x + y, 0) / (this.frames.length || 1)),
      frameMs: summarize(this.frames),
      mainCpuMs: summarize(this.cpu),
      over25Ms: this.frames.filter((x) => x > 25).length,
      over50Ms: this.frames.filter((x) => x > 50).length,
      longTasks: this.longTasks,
      spans: this.stats,
      heapDeltaBytes: performance.memory
        ? performance.memory.usedJSHeapSize - this.heapStart
        : null,
      renderer: {
        ...this.renderer.info.render,
        memory: { ...this.renderer.info.memory },
      },
      viewport: [innerWidth, innerHeight],
      dpr: devicePixelRatio,
      visibility: document.visibilityState,
    };
    document.getElementById("perf-results").textContent = JSON.stringify(
      this.result,
      null,
      2,
    );
    document.getElementById("perf-status").textContent =
      "측정 완료 · " + this.scenario;
    if (this.suite) {
      this.suiteResults.push(this.result);
      if (this.suite.length)
        setTimeout(() => this.start(this.suite.shift()), 250);
      else {
        document.getElementById("perf-results").textContent = JSON.stringify(
          this.suiteResults,
          null,
          2,
        );
        document.getElementById("perf-status").textContent =
          "전체 측정 완료 · 타격 없음";
      }
    }
  }
}

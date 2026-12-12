// Locally synthesized impacts; no audio assets, network or autoplay requirement.
export class BilliardSound {
  constructor() {
    this.context = null;
    this.events = [];
    this.cursor = 0;
    this.enabled = true;
    this.volume=1;
  }
  arm() {
    if (!this.enabled) return;
    try {
      this.context ??= new AudioContext();
      void this.context.resume().catch(() => {});
    } catch {
      this.enabled = false;
    }
  }
  prepare(trajectory) {
    this.events = trajectory.events;
    this.cursor = 0;
  }
  impact(kind = "cue", strength = 1) {
    if (!this.enabled || this.volume<=0 || !this.context || this.context.state !== "running")
      return;
    const c = this.context,
      t = c.currentTime,
      gain = c.createGain(),
      osc = c.createOscillator();
    const soft = kind === "cushion" || kind === "rail3d" || kind === "slate";
    osc.type = "triangle";
    osc.frequency.setValueAtTime(soft ? 170 : kind === "cue" ? 1450 : 2200, t);
    osc.frequency.exponentialRampToValueAtTime(soft ? 80 : 500, t + 0.035);
    gain.gain.setValueAtTime(
      this.volume * Math.min(0.16, strength * 0.07) * (soft ? 0.45 : 1),
      t,
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, t + (soft ? 0.09 : 0.045));
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  }
  update(time) {
    while (
      this.cursor < this.events.length &&
      this.events[this.cursor].t <= time
    ) {
      const e = this.events[this.cursor++];
      if (e.kind !== "off-table") this.impact(e.kind.startsWith("cue-") ? "cue" : e.kind, 0.6);
    }
  }
}

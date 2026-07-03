function cloneBallSample(sample) {
  return {
    id: sample.id,
    x: Number(sample.x ?? 0),
    z: Number(sample.z ?? 0),
    vx: Number(sample.vx ?? 0),
    vz: Number(sample.vz ?? 0),
    wx: Number(sample.wx ?? 0),
    wy: Number(sample.wy ?? 0),
    wz: Number(sample.wz ?? 0)
  };
}

export class TrajectoryPlayer {
  constructor(ballLookup, { onComplete } = {}) {
    this.ballLookup = ballLookup;
    this.onComplete = onComplete ?? null;
    this.isPlaying = false;
    this.elapsed = 0;
    this.duration = 0;
    this.frames = [];
    this.frameMaps = [];
    this.finalBalls = [];
    this.cursor = 0;
    this.activeTrajectory = null;
  }

  stop() {
    this.isPlaying = false;
    this.elapsed = 0;
    this.duration = 0;
    this.frames = [];
    this.frameMaps = [];
    this.finalBalls = [];
    this.cursor = 0;
    this.activeTrajectory = null;
  }

  play(trajectory, { onComplete } = {}) {
    if (!trajectory || !Array.isArray(trajectory.frames) || trajectory.frames.length === 0) {
      throw new Error("TrajectoryPlayer requires at least one frame.");
    }

    this.stop();
    this.activeTrajectory = trajectory;
    this.onComplete = onComplete ?? this.onComplete;
    this.frames = trajectory.frames.map((frame) => ({
      t: Number(frame.t ?? 0),
      balls: Array.isArray(frame.balls) ? frame.balls.map(cloneBallSample) : []
    }));
    this.frameMaps = this.frames.map((frame) => new Map(frame.balls.map((ball) => [ball.id, ball])));
    this.finalBalls = Array.isArray(trajectory.finalBalls) ? trajectory.finalBalls.map(cloneBallSample) : [];
    this.duration = Number(this.frames[this.frames.length - 1].t ?? 0);
    this.elapsed = 0;
    this.cursor = 0;
    this.isPlaying = true;

    this.applyFrame(0);
  }

  update(dt) {
    if (!this.isPlaying || this.frames.length === 0) {
      return false;
    }

    this.elapsed += Math.max(0, Number(dt ?? 0));
    const time = Math.min(this.elapsed, this.duration);
    this.applyFrame(time);

    if (this.elapsed >= this.duration) {
      this.finish();
      return true;
    }

    return true;
  }

  applyFinalBalls() {
    for (const finalBall of this.finalBalls) {
      const ball = this.ballLookup.get(finalBall.id);
      if (!ball) {
        continue;
      }

      ball.position.set(finalBall.x, ball.radius, finalBall.z);
      ball.mesh.position.copy(ball.position);
      ball.mesh.visible = true;
    }
  }

  finish() {
    if (!this.isPlaying) {
      return;
    }

    this.isPlaying = false;
    this.applyFinalBalls();
    const callback = this.onComplete;
    const trajectory = this.activeTrajectory;
    this.stop();
    if (typeof callback === "function") {
      callback(trajectory);
    }
  }

  applyFrame(time) {
    if (this.frames.length === 0) {
      return;
    }

    if (time <= this.frames[0].t) {
      this.applySamples(this.frameMaps[0]);
      return;
    }

    while (this.cursor < this.frames.length - 2 && this.frames[this.cursor + 1].t < time) {
      this.cursor++;
    }

    const frameA = this.frames[this.cursor];
    const frameB = this.frames[Math.min(this.cursor + 1, this.frames.length - 1)];
    const mapA = this.frameMaps[this.cursor];
    const mapB = this.frameMaps[Math.min(this.cursor + 1, this.frameMaps.length - 1)];

    if (!frameA || !frameB || frameA.t === frameB.t) {
      this.applySamples(mapB ?? mapA);
      return;
    }

    const alpha = Math.min(1, Math.max(0, (time - frameA.t) / (frameB.t - frameA.t)));
    for (const [ballId, ball] of this.ballLookup.entries()) {
      const sampleA = mapA.get(ballId);
      const sampleB = mapB.get(ballId);
      const sample = sampleA && sampleB ? this.interpolateSamples(sampleA, sampleB, alpha) : (sampleB ?? sampleA);
      if (!sample) {
        ball.mesh.visible = false;
        continue;
      }

      this.applySample(ball, sample);
    }
  }

  applySamples(sampleMap) {
    for (const [ballId, ball] of this.ballLookup.entries()) {
      const sample = sampleMap?.get(ballId);
      if (!sample) {
        ball.mesh.visible = false;
        continue;
      }

      this.applySample(ball, sample);
    }
  }

  applySample(ball, sample) {
    ball.position.set(sample.x, ball.radius, sample.z);
    ball.mesh.position.copy(ball.position);
    ball.mesh.visible = true;
  }

  interpolateSamples(lhs, rhs, alpha) {
    return {
      id: lhs.id,
      x: lhs.x + (rhs.x - lhs.x) * alpha,
      z: lhs.z + (rhs.z - lhs.z) * alpha,
      vx: lhs.vx + (rhs.vx - lhs.vx) * alpha,
      vz: lhs.vz + (rhs.vz - lhs.vz) * alpha,
      wx: lhs.wx + (rhs.wx - lhs.wx) * alpha,
      wy: lhs.wy + (rhs.wy - lhs.wy) * alpha,
      wz: lhs.wz + (rhs.wz - lhs.wz) * alpha
    };
  }
}

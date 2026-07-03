const DEFAULT_TABLE = Object.freeze({
  tableType: "billiard",
  length: 2.36,
  width: 1.12,
  height: 0.708,
  pocketRadius: 0
});

function toVec3(value, fallbackY = 0) {
  if (!value) {
    return { x: 0, y: fallbackY, z: 0 };
  }

  if (Array.isArray(value)) {
    return {
      x: Number(value[0] ?? 0),
      y: Number(value[1] ?? fallbackY),
      z: Number(value[2] ?? 0)
    };
  }

  return {
    x: Number(value.x ?? 0),
    y: Number(value.y ?? fallbackY),
    z: Number(value.z ?? 0)
  };
}

function normalizeVector3(value) {
  const vector = toVec3(value);
  const length = Math.hypot(vector.x, vector.y, vector.z);
  if (length <= 1e-8) {
    return { x: 0, y: 0, z: 1 };
  }

  return {
    x: vector.x / length,
    y: vector.y / length,
    z: vector.z / length
  };
}

export function buildShotRequest({
  shotId,
  cueBallId = "white",
  cueDirection,
  power,
  tipOffset,
  elevation = 0,
  balls,
  table = DEFAULT_TABLE,
  sampleDeltaTime = 0.01,
  maxSimulationTime = 12,
  gameType = "four-ball",
  pocketless = true
} = {}) {
  if (!Array.isArray(balls) || balls.length === 0) {
    throw new Error("At least one ball is required to build a shot request.");
  }

  const normalizedDirection = normalizeVector3(cueDirection);
  const normalizedTipOffset = toVec3(tipOffset);
  const epsilon = 0.001;
  const tipOffsetX = Number(-(normalizedTipOffset.x ?? 0));
  const rawTipOffsetY = Number(-(normalizedTipOffset.y ?? 0));
  const tipOffsetY =
    Math.abs(normalizedTipOffset.x ?? 0) < epsilon && Math.abs(normalizedTipOffset.y ?? 0) < epsilon
      ? -epsilon
      : rawTipOffsetY;

  return {
    shotId: shotId ?? crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    cueBallId,
    sampleDeltaTime,
    maxSimulationTime,
    table: {
      ...DEFAULT_TABLE,
      ...table,
      tableType: pocketless ? "billiard" : (table.tableType ?? DEFAULT_TABLE.tableType)
    },
    rules: {
      gameType,
      pocketless
    },
    cue: {
      direction: normalizedDirection,
      speed: Number(power ?? 0),
      tipOffset: {
        x: tipOffsetX,
        y: tipOffsetY
      },
      elevation: Number(elevation ?? 0),
      cueImpulseScale: 1,
      cueSpinScale: 0.55,
      cueElevationLiftScale: 0.18
    },
    balls: balls.map((ball) => {
      const position = toVec3(ball.position, ball.radius ?? 0);
      const velocity = toVec3(ball.velocity, 0);
      const angularVelocity = toVec3(ball.angularVelocity, 0);

      return {
        ballId: ball.ballId ?? ball.id,
        position,
        velocity,
        angularVelocity,
        radius: Number(ball.radius ?? 0.03275),
        mass: Number(ball.mass ?? 0.17),
        isCueBall: Boolean(ball.isCueBall)
      };
    })
  };
}

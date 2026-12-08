// UI: right is +x, top is +y. Pooltool's a points left; b points up.
export function buildShotRequest({
  shotId,
  cueBallId = "white",
  cueDirection,
  power,
  tipOffset = {},
  elevation = 0,
  balls,
  table,
  profileId,
} = {}) {
  if (!Array.isArray(balls) || !balls.length)
    throw new Error("공 배치가 없습니다.");
  const length = Math.hypot(cueDirection.x, cueDirection.z);
  if (!(length > 0) || !Number.isFinite(length))
    throw new Error("조준 방향이 올바르지 않습니다.");
  return {
    shotId: shotId ?? crypto.randomUUID(),
    profileId,
    cueBallId,
    sampleDeltaTime: 0.01,
    maxSimulationTime: 60,
    table,
    rules: { gameType: "carom-practice", pocketless: true },
    cue: {
      direction: {
        x: cueDirection.x / length,
        y: 0,
        z: cueDirection.z / length,
      },
      speed: Number(power),
      tipOffset: { x: -Number(tipOffset.x ?? 0), y: Number(tipOffset.y ?? 0) },
      elevation: Number(elevation),
    },
    balls: balls.map((ball) => ({
      ballId: ball.id ?? ball.ballId,
      position: { x: ball.position.x, y: ball.radius, z: ball.position.z },
      velocity: { x: 0, y: 0, z: 0 },
      angularVelocity: { x: 0, y: 0, z: 0 },
      radius: ball.radius,
      mass: ball.mass,
      isCueBall: (ball.id ?? ball.ballId) === cueBallId,
    })),
  };
}

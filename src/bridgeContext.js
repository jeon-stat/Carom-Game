// Situational names are separate from the continuously articulated pose family.
export const BridgeKind = Object.freeze({
  CLOSED_BRIDGE: "CLOSED_BRIDGE",
  ELEVATED_BRIDGE: "ELEVATED_BRIDGE",
  OVER_BALL_BRIDGE: "OVER_BALL_BRIDGE",
  RAIL_BRIDGE: "RAIL_BRIDGE",
  FROZEN_RAIL_BRIDGE: "FROZEN_RAIL_BRIDGE",
  CORNER_BRIDGE: "CORNER_BRIDGE",
  MASSE_BRIDGE: "MASSE_BRIDGE",
});
export const bridgeLabels = {
  CLOSED_BRIDGE: "일반 클로즈드",
  ELEVATED_BRIDGE: "높은",
  OVER_BALL_BRIDGE: "뒤 장애물",
  RAIL_BRIDGE: "쿠션",
  FROZEN_RAIL_BRIDGE: "쿠션 밀착",
  CORNER_BRIDGE: "코너",
  MASSE_BRIDGE: "맛세이",
};
export function bridgeContext(
  ball,
  balls,
  support,
  d,
  height,
  elevation,
  table,
) {
  const dx = table.length / 2 - Math.abs(ball.position.x) - ball.radius,
    dz = table.width / 2 - Math.abs(ball.position.z) - ball.radius;
  const rail =
    Math.abs(support.x) >= table.length / 2 ||
    Math.abs(support.z) >= table.width / 2;
  const corner =
    Math.abs(support.x) > table.length / 2 - 0.16 &&
    Math.abs(support.z) > table.width / 2 - 0.16;
  const obstacles = balls.filter((b) => {
    if (b.id === ball.id) return false;
    const x = b.position.x - ball.position.x,
      z = b.position.z - ball.position.z,
      behind = -(x * d.x + z * d.z),
      side = Math.abs(-x * d.z + z * d.x);
    return behind > 0 && behind < 0.42 && side < b.radius + 0.055;
  });
  const elevated = height > 0.065;
  const kind =
    elevation >= 55
      ? "MASSE_BRIDGE"
      : corner && rail
        ? "CORNER_BRIDGE"
        : rail
          ? Math.min(dx, dz) < 0.008
            ? "FROZEN_RAIL_BRIDGE"
            : "RAIL_BRIDGE"
          : obstacles.length
            ? "OVER_BALL_BRIDGE"
            : elevated
              ? "ELEVATED_BRIDGE"
              : "CLOSED_BRIDGE";
  return {
    kind,
    rail,
    corner,
    frozen: rail && Math.min(dx, dz) < 0.008,
    obstacles: obstacles.map((b) => b.id),
    elevated,
    reason: [
      rail ? "프레임 지지면" : "천 지지면",
      corner && rail ? "두 쿠션 제한" : "",
      obstacles.length ? "뒤 공 회피" : "",
      elevation >= 55 ? "고각 손끝 지지" : "",
      height > 0.065 ? "높은 지지점" : "",
    ]
      .filter(Boolean)
      .join(" · "),
  };
}

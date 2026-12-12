// Four-ball match rules consume completed simulation events, never change physics.
export const DEFAULT_RULES = Object.freeze({
  target: 10,
  point: 1,
  foulPenalty: 1,
});
export function newMatch(target = 10) {
  if (!Number.isInteger(target) || target < 1 || target > 999)
    throw new Error("목표 점수는 1–999 사이의 정수여야 합니다.");
  return {
    target,
    scores: [0, 0],
    turn: 0,
    streak: 0,
    winner: null,
    last: null,
  };
}
export function resolveShot(match, events, rules = DEFAULT_RULES) {
  if (match.winner !== null) throw new Error("경기가 이미 끝났습니다.");
  const cue = ["white", "yellow"][match.turn],
    opponent = ["yellow", "white"][match.turn],
    hits = new Set();
  for (const e of events || [])
    if (e.kind === "ball" && e.ids?.includes(cue))
      for (const id of e.ids) if (id !== cue) hits.add(id);
  const off = (events || []).some((e) => e.kind === "off-table");
  const cueFoul = (events || []).some(e => e.kind === "cue-recontact");
  const foul = hits.has(opponent) || cueFoul,
    scored = hits.has("red") && hits.has("red2");
  const outcome = foul ? "foul" : off ? "off-table" : scored ? "score" : hits.size === 0 ? "foul" : "miss",
    scores = [...match.scores];
  if (outcome === "foul") scores[match.turn] -= rules.foulPenalty;
  if (outcome === "score") scores[match.turn] += rules.point;
  const winner =
    outcome === "score" && scores[match.turn] >= match.target
      ? match.turn
      : null;
  const next = outcome === "score" ? match.turn : 1 - match.turn;
  return {
    ...match,
    scores,
    turn: next,
    streak: outcome === "score" ? match.streak + 1 : 0,
    winner,
    last: { outcome, player: match.turn, hits: [...hits],
      ...(cueFoul ? { cueFoul } : {}), ...(off ? { offTable: true } : {}) },
  };
}

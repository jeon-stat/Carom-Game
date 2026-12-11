import test from "node:test";
import assert from "node:assert/strict";
import { newMatch, resolveShot } from "../src/matchRules.js";
const hit = (a, b) => ({ kind: "ball", ids: [a, b] });
test("red contacts score, continue, and reach target only after resolution", () => {
  let m = newMatch(2);
  m = resolveShot(m, [hit("white", "red"), hit("red2", "white")]);
  assert.deepEqual(m.scores, [1, 0]);
  assert.equal(m.turn, 0);
  assert.equal(m.streak, 1);
  m = resolveShot(m, [hit("white", "red2"), hit("red", "white")]);
  assert.equal(m.winner, 0);
  assert.equal(m.scores[0], 2);
});
test("opponent contact overrides both reds and can produce a negative score", () => {
  let m = resolveShot(newMatch(), [
    hit("white", "red"),
    hit("white", "red2"),
    hit("yellow", "white"),
  ]);
  assert.equal(m.last.outcome, "foul");
  assert.deepEqual(m.scores, [-1, 0]);
  assert.equal(m.turn, 1);
  m = resolveShot(m, [hit("yellow", "white")]);
  assert.deepEqual(m.scores, [-1, -1]);
  assert.equal(m.turn, 0);
});
test("only direct cue contacts count and failing to hit both reds is a foul", () => {
  let m = resolveShot(newMatch(), [hit("white", "red"), hit("red", "red2")]);
  assert.equal(m.last.outcome, "foul");
  assert.deepEqual(m.scores, [-1, 0]);
  assert.equal(m.turn, 1);
  m = resolveShot(m, [hit("yellow", "red"), hit("yellow", "red2")]);
  assert.equal(m.scores[1], 1);
  assert.equal(m.turn, 1);
});
test("off-table prevents an ordinary score", () => {
  let m = resolveShot(newMatch(), [
    hit("white", "red"),
    hit("white", "red2"),
    { kind: "off-table", ids: ["red"] },
  ]);
  assert.equal(m.last.outcome, "off-table");
  assert.equal(m.turn, 1);
});

test("zero and one red both deduct a point, including yellow's turn", () => {
  let m = resolveShot(newMatch(), []);
  assert.equal(m.last.outcome, "foul");
  assert.deepEqual(m.scores, [-1, 0]);
  m = resolveShot(m, [hit("yellow", "red")]);
  assert.equal(m.last.outcome, "foul");
  assert.deepEqual(m.scores, [-1, -1]);
  assert.equal(m.turn, 0);
});

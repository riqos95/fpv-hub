import { describe, expect, it } from "vitest";
import { QUIZ_BANK_A1A3, QUIZ_BANK_A2 } from "./bank";
import {
  correctShownIndex,
  drawQuiz,
  isCorrectChoice,
  isQuizMode,
  QUIZ_MODES,
  QUIZ_PASS_RATIO,
  scoreQuiz,
} from "./quiz";

/** Deterministyczny generator (LCG), żeby testy losowania były powtarzalne. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe("quiz bank", () => {
  it("has unique ids across banks", () => {
    const ids = [...QUIZ_BANK_A1A3, ...QUIZ_BANK_A2].map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("has enough questions for every mode", () => {
    for (const { bank, count } of Object.values(QUIZ_MODES)) expect(bank.length).toBeGreaterThanOrEqual(count);
  });
});

describe("drawQuiz", () => {
  it("draws the mode's number of distinct questions", () => {
    const quiz = drawQuiz("exam", seeded(1));
    expect(quiz).toHaveLength(40);
    expect(new Set(quiz.map((q) => q.id)).size).toBe(40);
    expect(drawQuiz("quick", seeded(2))).toHaveLength(10);
    expect(drawQuiz("a2", seeded(3)).every((q) => QUIZ_BANK_A2.some((b) => b.id === q.id))).toBe(true);
  });

  it("shuffles answers as a permutation of 0..3", () => {
    for (const q of drawQuiz("exam", seeded(7))) expect([...q.order].sort()).toEqual([0, 1, 2, 3]);
  });

  it("varies with the random source", () => {
    const a = drawQuiz("quick", seeded(11)).map((q) => q.id).join();
    const b = drawQuiz("quick", seeded(12)).map((q) => q.id).join();
    expect(a).not.toBe(b);
  });
});

describe("scoring", () => {
  const items = [{ order: [2, 0, 1, 3] }, { order: [0, 1, 2, 3] }, { order: [3, 2, 1, 0] }, { order: [1, 3, 0, 2] }];

  it("maps shown positions to the correct answer", () => {
    expect(correctShownIndex(items[0]!)).toBe(1);
    expect(isCorrectChoice(items[0]!, 1)).toBe(true);
    expect(isCorrectChoice(items[0]!, 0)).toBe(false);
  });

  it("scores and applies the 75% pass mark", () => {
    expect(QUIZ_PASS_RATIO).toBe(0.75);
    expect(scoreQuiz(items, [1, 0, 3, 2])).toEqual({ correct: 4, total: 4, percent: 100, passed: true });
    expect(scoreQuiz(items, [1, 0, 3, null])).toEqual({ correct: 3, total: 4, percent: 75, passed: true });
    expect(scoreQuiz(items, [1, 0, 0, 0])).toEqual({ correct: 2, total: 4, percent: 50, passed: false });
    expect(scoreQuiz([], [])).toEqual({ correct: 0, total: 0, percent: 0, passed: false });
  });

  it("validates mode ids", () => {
    expect(isQuizMode("exam")).toBe(true);
    expect(isQuizMode("toString")).toBe(false);
    expect(isQuizMode(5)).toBe(false);
  });
});

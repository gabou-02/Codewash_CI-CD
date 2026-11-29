import { describe, it, expect } from "vitest";
import {
  createRound,
  currentQuestion,
  isCorrect,
  nextQuestion,
  selectAnswer,
  shuffle,
} from "./triviaGame";

const question = (n) => ({
  category: "General Knowledge",
  difficulty: "easy",
  question: `Question ${n}?`,
  correctAnswer: `right ${n}`,
  incorrectAnswers: [`wrong ${n}a`, `wrong ${n}b`, `wrong ${n}c`],
});

// random() always 0: each step swaps with index 0, a fixed known order.
const alwaysZero = () => 0;
// random() just under 1: j === i, nothing moves.
const identity = () => 0.999;

describe("shuffle", () => {
  it("keeps the order when every swap is with itself", () => {
    expect(shuffle([1, 2, 3, 4], identity)).toEqual([1, 2, 3, 4]);
  });

  it("follows the injected random source", () => {
    expect(shuffle([1, 2, 3, 4], alwaysZero)).toEqual([2, 3, 4, 1]);
  });

  it("does not mutate its input", () => {
    const input = [1, 2, 3];
    shuffle(input, alwaysZero);
    expect(input).toEqual([1, 2, 3]);
  });

  it("works with Math.random by default and keeps every item", () => {
    expect(shuffle([1, 2, 3, 4]).sort()).toEqual([1, 2, 3, 4]);
  });
});

describe("createRound", () => {
  it("starts on the first question with no score and shuffled answers", () => {
    const round = createRound([question(1), question(2)], alwaysZero);
    expect(round).toMatchObject({
      index: 0,
      score: 0,
      selected: null,
      finished: false,
    });
    expect(round.questions[0].answers).toEqual([
      "wrong 1a",
      "wrong 1b",
      "wrong 1c",
      "right 1",
    ]);
  });

  it("uses Math.random by default and always offers the right answer", () => {
    const round = createRound([question(1)]);
    expect(round.questions[0].answers).toContain("right 1");
    expect(round.questions[0].answers).toHaveLength(4);
  });
});

describe("a round being played", () => {
  const start = () => createRound([question(1), question(2)], identity);

  it("scores a correct answer", () => {
    const round = selectAnswer(start(), "right 1");
    expect(round.selected).toBe("right 1");
    expect(round.score).toBe(1);
  });

  it("does not score a wrong answer", () => {
    const round = selectAnswer(start(), "wrong 1a");
    expect(round.selected).toBe("wrong 1a");
    expect(round.score).toBe(0);
  });

  it("ignores a second pick on the same question", () => {
    const round = selectAnswer(start(), "wrong 1a");
    expect(selectAnswer(round, "right 1")).toBe(round);
  });

  it("does not move on before an answer is picked", () => {
    const round = start();
    expect(nextQuestion(round)).toBe(round);
  });

  it("moves to the next question and clears the selection", () => {
    const round = nextQuestion(selectAnswer(start(), "right 1"));
    expect(round).toMatchObject({ index: 1, selected: null, finished: false });
    expect(currentQuestion(round).question).toBe("Question 2?");
  });

  it("finishes after the last question and keeps the score", () => {
    let round = nextQuestion(selectAnswer(start(), "right 1"));
    round = nextQuestion(selectAnswer(round, "right 2"));
    expect(round).toMatchObject({ finished: true, score: 2, selected: null });
    expect(currentQuestion(round)).toBeNull();
  });

  it("ignores picks and moves once finished", () => {
    let round = nextQuestion(selectAnswer(start(), "right 1"));
    round = nextQuestion(selectAnswer(round, "wrong 2a"));
    expect(selectAnswer(round, "right 2")).toBe(round);
    expect(nextQuestion(round)).toBe(round);
  });

  it("tells whether an answer is the right one", () => {
    expect(isCorrect(start(), "right 1")).toBe(true);
    expect(isCorrect(start(), "wrong 1a")).toBe(false);
  });

  it("never calls an answer right once the round is over", () => {
    let round = nextQuestion(selectAnswer(start(), "right 1"));
    round = nextQuestion(selectAnswer(round, "right 2"));
    expect(isCorrect(round, "right 2")).toBe(false);
  });
});

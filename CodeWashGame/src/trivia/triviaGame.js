/**
 * Rules of the trivia game, as pure functions over an immutable round state.
 *
 * No I/O, no clock, no React: randomness is injected (`random`, defaults to
 * Math.random) so tests can fix the order of the answers.
 *
 * Round state:
 *   questions  decoded questions, each with `answers` (shuffled choices)
 *   index      position of the current question
 *   score      number of correct answers so far
 *   selected   the answer picked for the current question, or null
 *   finished   true once the last question has been answered and passed
 */

/** Fisher-Yates shuffle returning a new array. */
export const shuffle = (items, random = Math.random) => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

/** A fresh round from questions shaped by triviaApi.decodeQuestion. */
export const createRound = (questions, random = Math.random) => ({
  questions: questions.map((q) => ({
    ...q,
    answers: shuffle([q.correctAnswer, ...q.incorrectAnswers], random),
  })),
  index: 0,
  score: 0,
  selected: null,
  finished: false,
});

export const currentQuestion = (round) =>
  round.finished ? null : round.questions[round.index];

export const isCorrect = (round, answer) =>
  currentQuestion(round)?.correctAnswer === answer;

/** Locks in an answer. A second pick on the same question is ignored. */
export const selectAnswer = (round, answer) => {
  if (round.finished || round.selected !== null) return round;
  return {
    ...round,
    selected: answer,
    score: round.score + (isCorrect(round, answer) ? 1 : 0),
  };
};

/** Moves on once an answer is selected; finishes after the last question. */
export const nextQuestion = (round) => {
  if (round.finished || round.selected === null) return round;
  const isLast = round.index >= round.questions.length - 1;
  return {
    ...round,
    index: isLast ? round.index : round.index + 1,
    selected: null,
    finished: isLast,
  };
};

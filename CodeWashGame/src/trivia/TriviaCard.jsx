/**
 * The trivia mini-game: a carousel card like the skill cards, and a quiz panel
 * opened over the screen when the player presses "Play".
 *
 * Screens: idle (card) -> loading -> playing -> done, or loading -> error.
 * The rules live in triviaGame.js and the network call in triviaApi.js; both
 * are injected (`fetchQuestions`, `random`) so tests drive every screen
 * without the network.
 *
 * Not linked to levels, XP or achievements (ADR 0003): finishing a quiz only
 * shows a score.
 */
import React, { useRef, useState } from "react";
import ReactDOM from "react-dom";
import { useTranslation } from "../i18n/context";
import SafeImage from "../components/ui/SafeImage";
import { getBorderEffect } from "../components/ui/borderEffect";
import {
  playClick,
  playFail,
  playNotification,
  playSuccessfulHit,
} from "../utils/soundManager";
import { DIFFICULTIES, fetchTriviaQuestions } from "./triviaApi";
import {
  createRound,
  currentQuestion,
  nextQuestion,
  selectAnswer,
} from "./triviaGame";
import { TRIVIA_CARD } from "./triviaConfig";

const { button } = TRIVIA_CARD;
const ACTION_BUTTON_STYLE = {
  background: `linear-gradient(to bottom, ${button.from}, ${button.to})`,
  boxShadow: `0 6px 0 ${button.shadow}`,
  borderColor: button.from,
};

const ACTION_BUTTON_CLASS =
  "w-full text-white text-2xl font-bold py-4 rounded-lg active:shadow-none active:translate-y-[6px] transition-all border-2 uppercase tracking-wider";

const stopPropagation = (event) => event.stopPropagation();

/** Colour of an answer button once the player has picked. */
const answerClass = (answer, question, selected) => {
  if (selected === null) return "bg-[#1a1a1a] border-[#555] hover:bg-[#333]";
  if (answer === question.correctAnswer) return "bg-green-700 border-green-400";
  if (answer === selected) return "bg-red-700 border-red-400";
  return "bg-[#1a1a1a] border-[#333] opacity-50";
};

const TriviaCard = ({
  themeData,
  isCenter,
  selectedBorder,
  borderColor,
  fetchQuestions = fetchTriviaQuestions,
  random = Math.random,
}) => {
  const { t, language } = useTranslation();
  const [screen, setScreen] = useState("idle");
  const [difficulty, setDifficulty] = useState(DIFFICULTIES[0]);
  const [round, setRound] = useState(null);
  const [error, setError] = useState(null);
  // Bumped on every load and on close, so a late answer from the API for a
  // quiz the player already left is dropped instead of reopening it.
  const requestId = useRef(0);

  const accent = themeData.colors.accent;

  const load = async () => {
    const id = ++requestId.current;
    setScreen("loading");
    const result = await fetchQuestions({ difficulty });
    if (id !== requestId.current) return;
    if (result.ok) {
      setRound(createRound(result.questions, random));
      setScreen("playing");
    } else {
      setError(result.error);
      setScreen("error");
    }
  };

  const start = () => {
    playClick();
    load();
  };

  const close = () => {
    requestId.current += 1;
    playClick();
    setScreen("idle");
    setRound(null);
  };

  // The answer buttons are disabled once one is picked, and selectAnswer
  // ignores a second pick anyway.
  const pick = (answer) => {
    if (answer === currentQuestion(round).correctAnswer) playSuccessfulHit();
    else playFail();
    setRound(selectAnswer(round, answer));
  };

  const next = () => {
    const advanced = nextQuestion(round);
    if (advanced.finished) {
      playNotification();
      setScreen("done");
    } else {
      playClick();
    }
    setRound(advanced);
  };

  // Same cosmetic border as the skill cards; without one, the theme's accent.
  const border = getBorderEffect(isCenter, selectedBorder, borderColor);

  const card = (
    <div
      className={`bg-[#2b2b2b] border-4 rounded-lg overflow-visible flex flex-col transition-all duration-500 w-[300px] h-[600px] relative ${border.className}`}
      style={{
        borderColor: isCenter ? accent : "#44403c",
        ...border.style,
      }}
      data-testid="trivia-card"
    >
      <div
        className="h-[55%] relative flex items-center justify-center overflow-hidden rounded-t-sm"
        style={TRIVIA_CARD.colorStyle}
      >
        <div className="absolute top-2 left-2 bg-black/50 px-2 py-1 rounded text-white border border-white/20 z-20">
          <div className="text-xs text-gray-400 uppercase">
            {t("trivia.name")}
          </div>
          <div className="text-lg leading-none">{t("trivia.game")}</div>
        </div>
        {/* The theme's logo, so the card follows the theme like the others. */}
        <SafeImage
          src={themeData.assets.logo}
          alt={t("trivia.game")}
          className="relative z-10 max-w-[80%] max-h-[60%] object-contain drop-shadow-[4px_4px_0_rgba(0,0,0,0.5)] animate-bob"
        />
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-black/70 px-6 py-2 rounded-full text-white border-2 border-white/30 text-5xl font-bold z-10 shadow-lg">
          ?
        </div>
      </div>
      {/* Side cards are clicked to bring them to the centre, not played. */}
      <div
        className={`flex-1 flex flex-col items-center justify-center p-4 gap-4 ${
          isCenter ? "" : "pointer-events-none"
        }`}
      >
        <p className="text-gray-400 text-center px-2">{t("trivia.task")}</p>
        <div
          className="flex gap-2 w-full"
          role="group"
          aria-label={t("trivia.difficultyLabel")}
        >
          {DIFFICULTIES.map((level) => (
            <button
              key={level}
              type="button"
              aria-pressed={difficulty === level}
              onClick={() => {
                playClick();
                setDifficulty(level);
              }}
              className={`flex-1 text-white rounded py-1 border-2 uppercase text-lg ${
                difficulty === level
                  ? "bg-black/60"
                  : "bg-stone-700 border-stone-500 hover:bg-stone-600"
              }`}
              style={difficulty === level ? { borderColor: accent } : {}}
            >
              {t(`trivia.difficulty.${level}`)}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={start}
          style={ACTION_BUTTON_STYLE}
          className={ACTION_BUTTON_CLASS}
        >
          {t("trivia.action")}
        </button>
      </div>
    </div>
  );

  if (screen === "idle") return card;

  const question = round && currentQuestion(round);

  const panel = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
      onClick={close}
      // React events bubble out of a portal along the component tree, so
      // without this a drag inside the quiz would reach the carousel's drag
      // handlers, spin it, and unmount this card mid-quiz.
      onMouseDown={stopPropagation}
      onTouchStart={stopPropagation}
      onTouchMove={stopPropagation}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("trivia.game")}
        className="bg-[#2b2b2b] border-4 rounded-lg w-[560px] max-w-[calc(100vw-32px)] p-6 text-white flex flex-col gap-4"
        style={{ borderColor: accent, fontFamily: '"VT323", monospace' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center">
          <h2 className="text-3xl uppercase" style={{ color: accent }}>
            {t("trivia.game")}
          </h2>
          <button
            type="button"
            onClick={close}
            className="bg-stone-700 rounded px-3 py-1 border border-stone-500 hover:bg-stone-600 text-xl"
          >
            {t("trivia.close")}
          </button>
        </div>

        {screen === "loading" && (
          <p className="text-2xl text-center py-12 animate-pulse">
            {t("trivia.loading")}
          </p>
        )}

        {screen === "error" && (
          <div className="flex flex-col gap-4 items-center py-6">
            <p role="alert" className="text-2xl text-center text-red-300">
              {t(`trivia.errors.${error}`)}
            </p>
            <button
              type="button"
              onClick={start}
              style={ACTION_BUTTON_STYLE}
              className={ACTION_BUTTON_CLASS}
            >
              {t("trivia.retry")}
            </button>
          </div>
        )}

        {screen === "playing" && (
          <>
            <div className="flex justify-between text-gray-400 uppercase text-lg">
              <span>
                {t("trivia.progress", {
                  current: round.index + 1,
                  total: round.questions.length,
                })}
              </span>
              <span>{t("trivia.score", { score: round.score })}</span>
            </div>
            <div className="text-gray-400 text-lg">
              {question.category}
              {/* Open Trivia DB is English only (DEBT.md): say so rather
                  than leave a French player wondering. */}
              {language !== "en" && ` · ${t("trivia.questionsInEnglish")}`}
            </div>
            <p className="text-3xl leading-tight">{question.question}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {question.answers.map((answer) => (
                <button
                  key={answer}
                  type="button"
                  disabled={round.selected !== null}
                  onClick={() => pick(answer)}
                  className={`text-2xl text-left px-3 py-2 rounded border-2 transition-colors ${answerClass(
                    answer,
                    question,
                    round.selected,
                  )}`}
                >
                  {answer}
                </button>
              ))}
            </div>
            {round.selected !== null && (
              <button
                type="button"
                onClick={next}
                style={ACTION_BUTTON_STYLE}
                className={ACTION_BUTTON_CLASS}
              >
                {round.index === round.questions.length - 1
                  ? t("trivia.finish")
                  : t("trivia.next")}
              </button>
            )}
          </>
        )}

        {screen === "done" && (
          <div className="flex flex-col gap-4 items-center py-6">
            <p className="text-4xl" style={{ color: accent }}>
              {t("trivia.final", {
                score: round.score,
                total: round.questions.length,
              })}
            </p>
            <button
              type="button"
              onClick={start}
              style={ACTION_BUTTON_STYLE}
              className={ACTION_BUTTON_CLASS}
            >
              {t("trivia.playAgain")}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {card}
      {ReactDOM.createPortal(panel, document.body)}
    </>
  );
};

export default TriviaCard;

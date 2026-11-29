// @vitest-environment jsdom
// Drives every screen of the trivia game (idle, loading, error, playing, done)
// with an injected question source, so no test touches the network.
import React from "react";
import {
  describe,
  it,
  expect,
  beforeAll,
  beforeEach,
  afterEach,
  vi,
} from "vitest";
import {
  render,
  screen,
  cleanup,
  act,
  fireEvent,
} from "@testing-library/react";
import TriviaCard from "./TriviaCard";
import { I18nProvider } from "../i18n/I18nProvider";
import { LANGUAGE_STORAGE_KEY } from "../i18n/storage";
import { THEME_CONFIG } from "../constants/gameData";
import { resolveTheme } from "../theme/resolveTheme";
import * as soundManager from "../utils/soundManager";

beforeAll(() => {
  window.HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
  window.HTMLMediaElement.prototype.pause = vi.fn();
});

let sounds;
beforeEach(() => {
  sounds = Object.fromEntries(
    ["playClick", "playFail", "playNotification", "playSuccessfulHit"].map(
      (name) => [
        name,
        vi.spyOn(soundManager, name).mockImplementation(() => {}),
      ],
    ),
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const question = (n) => ({
  category: "General Knowledge",
  difficulty: "easy",
  question: `Question ${n}?`,
  correctAnswer: `right ${n}`,
  incorrectAnswers: [`wrong ${n}a`, `wrong ${n}b`, `wrong ${n}c`],
});

const ok = (...numbers) => ({ ok: true, questions: numbers.map(question) });

// random() just under 1: the answers keep their order (correct one first).
const identity = () => 0.999;

const renderCard = ({
  fetchQuestions = vi.fn().mockResolvedValue(ok(1, 2)),
  language = "en",
  theme = "minecraft",
  isCenter = true,
  selectedBorder,
  borderColor,
} = {}) => {
  const store = new Map([[LANGUAGE_STORAGE_KEY, language]]);
  const utils = render(
    <I18nProvider
      storage={{
        getItem: (key) => (store.has(key) ? store.get(key) : null),
        setItem: (key, value) => store.set(key, value),
      }}
      systemLanguage="en-GB"
    >
      <TriviaCard
        themeData={resolveTheme(theme, THEME_CONFIG)}
        isCenter={isCenter}
        selectedBorder={selectedBorder}
        borderColor={borderColor}
        fetchQuestions={fetchQuestions}
        random={identity}
      />
    </I18nProvider>,
  );
  return { ...utils, fetchQuestions };
};

const click = async (name) => {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
};

describe("TriviaCard cosmetic border", () => {
  it("wears the animated border picked in Cosmetics", () => {
    renderCard({ selectedBorder: "fire" });
    expect(screen.getByTestId("trivia-card").className).toContain(
      "border-effect-fire",
    );
  });

  it("wears the picked solid colour over the theme accent", () => {
    renderCard({ selectedBorder: "solid-picker", borderColor: "#123456" });
    const { style } = screen.getByTestId("trivia-card");
    expect(style.borderColor).toBe("rgb(18, 52, 86)");
    expect(style.boxShadow).toContain("rgb(18, 52, 86)");
  });

  it("keeps the border plain while the card is on the side", () => {
    renderCard({ selectedBorder: "fire", isCenter: false });
    expect(screen.getByTestId("trivia-card").className).not.toContain(
      "border-effect",
    );
  });
});

describe("TriviaCard on the carousel", () => {
  it("shows the card with the theme's logo and an easy default", () => {
    renderCard();
    expect(screen.getByText("Quiz Arena", { selector: "div" })).toBeDefined();
    expect(screen.getByRole("img").getAttribute("src")).toBe(
      THEME_CONFIG.minecraft.assets.logo,
    );
    expect(
      screen.getByRole("button", { name: "Easy" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("follows the theme: logo and border colour change", () => {
    renderCard({ theme: "kpop" });
    expect(screen.getByRole("img").getAttribute("src")).toBe(
      THEME_CONFIG.kpop.assets.logo,
    );
    expect(screen.getByTestId("trivia-card").style.borderColor).toBe(
      "rgb(244, 114, 182)",
    );
  });

  it("uses a neutral border and inert buttons when not in the centre", () => {
    renderCard({ isCenter: false });
    const card = screen.getByTestId("trivia-card");
    expect(card.style.borderColor).toBe("rgb(68, 64, 60)");
    expect(
      screen.getByRole("button", { name: "Play!" }).parentElement.className,
    ).toContain("pointer-events-none");
  });

  it("is translated", () => {
    renderCard({ language: "fr" });
    expect(screen.getByRole("button", { name: "Jouer !" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Difficile" })).toBeDefined();
  });

  it("asks the API for the difficulty the player picked", async () => {
    const { fetchQuestions } = renderCard();
    await click("Hard");
    expect(
      screen.getByRole("button", { name: "Hard" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(sounds.playClick).toHaveBeenCalled();

    await click("Play!");
    expect(fetchQuestions).toHaveBeenCalledWith({ difficulty: "hard" });
  });
});

describe("TriviaCard quiz", () => {
  it("shows a loading screen while the questions arrive", async () => {
    let resolve;
    const fetchQuestions = vi.fn(() => new Promise((r) => (resolve = r)));
    renderCard({ fetchQuestions });

    await click("Play!");
    expect(screen.getByText("Fetching questions...")).toBeDefined();

    await act(async () => resolve(ok(1)));
    expect(screen.getByText("Question 1?")).toBeDefined();
  });

  it("plays a full round: scores, colours answers, then shows the result", async () => {
    renderCard();
    await click("Play!");

    expect(screen.getByText("Question 1/2")).toBeDefined();
    expect(screen.getByText("Score: 0")).toBeDefined();

    await click("right 1");
    expect(sounds.playSuccessfulHit).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Score: 1")).toBeDefined();
    expect(screen.getByRole("button", { name: "right 1" }).className).toContain(
      "bg-green-700",
    );
    expect(screen.getByRole("button", { name: "wrong 1a" }).disabled).toBe(
      true,
    );

    await click("Next");
    expect(screen.getByText("Question 2/2")).toBeDefined();

    await click("wrong 2a");
    expect(sounds.playFail).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("button", { name: "wrong 2a" }).className,
    ).toContain("bg-red-700");
    // The right answer is revealed after a wrong pick.
    expect(screen.getByRole("button", { name: "right 2" }).className).toContain(
      "bg-green-700",
    );
    expect(
      screen.getByRole("button", { name: "wrong 2b" }).className,
    ).toContain("opacity-50");

    await click("See my score");
    expect(sounds.playNotification).toHaveBeenCalledTimes(1);
    expect(screen.getByText("1 / 2 correct!")).toBeDefined();
  });

  it("starts a fresh round on play again", async () => {
    const { fetchQuestions } = renderCard({
      fetchQuestions: vi.fn().mockResolvedValue(ok(1)),
    });
    await click("Play!");
    await click("right 1");
    await click("See my score");
    await click("Play again");

    expect(fetchQuestions).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Question 1/1")).toBeDefined();
    expect(screen.getByText("Score: 0")).toBeDefined();
  });

  it("only mentions English questions when the game is not in English", async () => {
    renderCard();
    await click("Play!");
    expect(screen.queryByText(/Questions are in English/)).toBeNull();
    cleanup();

    renderCard({ language: "fr" });
    await click("Jouer !");
    expect(screen.getByText(/Les questions sont en anglais/)).toBeDefined();
  });

  it.each([
    ["rate_limited", "Too many quizzes in a row"],
    ["no_results", "No questions available"],
    ["invalid_parameter", "could not be prepared"],
    ["timeout", "taking too long"],
    ["network", "No connection"],
    ["bad_response", "unexpected answer"],
  ])("explains a %s error and lets the player retry", async (error, text) => {
    const fetchQuestions = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, error })
      .mockResolvedValueOnce(ok(1));
    renderCard({ fetchQuestions });

    await click("Play!");
    expect(screen.getByRole("alert").textContent).toContain(text);

    await click("Try again");
    expect(screen.getByText("Question 1?")).toBeDefined();
  });

  it("closes with the back button", async () => {
    renderCard();
    await click("Play!");
    await click("Back");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closes on a click outside the panel, not inside it", async () => {
    renderCard();
    await click("Play!");

    await act(async () => fireEvent.click(screen.getByRole("dialog")));
    expect(screen.getByRole("dialog")).toBeDefined();

    await act(async () =>
      fireEvent.click(screen.getByRole("dialog").parentElement),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("drops questions that arrive after the player left", async () => {
    let resolve;
    const fetchQuestions = vi.fn(() => new Promise((r) => (resolve = r)));
    renderCard({ fetchQuestions });

    await click("Play!");
    await click("Back");
    await act(async () => resolve(ok(1)));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByText("Question 1?")).toBeNull();
  });

  it("keeps drags inside the quiz away from the carousel", async () => {
    const outside = vi.fn();
    const store = new Map([[LANGUAGE_STORAGE_KEY, "en"]]);
    render(
      <I18nProvider
        storage={{
          getItem: (key) => store.get(key) ?? null,
          setItem: () => {},
        }}
        systemLanguage="en-GB"
      >
        <div onMouseDown={outside} onTouchStart={outside} onTouchMove={outside}>
          <TriviaCard
            themeData={resolveTheme("minecraft", THEME_CONFIG)}
            isCenter
            fetchQuestions={vi.fn().mockResolvedValue(ok(1))}
            random={identity}
          />
        </div>
      </I18nProvider>,
    );
    await click("Play!");

    const backdrop = screen.getByRole("dialog").parentElement;
    fireEvent.mouseDown(backdrop);
    fireEvent.touchStart(backdrop);
    fireEvent.touchMove(backdrop);
    expect(outside).not.toHaveBeenCalled();
  });
});

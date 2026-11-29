// @vitest-environment jsdom
// The mini-games used to build Audio objects on paths that matched no file,
// so they were silent (D01). They now go through soundManager. These tests
// drive each game to the point where it plays a sound and check the right
// one fires, which is what the old code could never prove.
//
// Math.random is stubbed so the memory deck and the Simon sequence are
// reproducible; the game reaches for it directly (D06).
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
import { render, cleanup, act, fireEvent } from "@testing-library/react";
import SkillCard from "./SkillCard";
import { I18nProvider } from "../../i18n/I18nProvider";
import { SKILL_DATA, THEME_CONFIG } from "../../constants/gameData";
import * as soundManager from "../../utils/soundManager";

beforeAll(() => {
  window.HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
  window.HTMLMediaElement.prototype.pause = vi.fn();
});

let hit, fail;

beforeEach(() => {
  vi.spyOn(Math, "random").mockReturnValue(0);
  hit = vi
    .spyOn(soundManager, "playSuccessfulHit")
    .mockImplementation(() => {});
  fail = vi.spyOn(soundManager, "playFail").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const skill = (id) => SKILL_DATA.find((s) => s.id === id);

const renderGame = (id, challenge = null) =>
  render(
    <I18nProvider systemLanguage="en-GB">
      <SkillCard
        config={skill(id)}
        data={{
          level: 1,
          xp: 0,
          difficulty: 1,
          mobHealth: 10,
          mobMaxHealth: 10,
        }}
        themeData={THEME_CONFIG.minecraft}
        isCenter
        isBattling
        mobName="Zombie"
        mobAura={null}
        challenge={challenge}
        isListening={false}
        spokenText=""
        damageNumbers={[]}
        onStartBattle={vi.fn()}
        onEndBattle={vi.fn()}
        onMathSubmit={vi.fn()}
        onMicClick={vi.fn()}
        difficulty={1}
        setDifficulty={vi.fn()}
        unlockedDifficulty={7}
        selectedBorder="solid"
        borderColor="#FFD700"
        bossHealing={false}
      />
    </I18nProvider>,
  );

/** The memory cards, in deck order. With Math.random stubbed the deck is
 *  strider, turtle, wolf, strider, turtle, wolf: 0 and 3 match, 0 and 1 do not. */
const memoryCards = () =>
  [...document.body.querySelectorAll("img")]
    .filter((img) => img.getAttribute("src")?.includes("friendly/"))
    .map(
      (img) => img.closest("div[class*='cursor-pointer']") ?? img.parentElement,
    );

describe("memory mini-game sounds", () => {
  // The pair comparison runs in a setTimeout, so the clock has to move on.
  const flip = (a, b) => {
    vi.useFakeTimers();
    renderGame("memory");
    const cards = memoryCards();
    act(() => cards[a].click());
    act(() => cards[b].click());
    act(() => vi.advanceTimersByTime(2000));
  };

  it("plays the success sound on a matching pair", () => {
    flip(0, 3);

    expect(hit).toHaveBeenCalled();
  });

  it("plays the failure sound on a mismatch", () => {
    flip(0, 1);

    expect(fail).toHaveBeenCalled();
  });
});

describe("typed answers", () => {
  it("plays the failure sound on a wrong answer of the right length", () => {
    const { container } = renderGame("math", {
      question: "2 + 2",
      answer: "4",
    });
    const input =
      container.querySelector("input") ?? document.body.querySelector("input");

    act(() => fireEvent.change(input, { target: { value: "9" } }));

    expect(fail).toHaveBeenCalled();
  });
});

describe("simon mini-game sounds", () => {
  it("plays the failure sound on a wrong colour", () => {
    vi.useFakeTimers();
    renderGame("patterns");

    // Let the sequence finish showing before clicking.
    act(() => vi.advanceTimersByTime(10000));

    const pads = [
      ...document.body.querySelectorAll("div[class*='cursor-pointer']"),
    ];
    // The sequence starts on the first colour, so any other one is wrong.
    act(() => pads[pads.length - 1]?.click());

    expect(fail).toHaveBeenCalled();
  });
});

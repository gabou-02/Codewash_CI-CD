// @vitest-environment jsdom
// Characterisation of the callbacks App hands to SkillCard (D05/D06). They
// had never run under test: the trivia PR re-indented them, which made the
// diff-coverage gate count them as changed. Each test drives one callback
// through the real UI and checks the visible effect it has today.
import React from "react";
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import {
  render,
  screen,
  cleanup,
  act,
  fireEvent,
} from "@testing-library/react";
import App from "./App";
import { I18nProvider } from "./i18n/I18nProvider";
import { LANGUAGE_STORAGE_KEY } from "./i18n/storage";
import { getStorageKey } from "./profile/profileStorage";
import * as soundManager from "./utils/soundManager";

beforeAll(() => {
  window.HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
  window.HTMLMediaElement.prototype.pause = vi.fn();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

const renderApp = () => {
  const store = new Map([[LANGUAGE_STORAGE_KEY, "en"]]);
  return render(
    <I18nProvider
      storage={{
        getItem: (key) => (store.has(key) ? store.get(key) : null),
        setItem: (key, value) => store.set(key, value),
      }}
      systemLanguage="en-GB"
    >
      <App />
    </I18nProvider>,
  );
};

const savedSkills = () => {
  const saved = JSON.parse(localStorage.getItem(getStorageKey(1)));
  return saved.skills ?? saved;
};

describe("SkillCard callbacks wired by App", () => {
  it("setDifficulty: the + button raises the centred skill's difficulty", async () => {
    // Level 20 unlocks difficulty 2, which is when the +/- buttons appear.
    localStorage.setItem(
      getStorageKey(1),
      JSON.stringify({ reading: { level: 20, xp: 0, difficulty: 1 } }),
    );
    renderApp();

    const icon = screen.getByAltText("Difficulty 1");
    const [, plus] = icon.closest(".flex").querySelectorAll("button");
    await act(async () => fireEvent.click(plus));

    expect(screen.getByAltText("Difficulty 2")).toBeDefined();
    expect(savedSkills().reading.difficulty).toBe(2);
  });

  it("onMicClick: the reading battle's mic button reaches App", async () => {
    // No webkitSpeechRecognition in jsdom: the toggle runs and finds no
    // engine, which is the path a browser without speech support takes.
    renderApp();
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Enchant!" })),
    );

    const mic = screen.getByText("Tap to Speak").closest("button");
    await act(async () => fireEvent.click(mic));

    // Without an engine the game stays in its "not listening" state.
    expect(screen.getByText("Tap to Speak")).toBeDefined();
  });

  it("onMathSubmit: a math answer reaches App and the input is reset", async () => {
    vi.useFakeTimers();
    renderApp();

    // Math sits right of reading: clicking it brings it to the centre.
    await act(async () => fireEvent.click(screen.getByText("Redstone")));
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Calculate!" })),
    );

    // Type "0", "00", ... until the length matches the answer: the game then
    // submits it through onMathSubmit, with the fail sound if it is wrong or
    // the hit sound once App scores a right one.
    const fail = vi
      .spyOn(soundManager, "playFail")
      .mockImplementation(() => {});
    const hit = vi
      .spyOn(soundManager, "playSuccessfulHit")
      .mockImplementation(() => {});
    const submitted = () => fail.mock.calls.length + hit.mock.calls.length > 0;
    const input = document.querySelector('input[inputmode="numeric"]');
    for (let n = 1; n <= 6 && !submitted(); n += 1) {
      await act(async () =>
        fireEvent.change(input, { target: { value: "0".repeat(n) } }),
      );
    }
    await act(async () => vi.runOnlyPendingTimers());

    expect(submitted()).toBe(true);
    expect(input.value).toBe("");
    vi.useRealTimers();
  });
});

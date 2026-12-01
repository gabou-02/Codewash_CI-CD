// @vitest-environment jsdom
// Regression tests for D04: sounds, badges, stats and timers used to fire
// from INSIDE state updater functions. React StrictMode intentionally runs
// updaters twice in development, so each of those side effects happened
// twice in dev but once in the packaged exe, making every bug report
// ambiguous. The whole app is mounted under <React.StrictMode> here and
// each flow asserts its side effect fires exactly once and its counters
// move by exactly one.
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
import { render, screen, cleanup, act } from "@testing-library/react";
import App from "./App";
import { I18nProvider } from "./i18n/I18nProvider";
import { LANGUAGE_STORAGE_KEY } from "./i18n/storage";
import { getStorageKey } from "./profile/profileStorage";
import * as soundManager from "./utils/soundManager";

/** Last instance the app built, so the test can drive its callbacks. */
let recognition;

class FakeSpeechRecognition {
  constructor() {
    this.start = vi.fn();
    this.stop = vi.fn();
    recognition = this;
  }
}

beforeAll(() => {
  window.HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
  window.HTMLMediaElement.prototype.pause = vi.fn();
});

beforeEach(() => {
  recognition = undefined;
  window.webkitSpeechRecognition = FakeSpeechRecognition;
});

afterEach(() => {
  cleanup();
  delete window.webkitSpeechRecognition;
  localStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const renderApp = () => {
  const store = new Map([[LANGUAGE_STORAGE_KEY, "en"]]);
  return render(
    <React.StrictMode>
      <I18nProvider
        storage={{
          getItem: (key) => (store.has(key) ? store.get(key) : null),
          setItem: (key, value) => store.set(key, value),
        }}
        systemLanguage="en-GB"
      >
        <App />
      </I18nProvider>
    </React.StrictMode>,
  );
};

const spySound = (name) =>
  vi.spyOn(soundManager, name).mockImplementation(() => {});

const savedProfile = () => JSON.parse(localStorage.getItem(getStorageKey(1)));

/** Starts the reading mini-game; "Enchant!" is its action button. */
const startReadingBattle = () => {
  act(() => screen.getByRole("button", { name: "Enchant!" }).click());
};

/** Fires one recognized utterance through the app's speech callback. */
const speak = (word) => {
  act(() =>
    recognition.onresult({
      results: [[{ transcript: word }]],
    }),
  );
};

describe("state updaters stay pure under StrictMode (D04)", () => {
  it("a killing blow plays each sound once and counts the mob once", () => {
    vi.useFakeTimers();
    // One hit (12 damage at difficulty 1) kills, and the 80 seeded XP plus
    // the killing blow's 20 make exactly one level: the level-up sound and
    // the defeat stats must move exactly once even though StrictMode runs
    // every updater twice.
    localStorage.setItem(
      getStorageKey(1),
      JSON.stringify({
        reading: {
          level: 1,
          xp: 80,
          difficulty: 1,
          mobHealth: 12,
          mobMaxHealth: 60,
        },
      }),
    );
    const levelUp = spySound("playLevelUp");
    const mobDeath = spySound("playMobDeath");
    const hitSound = spySound("playSuccessfulHit");
    const notification = spySound("playNotification");
    renderApp();
    startReadingBattle();

    // The reading challenge's escape hatch submits the correct answer.
    act(() =>
      screen.getByRole("button", { name: "Skip / Manual Success" }).click(),
    );

    expect(mobDeath).toHaveBeenCalledTimes(1);
    expect(hitSound).toHaveBeenCalledTimes(1);
    expect(levelUp).toHaveBeenCalledTimes(1);
    expect(notification).not.toHaveBeenCalled();
    const saved = savedProfile();
    expect(saved.skills.reading.level).toBe(2);
    expect(saved.skills.reading.xp).toBe(0);
    expect(saved.stats.totalMobsDefeated).toBe(1);
    expect(saved.stats.battlesThisSession).toBe(1);
  });

  it("a wrong answer plays the fail sound once and costs one heart", () => {
    const fail = spySound("playFail");
    const { container } = renderApp();
    startReadingBattle();

    speak("ZZZZQQ");

    expect(fail).toHaveBeenCalledTimes(1);
    // Filled hearts carry the Minecraft red; 10 - 1 = 9 must remain.
    const filledHearts = [...container.querySelectorAll("svg")].filter((svg) =>
      svg.querySelector('rect[fill="#F22830"]'),
    ).length;
    expect(filledHearts).toBe(9);
  });

  it("dying costs exactly one level and one death, with one death sound", () => {
    vi.useFakeTimers();
    localStorage.setItem(
      getStorageKey(1),
      JSON.stringify({ reading: { level: 5, xp: 0, difficulty: 1 } }),
    );
    const fail = spySound("playFail");
    const death = spySound("playDeath");
    renderApp();
    startReadingBattle();

    // Ten wrong answers empty the ten hearts; the tenth one kills.
    for (let i = 0; i < 10; i += 1) {
      speak("ZZZZQQ");
    }

    expect(fail).toHaveBeenCalledTimes(9);
    expect(death).toHaveBeenCalledTimes(1);
    const saved = savedProfile();
    expect(saved.skills.reading.level).toBe(4);
    expect(saved.skills.reading.lostLevel).toBe(true);
    expect(saved.stats.totalDeaths).toBe(1);
    expect(screen.getByText("YOU DIED")).toBeDefined();
  });
});

// @vitest-environment jsdom
// Covers the trivia wiring inside App: the card sits in the carousel next to
// the skills, can be brought to the centre and played, and never enters the
// save (ADR 0003). The trivia game itself is tested in src/trivia/.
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

describe("App trivia card", () => {
  it("appears once in the carousel, beside the skills", () => {
    renderApp();
    expect(screen.getAllByTestId("trivia-card")).toHaveLength(1);
  });

  it("comes to the centre when clicked, then opens the quiz", async () => {
    // The real client must not reach the network from a test.
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        response_code: 0,
        results: [
          {
            category: "Science",
            difficulty: "easy",
            question: "Is%20water%20wet%3F",
            correct_answer: "Yes",
            incorrect_answers: ["No", "Maybe", "Never"],
          },
        ],
      }),
    });
    renderApp();

    const card = screen.getByTestId("trivia-card");
    await act(async () => fireEvent.click(card));
    expect(screen.getByTestId("trivia-card").style.borderColor).not.toBe(
      "rgb(68, 64, 60)",
    );

    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Play!" })),
    );
    expect(await screen.findByText("Is water wet?")).toBeDefined();
  });

  it("never writes trivia into the save", () => {
    renderApp();
    const saved = JSON.parse(localStorage.getItem(getStorageKey(1)));
    const skills = saved.skills ?? saved;
    expect(Object.keys(skills)).not.toContain("trivia");
    expect(Object.keys(skills)).toHaveLength(6);
  });
});

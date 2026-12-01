// @vitest-environment jsdom
// Regression tests for D03: a corrupted localStorage entry used to throw
// inside App's useState initializers and white-screen the game at startup.
// Whatever is corrupt, the app must come up on its defaults.
import React from "react";
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import App from "./App";
import { I18nProvider } from "./i18n/I18nProvider";

beforeAll(() => {
  // The game builds Audio objects on mount; jsdom has no media stack.
  window.HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
  window.HTMLMediaElement.prototype.pause = vi.fn();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

const renderApp = () =>
  render(
    <I18nProvider systemLanguage="en-GB">
      <App />
    </I18nProvider>,
  );

// Corrupt saves make profileStorage and safeStorage warn; keep the run quiet.
const silenceWarnings = () =>
  vi.spyOn(console, "warn").mockImplementation(() => {});

// Every JSON entry App or profileStorage reads before the first render.
const STARTUP_JSON_KEYS = [
  "heroProfileNames_v1",
  "heroParentStatus_v1",
  "heroSkills_v23_p1",
  "heroSkills_v23",
];

describe("startup with a corrupted save (D03)", () => {
  it.each(STARTUP_JSON_KEYS)(
    "still renders the main menu when %s is corrupt",
    (key) => {
      silenceWarnings();
      localStorage.setItem(key, '{"broken": tru');

      renderApp();

      expect(screen.getByRole("button", { name: "Settings" })).toBeDefined();
    },
  );

  it("still renders when every saved entry is garbage at once", () => {
    silenceWarnings();
    for (const key of STARTUP_JSON_KEYS) localStorage.setItem(key, "{nope");
    localStorage.setItem("currentProfile_v1", "not-a-number");
    localStorage.setItem("language_v1", "{nope");
    localStorage.setItem("borderEffect_p1", "{nope");
    localStorage.setItem("borderColor_p1", "{nope");

    renderApp();

    expect(screen.getByRole("button", { name: "Settings" })).toBeDefined();
  });

  it("falls back to default profile names and quarantines the corrupt value", () => {
    silenceWarnings();
    localStorage.setItem("heroProfileNames_v1", "{broken");

    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));

    // The default name is in use...
    expect(screen.getByText(/^Player 1/)).toBeDefined();
    // ...and the corrupt raw value survived for manual recovery.
    expect(localStorage.getItem("heroProfileNames_v1.corrupt")).toBe("{broken");
  });
});

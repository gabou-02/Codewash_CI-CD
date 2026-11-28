// @vitest-environment jsdom
// The bug button in App (D24): in a browser the form must open at once, the
// slow DOM capture running behind it; in the .exe the fast window capture
// runs first so the form is not in the picture.
//
// The capture itself is mocked: html-to-image over the whole game under jsdom
// takes minutes (jsdom's getComputedStyle is slow), and screenshot.test.js
// already covers it. Only the order "capture / open" is tested here.
import React from "react";
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import App from "./App";
import { I18nProvider } from "./i18n/I18nProvider";
import { captureScreenshot, capturesWindow } from "./bugReport/screenshot";

vi.mock("./bugReport/screenshot", () => ({
  captureScreenshot: vi.fn(),
  capturesWindow: vi.fn(),
}));

beforeAll(() => {
  // The game builds Audio objects on mount; jsdom has no media stack.
  window.HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
  window.HTMLMediaElement.prototype.pause = vi.fn();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.clearAllMocks();
});

const renderApp = () =>
  render(
    <I18nProvider
      storage={{ getItem: () => "en", setItem: () => {} }}
      systemLanguage="en-GB"
    >
      <App />
    </I18nProvider>,
  );

/** A capture that ends when the test says so. */
const controlledCapture = () => {
  let deliver;
  const promise = new Promise((resolve) => {
    deliver = resolve;
  });
  captureScreenshot.mockReturnValue(promise);
  return (value) => deliver(value);
};

describe("App bug button", () => {
  it("opens the form at once in a browser", () => {
    capturesWindow.mockReturnValue(false);
    controlledCapture(); // never ends during this test
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Report a bug" }));
    expect(screen.getByRole("dialog", { name: "Report a bug" })).toBeDefined();
    expect(screen.getByText("(capturing...)")).toBeDefined();
  });

  it("captures the window before opening the form in the exe", async () => {
    capturesWindow.mockReturnValue(true);
    const deliver = controlledCapture();
    renderApp();
    fireEvent.click(screen.getByRole("button", { name: "Report a bug" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    deliver("data:image/png;base64,UE5H");
    expect(
      await screen.findByRole("dialog", { name: "Report a bug" }),
    ).toBeDefined();
    expect(await screen.findByAltText("Screenshot of the game")).toBeDefined();
  });
});

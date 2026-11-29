import { describe, it, expect, vi } from "vitest";
import {
  createLogCollector,
  formatArg,
  LOG_LEVELS,
  logCollector,
} from "./logCollector";

/** A window-like target with its own console and event listeners. */
const fakeWindow = () => {
  const target = new EventTarget();
  target.console = Object.fromEntries(LOG_LEVELS.map((l) => [l, vi.fn()]));
  return target;
};

const fixedClock = () => "2026-11-28T10:00:00.000Z";

describe("formatArg", () => {
  it("keeps strings as they are", () => {
    expect(formatArg("hello")).toBe("hello");
  });

  it("uses the stack of an Error, or its name and message", () => {
    const withStack = new Error("boom");
    expect(formatArg(withStack)).toBe(withStack.stack);
    const noStack = new Error("boom");
    noStack.stack = "";
    expect(formatArg(noStack)).toBe("Error: boom");
  });

  it("serialises objects and falls back to String()", () => {
    expect(formatArg({ a: 1 })).toBe('{"a":1}');
    expect(formatArg(undefined)).toBe("undefined");
    const circular = {};
    circular.self = circular;
    expect(formatArg(circular)).toBe("[object Object]");
  });
});

describe("createLogCollector", () => {
  it("records console calls and still forwards them", () => {
    const win = fakeWindow();
    const originalWarn = win.console.warn;
    const collector = createLogCollector({ now: fixedClock });
    collector.install(win);

    win.console.warn("low", { hp: 2 });

    expect(originalWarn).toHaveBeenCalledWith("low", { hp: 2 });
    expect(collector.getEntries()).toEqual([
      { time: fixedClock(), level: "warn", message: 'low {"hp":2}' },
    ]);
    expect(collector.toText()).toBe(`[${fixedClock()}] WARN low {"hp":2}`);
  });

  it("records uncaught errors and rejections", () => {
    const win = fakeWindow();
    const collector = createLogCollector({ now: fixedClock });
    collector.install(win);

    const withError = new Event("error");
    withError.error = "kaboom";
    win.dispatchEvent(withError);
    const withMessage = new Event("error");
    withMessage.message = "script error";
    win.dispatchEvent(withMessage);
    const rejection = new Event("unhandledrejection");
    rejection.reason = "nope";
    win.dispatchEvent(rejection);

    expect(collector.getEntries().map((e) => e.message)).toEqual([
      "Uncaught: kaboom",
      "Uncaught: script error",
      "Unhandled rejection: nope",
    ]);
  });

  it("keeps only the newest entries", () => {
    const collector = createLogCollector({ limit: 2, now: fixedClock });
    collector.push("log", ["one"]);
    collector.push("log", ["two"]);
    collector.push("log", ["three"]);
    expect(collector.getEntries().map((e) => e.message)).toEqual([
      "two",
      "three",
    ]);
  });

  it("restores the console and stops listening on uninstall", () => {
    const win = fakeWindow();
    const originalLog = win.console.log;
    const collector = createLogCollector();
    const uninstall = collector.install(win);

    uninstall();
    win.console.log("after");
    win.dispatchEvent(new Event("error"));

    expect(win.console.log).toBe(originalLog);
    expect(collector.getEntries()).toEqual([]);
  });

  it("time-stamps with the real clock by default", () => {
    const collector = createLogCollector();
    collector.push("info", ["x"]);
    expect(Date.parse(collector.getEntries()[0].time)).not.toBeNaN();
  });

  it("exports the shared instance the game installs", () => {
    expect(typeof logCollector.install).toBe("function");
  });
});

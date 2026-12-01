// @vitest-environment jsdom
// The last-resort net for D03: a render crash must show the recovery screen
// instead of a white page, and the reset path must spare quarantined saves.
import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import AppErrorBoundary from "./AppErrorBoundary";

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

const Bomb = () => {
  throw new Error("boom");
};

const fakeStorage = (entries = {}) => {
  const map = new Map(Object.entries(entries));
  return {
    map,
    get length() {
      return map.size;
    },
    key: (i) => [...map.keys()][i],
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
};

describe("AppErrorBoundary", () => {
  it("renders its children when nothing throws", () => {
    render(
      <AppErrorBoundary>
        <p>game on</p>
      </AppErrorBoundary>,
    );
    expect(screen.getByText("game on")).toBeDefined();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the recovery screen instead of a white page on a crash", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <AppErrorBoundary>
        <Bomb />
      </AppErrorBoundary>,
    );
    expect(screen.getByRole("alert")).toBeDefined();
    expect(
      screen.getByRole("button", { name: /Reload \/ Recharger/ }),
    ).toBeDefined();
    expect(
      screen.getByRole("button", { name: /Reset saved data/ }),
    ).toBeDefined();
  });

  it("reloads without touching storage on the reload button", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const reload = vi.fn();
    const storage = fakeStorage({ heroSkills_v23_p1: "{}" });
    render(
      <AppErrorBoundary storage={storage} reload={reload}>
        <Bomb />
      </AppErrorBoundary>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Reload \/ Recharger/ }),
    );
    expect(reload).toHaveBeenCalledOnce();
    expect(storage.map.size).toBe(1);
  });

  it("resets saved data but keeps quarantined saves, then reloads", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const reload = vi.fn();
    const storage = fakeStorage({
      heroSkills_v23_p1: "{broken",
      "heroSkills_v23_p1.corrupt": "{broken",
      heroProfileNames_v1: '{"1":"Léa"}',
      language_v1: "fr",
    });
    render(
      <AppErrorBoundary storage={storage} reload={reload}>
        <Bomb />
      </AppErrorBoundary>,
    );
    fireEvent.click(screen.getByRole("button", { name: /Reset saved data/ }));
    expect([...storage.map.keys()]).toEqual(["heroSkills_v23_p1.corrupt"]);
    expect(reload).toHaveBeenCalledOnce();
  });

  it("defaults to window.localStorage when no storage is injected", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    localStorage.setItem("heroSkills_v23_p1", "{}");
    localStorage.setItem("heroSkills_v23_p1.corrupt", "{broken");
    const reload = vi.fn();
    render(
      <AppErrorBoundary reload={reload}>
        <Bomb />
      </AppErrorBoundary>,
    );
    fireEvent.click(screen.getByRole("button", { name: /Reset saved data/ }));
    expect(localStorage.getItem("heroSkills_v23_p1")).toBeNull();
    expect(localStorage.getItem("heroSkills_v23_p1.corrupt")).toBe("{broken");
    expect(reload).toHaveBeenCalledOnce();
  });

  it("defaults to window.location.reload when no reload is injected", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const storage = fakeStorage();
    render(
      <AppErrorBoundary storage={storage}>
        <Bomb />
      </AppErrorBoundary>,
    );
    // jsdom logs "Not implemented: navigation" instead of reloading; the
    // click not throwing is the point.
    fireEvent.click(
      screen.getByRole("button", { name: /Reload \/ Recharger/ }),
    );
  });

  it("logs the crash so bug reports can pick it up", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <AppErrorBoundary>
        <Bomb />
      </AppErrorBoundary>,
    );
    const logged = error.mock.calls.map((call) => String(call[0]));
    expect(logged.some((line) => line.includes("[AppErrorBoundary]"))).toBe(
      true,
    );
  });
});

// @vitest-environment jsdom
// Characterization tests for the guarded localStorage reads (D03): corrupt
// or missing data must fall back instead of throwing, and a corrupt raw
// value must be quarantined, not lost.
import { describe, it, expect, afterEach, vi } from "vitest";
import { readJSON, quarantineKey } from "./safeStorage";

afterEach(() => {
  localStorage.clear();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const fakeStorage = (entries = {}) => {
  const map = new Map(Object.entries(entries));
  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
  };
};

describe("readJSON", () => {
  it("returns the parsed value on valid JSON", () => {
    const storage = fakeStorage({ names: '{"1":"Alice"}' });
    expect(readJSON("names", {}, storage)).toEqual({ 1: "Alice" });
  });

  it("returns the fallback when the key is missing", () => {
    const fallback = { 1: false };
    expect(readJSON("absent", fallback, fakeStorage())).toBe(fallback);
  });

  it("returns the fallback on corrupt JSON", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fallback = { 1: "Player 1" };
    const storage = fakeStorage({ names: "{broken" });
    expect(readJSON("names", fallback, storage)).toBe(fallback);
  });

  it("returns the fallback when the stored value is JSON null", () => {
    const fallback = { 1: false };
    const storage = fakeStorage({ flags: "null" });
    expect(readJSON("flags", fallback, storage)).toBe(fallback);
  });

  it("quarantines the corrupt raw value under <key>.corrupt", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const storage = fakeStorage({ names: "{broken" });
    readJSON("names", {}, storage);
    expect(storage.map.get(quarantineKey("names"))).toBe("{broken");
    // The original stays until the app overwrites it with a real save.
    expect(storage.map.get("names")).toBe("{broken");
  });

  it("warns in dev when a corrupt value is met", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    readJSON("names", {}, fakeStorage({ names: "{broken" }));
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0][0]).toContain("names.corrupt");
  });

  it("stays silent outside dev", () => {
    vi.stubEnv("DEV", false);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    readJSON("names", {}, fakeStorage({ names: "{broken" }));
    expect(warn).not.toHaveBeenCalled();
  });

  it("still recovers when the quarantine write itself fails", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const storage = {
      getItem: () => "{broken",
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(readJSON("names", "fallback", storage)).toBe("fallback");
  });

  it("reads from localStorage when no storage is given", () => {
    localStorage.setItem("names", '{"1":"Léa"}');
    expect(readJSON("names", {})).toEqual({ 1: "Léa" });
  });
});

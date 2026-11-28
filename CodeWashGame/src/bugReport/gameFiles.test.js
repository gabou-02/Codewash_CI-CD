import { describe, it, expect, afterEach } from "vitest";
import { collectGameFiles, isSensitiveKey } from "./gameFiles";

/** Minimal Storage over a Map, with the length/key API localStorage has. */
const memoryStorage = (entries) => {
  const map = new Map(Object.entries(entries));
  return {
    get length() {
      return map.size;
    },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
  };
};

describe("isSensitiveKey", () => {
  it.each(["parentPassword", "PIN_code", "apiToken", "secret_v1", "pwd"])(
    "flags %s",
    (key) => expect(isSensitiveKey(key)).toBe(true),
  );

  it.each(["heroSkills_v23_p1", "language_v1", "borderEffect_p2"])(
    "keeps %s",
    (key) => expect(isSensitiveKey(key)).toBe(false),
  );
});

describe("collectGameFiles", () => {
  afterEach(() => {
    delete globalThis.localStorage;
  });

  it("parses JSON values, keeps raw ones, sorts keys, drops secrets", () => {
    const storage = memoryStorage({
      heroSkills_v23_p1: '{"skills":{"math":{"level":3}}}',
      currentProfile_v1: "1",
      language_v1: "fr",
      parentPassword: "hunter2",
    });

    const files = collectGameFiles(storage);

    expect(Object.keys(files)).toEqual([
      "currentProfile_v1",
      "heroSkills_v23_p1",
      "language_v1",
    ]);
    expect(files.heroSkills_v23_p1.skills.math.level).toBe(3);
    expect(files.currentProfile_v1).toBe(1);
    expect(files.language_v1).toBe("fr");
  });

  it("reads localStorage by default", () => {
    globalThis.localStorage = memoryStorage({ a: "1" });
    expect(collectGameFiles()).toEqual({ a: 1 });
  });
});

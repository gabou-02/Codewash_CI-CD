// The language battery compared the locales to each other, so a key missing
// from *both* passed unnoticed: "game.title" shipped and rendered as the raw
// key on the main screen (D42). This test closes that hole by checking the
// other direction, every key the code asks for exists in the catalog.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { CATALOGS } from "./catalogs";
import { DEFAULT_LANGUAGE, resolveKey } from "./translator";

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Literal keys passed to t() or tOr(). Template keys cannot be checked here. */
const KEY_CALL = /\bt(?:Or)?\(\s*"([a-zA-Z][\w.]*)"/g;

const sourceFiles = (dir) =>
  readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.jsx?$/.test(entry) && !/\.test\./.test(entry) ? [full] : [];
  });

const usedKeys = () => {
  const found = new Map();
  for (const file of sourceFiles(SRC)) {
    const source = readFileSync(file, "utf8");
    for (const [, key] of source.matchAll(KEY_CALL)) {
      if (!found.has(key)) found.set(key, file.replace(SRC, "src"));
    }
  }
  return found;
};

describe("translation keys used in the code", () => {
  it("are all declared in the default catalog", () => {
    const catalog = CATALOGS[DEFAULT_LANGUAGE];
    const missing = [...usedKeys()]
      .filter(([key]) => resolveKey(catalog, key) === undefined)
      .map(([key, file]) => `${key} (${file})`);

    expect(missing, `keys with no translation:\n${missing.join("\n")}`).toEqual(
      [],
    );
  });

  it("finds a meaningful number of keys, so a broken regex cannot pass", () => {
    expect(usedKeys().size).toBeGreaterThan(30);
  });
});

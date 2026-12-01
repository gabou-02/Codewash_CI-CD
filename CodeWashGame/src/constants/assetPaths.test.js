// Guard test for every asset path the code declares (D01, D11).
//
// Two separate silent-failure bugs came from paths that matched no file: the
// sound folders were nested one level deeper than the code expected, and a
// second set of paths named files that were never shipped. Nothing failed,
// the game was just mute. This reads the real `public/` tree so a dangling
// path fails the CI instead.
import { describe, it, expect } from "vitest";
import { existsSync, readdirSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { MOB_FOLDER_MAP } from "../utils/soundManager";

// Escaped only where it matters: a bare "/" would end the literal, but
// inside a character class it does not.
const ASSET_PATH =
  /assets\/[A-Za-z0-9_/.-]+\.(?:png|jpg|jpeg|gif|svg|wav|mp3)/g;

const SRC = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(SRC, "../../public");

/** Every `assets/...` literal written in a source file. */
const assetPathsIn = async (modulePath) => {
  const { readFileSync } = await import("fs");
  const source = readFileSync(join(SRC, "..", modulePath), "utf8");
  return [...new Set([...source.matchAll(ASSET_PATH)].map((m) => m[0]))];
};

const MODULES = ["constants/gameData.jsx", "utils/soundManager.js"];

describe.each(MODULES)("asset paths declared in %s", (modulePath) => {
  it("all exist on disk", async () => {
    const missing = (await assetPathsIn(modulePath)).filter(
      (path) => !existsSync(join(PUBLIC_DIR, path)),
    );

    expect(missing, `missing from public/: ${missing.join(", ")}`).toEqual([]);
  });
});

describe("mob sound folders named by soundManager", () => {
  it("all exist under assets/sounds/mob/", () => {
    // `assets/sounds/mob/${folder}/hurt.wav` is built at runtime, so the
    // literal scan above cannot see it. Witch, Warden and Creaking named
    // folders that were never shipped and played nothing (D01).
    const missing = [...new Set(Object.values(MOB_FOLDER_MAP))].filter(
      (folder) => !existsSync(join(PUBLIC_DIR, "assets/sounds/mob", folder)),
    );

    expect(missing, `missing from public/: ${missing.join(", ")}`).toEqual([]);
  });
});

describe("sound folders", () => {
  it("are flat, not nested inside a folder of the same name", () => {
    // `ui/ui/` and `mob/mob/` were the cause of D01: the code looked one
    // level up from where the files actually sat.
    for (const folder of ["ui", "mob"]) {
      const inside = readdirSync(join(PUBLIC_DIR, "assets/sounds", folder));
      expect(inside, `assets/sounds/${folder} is nested`).not.toContain(folder);
    }
  });
});

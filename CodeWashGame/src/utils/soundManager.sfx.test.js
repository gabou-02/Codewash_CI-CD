// Sound effects go through soundManager since D01, and a rejected play()
// used to vanish into `.catch(() => {})`: the game stayed silent for weeks
// without one error anywhere. These tests pin the two fixes: a failed play
// warns in dev naming the path, and the mobs whose recordings were never
// shipped (Witch, Warden, Creaking) borrow an existing voice instead of
// pointing at folders that do not exist.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  playUISound,
  playMobHurt,
  playMobDeath,
  playMobSay,
  setSfxVolume,
} from "./soundManager";

class FakeAudio {
  static instances = [];
  static playResult = Promise.resolve();

  constructor(src) {
    this.src = src;
    this.volume = 1;
    FakeAudio.instances.push(this);
  }

  play() {
    return FakeAudio.playResult;
  }
}

beforeEach(() => {
  FakeAudio.instances = [];
  FakeAudio.playResult = Promise.resolve();
  vi.stubGlobal("Audio", FakeAudio);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("playUISound", () => {
  it("plays the file the name maps to, at the sfx volume", () => {
    setSfxVolume(0.7);

    playUISound("click");

    expect(FakeAudio.instances).toHaveLength(1);
    expect(FakeAudio.instances[0].src).toBe("assets/sounds/ui/click.wav");
    expect(FakeAudio.instances[0].volume).toBe(0.7);
  });

  it("plays nothing for a name that maps to no file", () => {
    playUISound("does_not_exist");

    expect(FakeAudio.instances).toHaveLength(0);
  });

  it("warns in dev when play() rejects instead of swallowing it", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    FakeAudio.playResult = Promise.reject(new Error("no supported source"));

    playUISound("click");

    await vi.waitFor(() => expect(warn).toHaveBeenCalled());
    expect(warn.mock.calls[0][0]).toContain("assets/sounds/ui/click.wav");
  });
});

describe("mob sounds", () => {
  it.each([
    ["hurt", playMobHurt],
    ["death", playMobDeath],
    ["say", playMobSay],
  ])("builds the %s path from the mob's folder", (kind, play) => {
    play("Zombie");

    expect(FakeAudio.instances[0].src).toBe(
      `assets/sounds/mob/zombie/${kind}.wav`,
    );
  });

  it("plays nothing for a mob with no folder mapping", () => {
    playMobHurt("Herobrine");

    expect(FakeAudio.instances).toHaveLength(0);
  });

  // No witch, warden or creaking recordings were ever shipped; these three
  // fought in silence until they were pointed at the closest existing voice.
  it.each([
    ["Witch", "illusionist"],
    ["Warden", "wither"],
    ["Creaking", "ravager"],
  ])("%s borrows the %s voice", (mob, folder) => {
    playMobHurt(mob);

    expect(FakeAudio.instances[0].src).toBe(
      `assets/sounds/mob/${folder}/hurt.wav`,
    );
  });
});

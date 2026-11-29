// setBgmTracks is how the music follows the theme (D12). It guards against
// restarting the same playlist, which would cut the track mid-note every
// time the component re-renders.
import { describe, it, expect, beforeEach, vi } from "vitest";
import { setBgmTracks, getBGMManager } from "./soundManager";

const manager = () => getBGMManager();

beforeEach(() => {
  const m = manager();
  m.tracks = ["default1.wav", "default2.wav"];
  m.currentTrackIndex = 1;
  m.isPlaying = false;
});

describe("setBgmTracks", () => {
  it("swaps to the theme's playlist", () => {
    setBgmTracks(["spy1.wav", "spy2.wav"]);

    expect(manager().tracks).toEqual(["spy1.wav", "spy2.wav"]);
  });

  it("does not interrupt when the playlist is unchanged", () => {
    const m = manager();
    m.isPlaying = true;
    const playNext = vi.spyOn(m, "playNextTrack").mockImplementation(() => {});

    setBgmTracks(["default1.wav", "default2.wav"]);

    expect(playNext).not.toHaveBeenCalled();
    expect(m.currentTrackIndex).toBe(1);
  });

  it("starts the new playlist straight away when music is playing", () => {
    const m = manager();
    m.isPlaying = true;
    const playNext = vi.spyOn(m, "playNextTrack").mockImplementation(() => {});

    setBgmTracks(["other.wav"]);

    expect(playNext).toHaveBeenCalled();
    expect(m.currentTrackIndex).toBe(-1);
  });

  it("keeps the default pack for a theme with no music of its own", () => {
    setBgmTracks([]);
    expect(manager().tracks.length).toBeGreaterThan(0);

    setBgmTracks(undefined);
    expect(manager().tracks.length).toBeGreaterThan(0);
  });
});

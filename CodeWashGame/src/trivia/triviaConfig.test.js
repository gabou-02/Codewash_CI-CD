import { describe, it, expect } from "vitest";
import { SKILL_DATA } from "../constants/gameData";
import { buildCarouselGames, TRIVIA_CARD, TRIVIA_ID } from "./triviaConfig";

describe("buildCarouselGames", () => {
  it("shows the six skills in their order, then trivia", () => {
    const games = buildCarouselGames(SKILL_DATA);
    expect(games.map((g) => g.id)).toEqual([
      ...SKILL_DATA.map((s) => s.id),
      TRIVIA_ID,
    ]);
    expect(games.at(-1)).toBe(TRIVIA_CARD);
  });

  it("leaves SKILL_DATA alone: saves and achievements never see trivia", () => {
    buildCarouselGames(SKILL_DATA);
    expect(SKILL_DATA.map((s) => s.id)).not.toContain(TRIVIA_ID);
  });
});

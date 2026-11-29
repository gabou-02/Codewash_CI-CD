/**
 * The trivia game's entry in the main carousel.
 *
 * Deliberately NOT part of SKILL_DATA (see docs/adr/0003-trivia-outside-skills.md):
 * everything that iterates SKILL_DATA (profile saves, level-based achievements
 * such as "Jack of All Trades") would pick it up and change the progress of
 * existing players. The carousel shows buildCarouselGames(SKILL_DATA); saves and achievements
 * keep using SKILL_DATA.
 */
export const TRIVIA_ID = "trivia";

export const TRIVIA_CARD = {
  id: TRIVIA_ID,
  // Same gradient format as SKILL_DATA so the card header looks the same.
  colorStyle: { background: "linear-gradient(to bottom, #0d9488, #155e75)" },
  // Gradient endpoints for the action button, matching the header.
  button: { from: "#0d9488", to: "#155e75", shadow: "#0b3e4e" },
};

/** The carousel's cards: the six skills, then trivia. */
export const buildCarouselGames = (skillData) => [...skillData, TRIVIA_CARD];

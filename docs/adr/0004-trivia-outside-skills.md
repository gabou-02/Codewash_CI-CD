# 4. Trivia is a carousel game, not a seventh skill

Date: 2026-11-29
Status: accepted

## Context

The "New game" mission asks for a trivia game using the Open Trivia Database
(https://opentdb.com), integrated alongside the existing games, with a coherent
UI. It also warns that many systems hinge on the mini-games (achievements,
levels) and that the game must keep working even if trivia is not linked to
them. Linking it is the separate "New game+" mission, which we did not pick.

The obvious way in is one more entry in `SKILL_DATA`. That list is not just
the carousel: everything that describes a player's progress iterates it.

- `loadSkills` (`src/profile/profileStorage.js`) creates one save entry per
  skill. Every existing save would gain a level-1 `trivia` skill on load.
- "Jack of All Trades" (`src/constants/achievements.js`) is the **minimum**
  level across skills. A player with six skills at level 30 would drop to 1.
- "Power Overwhelming" is the **sum** of levels: everyone gets +1 for free,
  which can unlock a tier nobody earned.
- The progress text says `"6 skills"`, hard-coded.

Saves and achievements are a public contract of this project. Changing them
silently, as a side effect of adding a game, is exactly what the subject warns
against.

## Decision

1. **The carousel and the progress systems read two different lists.**
   `buildCarouselGames(SKILL_DATA)` (`src/trivia/triviaConfig.js`) returns the
   six skills followed by `TRIVIA_CARD`; `App.jsx` uses it for the carousel
   only. Saves, achievements and the menu drawer keep iterating `SKILL_DATA`,
   which does not contain trivia.
2. **`TriviaCard` owns its own state.** It needs none of the props `SkillCard`
   takes (level, XP, mob, damage). The quiz opens in a panel over the screen,
   like the battle panel of the other games.
3. **Three modules, same split as the bug report.** `triviaApi.js` does the I/O,
   with `fetch` injected; `triviaGame.js` holds the rules as pure functions,
   with the randomness injected; `TriviaCard.jsx` is the UI. All three are held
   at 100 % coverage in `vite.config.js`.
4. **Errors are shown, never swallowed.** The client never throws and returns
   one of six error codes (rate limit, no results, invalid parameter, timeout,
   network, bad response). Each has its own translated message and a "Try
   again" button.
5. **`encode=url3986`.** The API's default encoding is HTML entities, which
   would need an HTML parser to decode safely; percent-encoding decodes with
   `decodeURIComponent`.

## Consequences

Good:

- No save or achievement changes. `App.trivia.test.jsx` asserts the save still
  holds exactly six skills.
- The trivia code is isolated: removing the game means removing one folder and
  three lines of `App.jsx`.
- A future "New game+" has a clear starting point: add trivia to the progress
  systems on purpose, with a save migration, instead of by accident.

Bad, recorded in `docs/DEBT.md`:

- Trivia earns no XP, levels or badges (by design of this mission, D44).
- Questions are English only: Open Trivia DB has no other language (D42).
- No per-question timer yet (D43).
- No session token, so questions can repeat between rounds, and replaying
  within 5 seconds hits the API's rate limit. The player sees a message asking
  them to wait (D45).

## Alternatives considered

- **Trivia as a seventh skill with combat** (right answer hits a mob, like
  Math). It fits the game best, but needs a save migration, an achievements
  rework and changes in `SkillCard.jsx` (1227 lines) and `App.jsx` (1689
  lines). That is the "New game+" mission, too risky for the time left.
- **A separate button in the main menu.** No coupling at all, but the game
  would not sit "alongside the existing games" as the subject asks.

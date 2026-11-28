# 2. Bug reports are posted to a Discord channel through a webhook

Date: 2026-11-28
Status: accepted

## Context

The Bug Reporting mission (D24) asks for a configurable contact, a complete
report (screenshots, game files, error logs) sent from the in-game button, and
an answer to "how do you test that it has been received?".

The game is a portable Windows `.exe`. There is no backend, and the team is two
people for whom Discord is where they already talk.

Options considered:

| Option                   | Attachments | Someone is notified | Server to host | Reception testable   |
| ------------------------ | ----------- | ------------------- | -------------- | -------------------- |
| `mailto:`                | no          | yes                 | no             | no                   |
| SMTP from the app        | yes         | yes                 | no             | fake SMTP only       |
| Own HTTP receiver        | yes         | no, needs a relay   | yes            | yes                  |
| Discord webhook (direct) | yes, 10     | yes, in the channel | no             | yes, live, read back |

A first version used our own HTTP receiver. It worked, but nobody was told a
report had arrived unless the receiver also relayed it somewhere, and it had to
be hosted. We dropped it.

## Decision

The game posts each report directly to a Discord webhook of the `#bug_report`
channel on the Codewash server: one message with an embed (what the player
wrote, version, theme, language, profile, screen), the screenshot inline, and
the files attached (`report.json` with the full manifest, `logs.txt`,
`game-files.json`, `screenshot.png`, up to 6 files from the player).

Discord sends CORS headers for any origin, `null` included, so this works from
the Electron `file://` page and from a browser, with no proxy.

The webhook URL is read from `bug-report.config.json` at runtime, never from
the code: next to the `.exe` first, then the copy built into `dist/`, written
by `build-exe.yml` from the `DISCORD_BUG_REPORT_WEBHOOK` repository secret.

When nothing is configured or sending fails, the form offers the same report as
one downloadable JSON file.

## Consequences

- Reports arrive where the team already looks, with a notification.
- `?wait=true` makes Discord return the created message: the player sees its id
  only once the report really is in the channel.
- `src/bugReport/discord.live.test.js` posts a real report, reads it back
  through the webhook to check every file, then deletes it. It runs in CI when
  the secret is set.
- **The webhook URL ships inside the `.exe`.** Whoever extracts it can post in
  `#bug_report` (and only there: a webhook cannot read the server or other
  channels). If it is abused, delete the webhook in Discord, create a new one,
  update the secret and the config file. Mentions are disabled in every
  message, so a report cannot ping `@everyone`.
- The repository is public, so the real config file is git-ignored; only
  `public/bug-report.config.example.json` is committed.

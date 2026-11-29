# CodeWash : Level Up RPG

Educational RPG game for kids (mini-games, XP, achievements), built with
React + Vite and packaged as a Windows desktop app with Electron.
This repository is a legacy rescue project: the game was vibe-coded by a
non-developer and is being stabilized and cleaned by Code Wash Inc.

The technical debt register lives in `docs/DEBT.md`.

## Prerequisites

- Node.js **22.22.2+ or 24.15+** (Node 25 is not supported). The range is
  enforced by `engines` in `CodeWashGame/package.json` and mirrors `jsdom`, our
  strictest dependency. Check yours with `node --version`; the CI runs Node 24.
  Node 20 is too old: the jsdom test workers fail to start on it.
- npm

## Install

```bash
cd CodeWashGame
npm install
```

## Run

```bash
npm run dev            # browser version (Vite dev server)
npm run electron:dev   # desktop version (builds then launches Electron)
```

## Build the Windows executable

```bash
npm run electron:build
```

The GitHub Actions workflow `.github/workflows/build-exe.yml` builds the same
exe in CI. It runs **on a `v*` tag or on a manual dispatch, never on a push**:
a merge publishes nothing. A manual run uploads the exe as a run artifact; only
a tag also creates a GitHub release.

## Bug reports

The bug button (bottom right of the main menu) posts each report to the
`#bug_report` channel of the Codewash Discord server through a webhook: the
player's description, logs, save data, a screenshot and their own files. See
`docs/adr/0003-bug-report-transport.md`.

The webhook URL is a secret and **this repository is public: never commit it.**

- **Local**: copy `CodeWashGame/public/bug-report.config.example.json` to
  `bug-report.config.json` in the same folder and paste the URL. The file is
  git-ignored. Without it, the form only offers to download the report.
- **Exe and CI**: the URL comes from the repository secret
  `DISCORD_BUG_REPORT_WEBHOOK`. `build-exe.yml` writes it into the exe's config,
  `ci.yml` uses it for the live reception test.
- **Reception test**: `src/bugReport/discord.live.test.js` posts a report,
  reads it back from Discord, then deletes it. It is skipped when the variable
  is not set.

Creating, changing or revoking the webhook is described in `RUNBOOK.md`.

## Repositories and CI

Work happens on `gabou-02/Codewash_CI-CD`, which is **public**: never commit a
secret to it. Its `dev` branch is copied to the school repository by `.github/workflows/mirror-dev.yml`
on every push to `dev`. The school repository is a mirror: **never push to it
directly**, or `dev` diverges there and the mirror starts failing.

The pipeline runs here, and only here. All four workflows (`ci.yml`,
`codeql.yml`, `mirror-dev.yml`, `build-exe.yml`) are pinned to this repository
with:

```yaml
if: github.repository == 'gabou-02/Codewash_CI-CD'
```

Without that guard the mirrored copies ran again on the school organisation,
whose Actions budget is exhausted: the jobs died at startup in about three
seconds without running a step, and the school repository's Actions tab filled
up with red runs that meant nothing. They now skip cleanly there.

`main` is **not** mirrored. Pushing it to the school repository is a manual
step, to be agreed between us so it does not happen twice.

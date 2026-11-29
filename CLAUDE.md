# sendreel: working here

sendreel is a local MCP server for a person's own YouTube channel (uploads, queue,
captions, chapters, credits, Shorts, folders, analytics, comments; Vimeo in preview,
TikTok drafts planned). It ships from this repository to npm (`npx sendreel`), a
Claude Code plugin that is its own marketplace, a Claude Desktop extension (.mcpb on
each GitHub release), Codex and Antigravity plugin files, and a card on omnibrains.org.
MIT. **This repository is public.**

It was built inside the ChromaGlass project (PLAN items 44i-*, which the comments
still cite) and lifted out for 0.1.0. This repository is now the source of truth:
every change lands here by pull request, and ChromaGlass consumes the published package.

## Before starting

- Read `PLAN.md`: what is open, in what order, and what was tried and failed.
- Look at open pull requests so two sessions do not build the same thing.

## Where things live

- `src/sendreel.js` is the server and the command (`setup`, `login`, `drain`,
  `install-agent`, ...); `src/youtube/*.js` its modules (one job each: settings,
  platform, setup, describe, captions, shorts, probe, folder, release, manifest,
  analytics, comments, vimeo, tools). No dependencies, ever: Node's own fetch, http
  and fs. The comments say why each rule is the way it is: keep that style, prose,
  at length. A module over 40 KB is split before it grows (the server is about 78 KB).
- `test/youtube.mjs` drives the server over stdio against a stand-in Google on
  loopback, then runs every mutant in its list (a rule removed from a copy) and fails
  unless that rule's line fails. `test/youtube{Text,Shorts,Analytics,Comments,Vimeo}.mjs`
  are its scenario modules. `test/repotest.mjs` holds the repository's own rules.
- `scripts/manifests.mjs` makes every channel's file from package.json (never edit
  `.mcp.json`, `mcp_config.json`, `.claude-plugin/`, `.codex-plugin/`,
  `.antigravity-plugin/`, `.agents/` or `mcpb/` by hand). `scripts/mcpb.mjs` builds the
  Desktop extension. `skills/sendreel/SKILL.md` is the skill the plugins carry.

## Rules

- **Private first, nothing deleted.** Uploads default to private; deleting stays out.
  A new write to YouTube (anything public) comes with a guard in the server and a line
  in the guide (`src/youtube/tools.js`) that says when the assistant may use it.
- **No key ever reaches the assistant or the log.** The tests assert it; keep them.
- **Nothing private.** No home or machine folder, email address, model name or
  person's name in any file, commit or PR: write "the owner". `test/repotest.mjs` (c)
  fails the build on the first three; never loosen it, rephrase the line.
- **Every claim has a check.** A new rule comes with a scenario line and a mutant that
  removes it; `npm test` fails if the mutant passes. Never loosen, skip or delete a
  check to get green: find why it is red.
- **No "YouTube" in the product's name** (Google's brand rules); "for YouTube" in text is fine.
- Commit messages say what was wrong, what changed and what it measured.

## Checks

`npm test` (about seven minutes: the scenario, every mutant eight at a time, then
repotest). `npm run test:quick` is the scenario alone (about a minute). Two runs at
once collide on port 5381 (`YOUTUBE_PORT` moves it). CI runs `npm test` on Node 20
and 22 and the quick run on macOS for every pull request and push to main.

## Ship fast

- One PR per piece of work, a draft until CI is green; squash-merge as soon as it is
  green. After a merge, restart the working branch from main.
- Every PR updates `PLAN.md`.

## Releasing

1. Raise the version in `package.json`, run `node scripts/manifests.mjs`, add its
   section to `CHANGELOG.md`. Merge that PR.
2. Run the `release` workflow from the Actions tab on main (cloud sessions cannot push
   tags). It runs the tests, tags `v<version>`, attaches `sendreel.mcpb` to the GitHub
   release and publishes to npm by trusted publishing (OIDC; no npm token anywhere).
   Renaming `release.yml` breaks publishing until the trusted publisher on npmjs.com
   is changed too.
3. Then bump consumers that pin it (ChromaGlass).

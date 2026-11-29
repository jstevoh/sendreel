# Changelog

## Unreleased

- **Preview: TikTok drafts** (`tiktok_account`, `tiktok_upload`, `tiktok_status`;
  `tiktok-login`, `tiktok-logout`). A film goes to the person's TikTok inbox as a
  draft, in TikTok's chunks, resuming after a drop or a closed app within TikTok's
  hour; the person finishes and posts it in the TikTok app. The sign-in asks only for
  `user.info.basic` and `video.upload`, never the scope that posts. Each person makes
  a TikTok developer app of their own (its sandbox is enough). Built and tested
  against a stand-in of TikTok's API, not yet run against a live account.

## 0.1.3 (2026-11-29)

Annotated tools, an icon, a command line that answers a typo, and a release that lists
itself in the MCP registry.

- Every tool carries MCP tool annotations: a title, and whether it only reads, can change
  what the channel already shows, is safe to ask twice, and reaches past this computer.
  Clients use them to let reads through and ask before public changes.
- An icon, in the Claude Desktop extension, the Codex plugin and the MCP registry entry.
- `npx sendreel --help` prints the commands and `--version` the version; a mistyped
  command exits with the nearest one instead of starting the server and waiting.
- The `release` workflow runs the MCP registry listing as its last job, so each release
  shows in the registry without a hand run.
- Every GitHub Action is pinned to a commit, kept current by Dependabot.
- `SECURITY.md` (private vulnerability reporting) and issue forms for setup help, bugs
  and ideas.
- The checks wait on a process's exit, never on a clock, so a loaded runner no longer
  turns a pass into a failure.

## 0.1.2 (2026-11-29)

Findable in the MCP registry. The server is the same as 0.1.1.

- package.json carries `mcpName` `io.github.jstevoh/sendreel`, which the registry
  requires of an npm version before it lists it; `server.json` (made with the other
  channel files) is the entry, and the hand-run `registry` workflow publishes it by
  GitHub OIDC once npm shows this version.

## 0.1.1 (2026-11-29)

The first release made by this repository's release workflow: published to npm by
trusted publishing with provenance, and the Claude Desktop extension (`sendreel.mcpb`)
attached to the GitHub release. The server is the same as 0.1.0.

- The checks give a server that must stop at start fifteen seconds instead of three:
  on a two-core CI runner an unchanged copy took longer than three seconds to refuse
  a bad settings file, so the control failed by load.

## 0.1.0 (2026-11-29)

The first public release: YouTube.

- **Uploads** that resume across dropped connections, expired sign-ins and a closed
  app, never making a second copy; private unless asked; a sidecar card per film.
- **A queue** past YouTube's daily upload limit and quota, finished by an hourly
  drain (LaunchAgent on macOS, systemd user timer on Linux, Task Scheduler on
  Windows) with a notification; `queue_folder` for a whole folder (dry run first,
  all or nothing); `release_plan` to space a batch at a clock time.
- **Words**: chapters held to YouTube's rules, captions (.srt, .vtt), other
  languages, a credits line from settings.json under every description.
- **Shorts** checked from the file itself (3:00 or less, square or vertical), #Shorts once.
- **replace_video**, playlists, thumbnails, a channel manifest with views and likes.
- **Analytics** (opt-in, read-only): watch time, retention by tenth, traffic sources, search terms.
- **Comments** (opt-in): unanswered and held threads, replies checked before sending.
- `npx sendreel setup` checks every step and prints the fix for the first not done.
- Channels: npm, a Claude Code plugin and marketplace with a skill, a Claude Desktop
  extension (.mcpb), Codex and Antigravity plugin files.
- **Preview:** Vimeo (`vimeo_*` tools), built and tested against a stand-in of
  Vimeo's API, not yet run against a live account. TikTok drafts are planned.

# sendreel plan

What is open, in order, and what was tried and failed. Items keep the ids they had in
the ChromaGlass plan where sendreel was built (44i-*); new items here are S-1, S-2, ...
Mark an item shipped with its PR when it lands, and add every gap found on the way.

## Shipped

- **0.1.0 (2026-11-29): the first public release, YouTube.** Everything in
  CHANGELOG.md's 0.1.0. Built in ChromaGlass as 44i (the connector, 2026-11-08) and
  44i-2a to 44i-2g (2026-11-28): lift-out, words, Shorts and folders, analytics,
  comments, the Vimeo build. Lifted into this repository with the server renamed
  `src/sendreel.js`, the drain's label `org.omnibrains.sendreel-drain` (44i-2a-1), the
  checks under `test/`, and the channel files made by `scripts/manifests.mjs`.
- **44i-2h (2026-11-29): TikTok drafts, a preview.** `src/youtube/tiktok.js`: Login Kit
  for Desktop (PKCE with TikTok's hex challenge, a loopback redirect, refresh tokens
  that rotate), the inbox upload in TikTok's chunks with a 416 read back to resume, post
  status, three tools and `tiktok-login`/`tiktok-logout`. The guard is the scope: the
  sign-in never asks for `video.publish`, and the check holds that the consent page is
  asked for nothing more and no direct-post request is ever sent. Read against TikTok
  for Developers' pages in a browser; 31 scenario lines, 26 mutants.

- **S-1 (2026-11-29): trusted publishing.** 0.1.0 went out once by hand from the
  owner's Mac (npm sets a trusted publisher only on a package that exists). The trusted
  publisher (GitHub Actions, jstevoh/sendreel, release.yml) then published 0.1.1 from
  the `release` workflow at fb5fac5 with provenance: npm lists its publisher as
  "GitHub Actions" with `trustedPublisher` set, and the package page reads "Status:
  Valid". Publishing access is now "Require two-factor authentication and disallow
  bypass 2fa tokens", the strictest choice npm's page offers (it no longer has a
  separate "disallow tokens" option, and says trusted publishers keep working under
  every choice). Check: `npm view sendreel@<version> _npmUser` names GitHub Actions.

- **S-3 (2026-11-29): an icon.** `assets/icon.svg`, drawn for sendreel in the family of
  the OmniBrains mark and reelreader's icon: a liquid reel split by a wavy seam into the
  mark's two halves (rose to pink, violet to cyan), its windows rings, the seam and rings
  cut through so it sits on any background, and its film meandering off the right half
  as a stream to a whole arrow at the upper right. No platform's mark or play
  button. Its 512-pixel PNG beside it. scripts/manifests.mjs names it in the Desktop
  extension (`icon.png` at the bundle's root, which scripts/mcpb.mjs copies; the packer
  now reports it at the recommended 512x512 where it said nothing before), Codex
  (`composerIcon`, `logo`, `brandColor`) and server.json (GitHub's raw copy at the
  release's tag, so it resolves from the next release on). README shows it. Check:
  repotest (i), with four broken copies each caught. The Claude Code plugin and
  Antigravity manifests have no icon field; the server's own `serverInfo.icons` (MCP
  2025-11-25) is not sent yet (S-10).

- **S-8 (2026-11-29): tool annotations.** Every tool carries a title and MCP's four hints
  (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`), set in one table in
  `src/youtube/tools.js`, so a client lets reads through without a prompt and asks before the
  calls that change what the channel shows or post in public (update_video, release_plan,
  set_thumbnail, vimeo_update, reply_comment). Anthropic's directory expects them. Checks:
  the `annotations` and `writeHints` lines, five mutants. A new tool (TikTok's) needs a row in
  that table and in those lines' lists.
- **S-14 (2026-11-29): a security policy and issue forms.** `SECURITY.md` sends a
  vulnerability to GitHub's private vulnerability reporting (turned on in the
  repository's settings) and names what counts: a key reaching the assistant or the
  log, keys readable by others, a non-private upload nobody asked for, any deletion.
  `.github/ISSUE_TEMPLATE/`: no blank issues; a setup-help form that requires what
  `npx sendreel setup` prints (the `leak` line already covers setup's output, as it runs
  with the rest of the log) and warns against pasting the key folder; a bug form and an
  idea form. repotest (j) holds both, and fails on a copy with either taken out.

- **S-10 (2026-11-29): a typo is told, not served.** `npx sendreel stup`, `--help` and
  `--version` fell through to the MCP server, which sat waiting on standard input with no
  word to the person at the terminal (found on main at 16b9588). Now only no command at
  all starts the server; `--help` prints the command list and `--version` the version
  (stdout, exit 0), and any other word exits 2 with the nearest command (two edits or
  fewer) and the list on stderr. Checks `cliTypo`, `cliHelp`, `cliVersion`, each with a
  mutant (and `cliTypoNear` for the suggestion).
- **S-15 (2026-11-29): README help.** A short sample conversation (what it says before
  a write, private first, public only when asked) and a troubleshooting section: the
  7-day sign-out of a Testing app, Google's "unverified app" screen, and the quota and
  upload limit (queued, not lost). repotest (l) holds each entry to the words the server
  really prints, and fails on a copy whose sign-in message is reworded.

- **S-7 and 44i-2b-4 (2026-11-29): no check waits on a clock for an exit.** Every
  `Promise.race([exit, sleep])` in `test/` (33 of them across six files, two from S-10's `cliRun`) is gone. A
  server that must stop at start (`loopback`, `settingsKeys`, `vimeoLoopback`) has its
  input closed as it starts, so a copy without the guard exits 0 and the verdict is the
  exit code however loaded the runner; commands are waited on to their exit, read on
  'close' so the last of stderr is in; the second drain in `drainLock` is raced against
  the stand-in's own sign that it took the job. A copy that never exits is killed at two
  minutes and named 'hung'. repotest (h) fails on any exit raced against a sleep.

- **0.1.3 (2026-11-29): a release of S-3, S-8, S-9, S-10, S-14 and S-7.** The version,
  every channel file and CHANGELOG's section in one PR; then the `release` workflow on
  main. Its `registry` job is S-8's first real run (see Open).

## Next, in order

1. **44i-2g-1. Vimeo out of preview.** Waits on Vimeo granting the owner's app upload
   access (about 2026-12-05). Then one real upload, read back with `vimeo_status`;
   anything the real API answers differently from the stand-in goes into
   `test/youtubeVimeo.mjs` first. Then 0.2.0 drops "preview".
2. **44i-2h-1. TikTok drafts out of preview.** The owner's TikTok developer app
   (Sandbox: Login Kit with the Desktop redirect `http://127.0.0.1:*/callback/`, the
   Content Posting API with Upload, the owner's account as a target user), then
   `tiktok-login` on the Mac and one real draft read back with `tiktok_status`.
   Three things the pages leave open and the stand-in guesses, to be checked on that
   run and fixed in `test/youtubeTikTok.mjs` first if TikTok differs: whether "5 MB"
   and "64 MB" are MiB or millions (the code stays inside both readings); whether the
   N in an answer's `Content-Range: bytes 0-N/total` is the last byte held (read so
   here) or the count; and what a dropped connection leaves of a piece (here: all of
   it or none). Then a release drops "preview".
3. **S-2. Listings.** The MCP registry (registry.modelcontextprotocol.io, `server.json`
   with the npm package), Anthropic's plugin directory, and community lists. Drafts
   first; posting needs the owner's OK.
   - S-2a: `mcpName` `io.github.jstevoh/sendreel` in package.json, `server.json`
     made by scripts/manifests.mjs, and `registry.yml`, run by hand, publishing by
     GitHub OIDC (repotest (g)). The registry takes an npm version only if its
     package.json carries the mcpName, so the first entry is the first release after
     this: 0.1.2 (0.1.1 went out before the merge, without it). From 0.1.3 on the
     `release` workflow runs `registry` as its last job (S-8), so nobody runs it by hand
     after a release; a hand run is only for retrying a listing that failed.
   - S-2b: the community lists and Anthropic's directories (the owner said yes to all,
     2026-11-29). Glama already indexes the repository; README carries its badge, which
     punkpeye/awesome-mcp-servers requires before it merges an entry. Anthropic's plugin
     directory refuses this plugin for now: its validator blocks a local (stdio) MCP
     server, files outside its allowed list (CLAUDE.md) and package.json fields such as
     mcpName from any organization that is not Verified. Listing there needs either a
     Verified organization or a plugin folder of its own with a remote server.

## Open

- **44i-2h-2.** A TikTok draft carries no caption (the inbox upload takes none; the
  person types it in the app). Direct posting (`video.publish`) is left out on purpose:
  it needs TikTok's audit, and drafts keep the person's last look before anything is
  public.
- **44i-2h-3.** A TikTok sign-in lasts 180 days from `tiktok-login`; `setup` says when
  it fails but not that the end is near.
- **S-8 (2026-11-29): the release lists itself.** `release.yml`'s last job calls
  `registry.yml` (now `workflow_call` as well as by hand) after the release job, with
  only `contents: read` and `id-token: write`; the mcpName check asks npm up to ten
  times, fifteen seconds apart, because npm's read side lags a fresh publish.
  repotest (g) holds it and catches six broken copies. Shipped when the first release
  through it (0.1.3) shows in the registry: `curl -s
  'https://registry.modelcontextprotocol.io/v0/servers?search=io.github.jstevoh/sendreel'`.
- **S-9 (2026-11-29): actions pinned to commits.** Every `uses:` in the three
  workflows is a full commit SHA with its release as a comment (checkout and
  setup-node at v4.4.0, the same commits their `v4` tags named; cosign-installer
  v4.1.2 already was); `.github/dependabot.yml` updates them weekly as one grouped PR,
  which needs a merge like any other. repotest (h) refuses a tag, a branch, a short
  SHA or a SHA without its release, shown on four planted lines.

- **44i-2b-5.** The checks still poll some state with a deadline (`until(..., ms)`: the
  stalled chunk, an upload's status, a caption's arrival, a Vimeo job). None waits on an
  exit, but each is a clock a loaded runner could outlast; each could wait on the
  stand-in's own sign instead, as the second drain now does.
- **44i-2a-2.** The Windows drain's output has nowhere to go (Task Scheduler takes no
  redirect without a shell); `upload_status` is the record there.
- **44i-2b-3.** A film with several pieces credits one `{music}`; an album film needs a
  credits line of its own, or a list form of `music`.
- **44i-2c-1.** reelreader's `best.mp4` is landscape, so it is refused as a Short; a
  9:16 cut belongs in reelreader.
- **44i-2c-3.** AVI and other kinds are not read, so a Short in one is refused ("export
  it as MP4"), and its chapters are not held to its length.
- **44i-2d-2.** Retention by audience (`audienceType`) and by day are in the API and not
  asked for yet.
- **44i-2e-1.** Approving or rejecting a held comment (`comments.setModerationStatus`)
  is not built; pinning and hearting are not in the API.
- **44i-2g-2.** Replacing a film on Vimeo (`POST /videos/{id}/versions`): not built.
- **44i-2g-3.** Sidecar cards and queued uploads for Vimeo: not built.
- **S-4. Native Windows in CI.** The tests build fake `PATH` bins with `:`; the
  scheduler plans for Windows are checked as printed commands on Linux and macOS only.
- **S-5. One-click sign-in.** Each user makes their own Google project today. A shared,
  Google-verified client would remove that step but share one 10,000-unit quota and
  needs Google's review; only if users ask.
- **S-6. The old label on the owner's Mac.** A Mac that installed the drain from the
  ChromaGlass copy has `art.chromaglass.youtube-drain`; `uninstall-agent` from that copy,
  then `install-agent` from the package.

- **S-10. The server's own icon.** MCP 2025-11-25 lets `initialize` answer with
  `serverInfo.icons`; clients that show it would then show sendreel's icon in any
  client, not only in the channels that carry a manifest. Needs an https address or a
  data URI and a scenario line.

## Tried and failed

- Fetching developers.tiktok.com from a cloud session: the egress proxy refuses the
  host, and the pages draw themselves with script anyway. Read them in a browser on the
  owner's Mac instead (2026-11-29).

- Fetching developer.vimeo.com's pages: an empty JavaScript shell. Vimeo's OpenAPI file
  (raw.githubusercontent.com/vimeo/openapi/master/api.yaml) and `npm pack @vimeo/vimeo`
  are what the Vimeo code was checked against.

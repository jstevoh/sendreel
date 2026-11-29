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
     this: 0.1.2 (0.1.1 went out before the merge, without it). Then run `registry` after every release.
   - S-2b: the community lists and Anthropic's directories (the owner said yes to all,
     2026-11-29). Glama already indexes the repository; README carries its badge, which
     punkpeye/awesome-mcp-servers requires before it merges an entry. Anthropic's plugin
     directory refuses this plugin for now: its validator blocks a local (stdio) MCP
     server, files outside its allowed list (CLAUDE.md) and package.json fields such as
     mcpName from any organization that is not Verified. Listing there needs either a
     Verified organization or a plugin folder of its own with a remote server.
4. **S-3. An icon** for the plugins and the Desktop extension (the validators warn
   without one).

## Open

- **44i-2h-2.** A TikTok draft carries no caption (the inbox upload takes none; the
  person types it in the app). Direct posting (`video.publish`) is left out on purpose:
  it needs TikTok's audit, and drafts keep the person's last look before anything is
  public.
- **44i-2h-3.** A TikTok sign-in lasts 180 days from `tiktok-login`; `setup` says when
  it fails but not that the end is near.

- **S-7. The checks' fixed waits.** The control copy failed `settingsKeys` on Node 20 in
  CI (three seconds was too short on a loaded two-core runner); the waits for a server
  that must stop are now fifteen seconds (0.1.1). The other fixed waits (44i-2b-4) are the
  same kind of risk: they should wait on an exit, not a clock. Every command the checks wait on to end
  (`setup`, the logins) had eight seconds, which failed the control on Node 22 in CI
  twice once the TikTok scenario added its load; they now wait up to `CLI_WAIT_MS`
  (thirty seconds, test/ports.mjs) on the exit.
- **44i-2a-2.** The Windows drain's output has nowhere to go (Task Scheduler takes no
  redirect without a shell); `upload_status` is the record there.
- **44i-2b-3.** A film with several pieces credits one `{music}`; an album film needs a
  credits line of its own, or a list form of `music`.
- **44i-2b-4.** The fixed timeouts in the `loopback`, `setup` and `settingsKeys` lines
  wait a set time rather than on an exit.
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

## Tried and failed

- Fetching developers.tiktok.com from a cloud session: the egress proxy refuses the
  host, and the pages draw themselves with script anyway. Read them in a browser on the
  owner's Mac instead (2026-11-29).

- Fetching developer.vimeo.com's pages: an empty JavaScript shell. Vimeo's OpenAPI file
  (raw.githubusercontent.com/vimeo/openapi/master/api.yaml) and `npm pack @vimeo/vimeo`
  are what the Vimeo code was checked against.

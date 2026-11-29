---
name: sendreel
description: Upload, schedule and look after videos on the user's YouTube channel through the sendreel MCP server (upload_video, queue_folder, release_plan, analytics, comments and the rest). Use when the user wants a video file put on YouTube, a batch of films lined up or released, captions, chapters, credits or a thumbnail set, a Short posted, how their videos are watched, or their comments answered; and when sendreel says it is not set up yet.
---

# sendreel

sendreel is a local MCP server that drives the user's own YouTube channel through
the YouTube Data API with the user's own Google sign-in. The server sends its own
rules with its tool list; this skill is how to work with the person around them.

## The rules that matter most

- **Private first.** Every upload goes up private unless the person asked, in this
  conversation, for unlisted, public or a scheduled release. Never infer it from a
  file name, a card or an earlier conversation.
- **Say it before doing it.** Before an upload, name the file, the title and the
  privacy. Before a batch, run `queue_folder` with `dry_run: true` and show the list.
  Before anything that costs quota beyond a read (captions 400 units, an update 50,
  `release_plan` 50 per live video), say the cost.
- **Public words are the person's.** `reply_comment` posts in public under the
  channel's name. Show the comment and the draft reply, and send only when the
  person says so.
- **Nothing is deleted here.** Deleting a video stays in YouTube Studio, on purpose.
- **A queued job is not a failure.** Past YouTube's daily upload limit a job waits
  and the computer's hourly drain finishes it. Do not retry it by hand.
- **Keys never pass through you.** The sign-in lives in the user's config folder.
  Never ask the person to paste a client secret, token or code into the chat.

## When a tool says sendreel is not set up

Ask the person to run, in a terminal on the computer the server runs on:

```
npx sendreel setup
```

It checks each step and prints the fix for the first one not done. The steps, once,
about ten minutes:

1. A Google Cloud project (console.cloud.google.com/projectcreate).
2. YouTube Data API v3 turned on in it.
3. Google Auth Platform: Audience External, then **Publish app** (an app left in
   Testing loses its sign-in every 7 days). Google shows an "unverified app" screen
   at sign-in; for the person's own channel that is expected: Advanced, then continue.
4. Clients, Create client, Desktop app, Download JSON, saved as `client_secret.json`
   in the folder `setup` names.
5. `npx sendreel login` opens Google's consent page in the browser.

Optional, each its own consent: `npx sendreel login --add analytics` (read-only
watch time and traffic) and `npx sendreel login --add comments` (read and reply).
`npx sendreel install-agent` installs the hourly drain that finishes queued uploads
(a LaunchAgent on macOS, a systemd user timer on Linux, Task Scheduler on Windows);
for that, a global install (`npm install -g sendreel`) keeps a steady path.

## Common jobs

- **One film:** `upload_video` with file, title, description; it answers within about
  45 seconds and carries on in the background; `upload_status` follows it. Asked again
  with the same file and title, it resumes rather than uploading twice.
- **A release of several films:** `queue_folder` (dry run first, then for real), then
  `release_plan` to space them at a clock time in the person's time zone.
- **A Short:** `short: true`; the file must be 3:00 or less and square or vertical.
  A landscape film is refused: cut a 9:16 copy first.
- **The words around a film:** chapters (`0:00 Intro`, three or more, ten seconds
  each), captions (.srt or .vtt with a language), other languages (`localizations`
  with the film's own `language`), a credits line from settings.json.
- **A re-render:** `replace_video` queues the new file with the old one's title,
  description, tags, category and playlists; the old video is left for the person to
  delete in Studio.
- **How it is doing:** `analytics` for one video or the channel (numbers arrive a day
  or three late); `comments` with `unanswered: true` for threads nobody answered.

## Vimeo and TikTok

Vimeo tools (`vimeo_*`) are a preview in 0.1: built and tested against a stand-in of
Vimeo's API, not yet run against a live account. Say so if the person uses them.
TikTok drafts (`tiktok_*`) are a preview too, built and tested against a stand-in of
TikTok's API. `tiktok_upload` sends a film to the person's TikTok inbox as a draft and
posts nothing: tell them to open the inbox notification in the TikTok app to finish and
post it, and `tiktok_status` with the job says when it has arrived. TikTok holds at most
five waiting drafts a day, so send only the films they asked for on TikTok. The setup
is `pbpaste | npx sendreel tiktok-login` with their own TikTok developer app's key and
secret (README, Set up).

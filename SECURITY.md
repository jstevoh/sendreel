# Security policy

sendreel holds the keys to a person's channel, so a hole in it is a hole in their
channel. Thank you for looking.

## Reporting a vulnerability

Report it privately, never in a public issue:
**[Report a vulnerability](https://github.com/jstevoh/sendreel/security/advisories/new)**
(GitHub's private vulnerability reporting; only the maintainers see it).

Say what you found, the version (`npx sendreel --version`, the plugin's or extension's,
or the `sendreel@…` in your assistant's settings), and the steps that show it. Leave out any real key or token: a stand-in
one shows the problem as well. You will hear back within a week, and a fix for a real
problem goes out as a new release, credited to you unless you would rather not be.

## What counts

Anything that breaks one of the promises the project makes:

- **No key reaches the assistant or the log.** A refresh key, access key, client
  secret, Vimeo token, or a resumable upload address appearing in a tool
  reply, in the log, in `uploads.json`, in the manifest or in a scheduler file.
- **Keys stay yours.** The key folder or a key file readable by another user
  (they are written 0600 in a 0700 folder), or a key sent anywhere but the platform
  that issued it.
- **Private first.** An upload going up anything but private when the conversation
  did not ask for it, or any public write (a comment reply, a scheduled release)
  without the guard the server puts in front of it.
- **Nothing deleted.** Any path by which the server deletes a video, playlist,
  caption or comment.
- A file outside the one asked for being read or uploaded, or the sign-in's
  loopback page answering anything but the sign-in.

Not in scope: Google's or Vimeo's own services, a computer someone else
already controls, and a person choosing to make a video public.

## Supported versions

The latest release on npm (`npx sendreel` runs it). Fixes are not back-ported:
update with `npx sendreel@latest`, the plugin's update, or the newest `sendreel.mcpb`.

## What the project does to keep it so

The test suite (`npm test`) runs the server against a stand-in Google on loopback and
looks for every key, token and upload address it issued in every reply, the log and
the files the server writes; then it removes each safety rule from a copy of the
server and fails unless that rule's own check fails. Releases are published to npm by
GitHub's trusted publishing with provenance, so no npm token exists to steal.

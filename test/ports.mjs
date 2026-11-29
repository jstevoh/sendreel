// The port the stand-in services listen on: the check's own number, or the
// one the named variable gives (YOUTUBE_PORT), so two runs on one machine can
// be kept apart. Each mutant copy listens on the next port up, so a run uses
// a block of about two hundred from there.
export function port(base, name, env = process.env) {
  if (name && env[name]) return Number(env[name]);
  return base;
}

// How long a command that ends by itself (`setup`, `vimeo-login`, `tiktok-login`, ...) is given
// to end. It waits on the exit, so a correct run costs only its own time; the bound is only for a
// mutant that hangs. Eight seconds was too few for `setup` on a two-core CI runner with eight
// scenarios beside it (Node 22, 2026-11-29: the unchanged copy was killed before it printed,
// first in the TikTok scenario, then in the YouTube one), so every such wait is this one figure.
export const CLI_WAIT_MS = 30_000;

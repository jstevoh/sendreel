// The port the stand-in services listen on: the check's own number, or the
// one the named variable gives (YOUTUBE_PORT), so two runs on one machine can
// be kept apart. Each mutant copy listens on the next port up, so a run uses
// a block of about two hundred from there.
export function port(base, name, env = process.env) {
  if (name && env[name]) return Number(env[name]);
  return base;
}

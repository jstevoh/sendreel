/**
 * TikTok drafts, beside YouTube and Vimeo (PLAN 44i-2h).
 *
 * What was asked. The owner wants the same films on TikTok (2026-11-28:
 * YouTube, Vimeo and TikTok drafts), and "drafts" is the whole of it: a film
 * sent from here lands in the owner's TikTok inbox as a draft, and the owner
 * finishes it on the phone (sound, caption, who can see it) and posts it there.
 * Nothing this server does makes anything public on TikTok, and it cannot: it
 * never asks for the scope that posts (`video.publish`), so the sign-in it
 * keeps could not post even if a later change tried. That is the guard, and the
 * check holds it from both ends: the consent page is asked for
 * `user.info.basic,video.upload` and nothing more, and the only upload call the
 * stand-in ever sees is the inbox one.
 *
 * Where every endpoint was read. TikTok for Developers' own pages, read in a
 * browser 2026-11-29 (they draw themselves with script, so a plain fetch is
 * empty), and the stand-in in `test/youtubeTikTok.mjs` answers as they say:
 *  - the sign-in is Login Kit for Desktop: `https://www.tiktok.com/v2/auth/authorize/`
 *    with `client_key`, a comma-separated `scope`, `response_type=code`, a
 *    `redirect_uri` on localhost or 127.0.0.1 with a port (the app may register
 *    `http://127.0.0.1:*\/callback/`, a wildcard port, which is what this uses),
 *    `state`, and PKCE that is required for desktop and, unlike Google's, takes
 *    the challenge as the HEX of SHA-256 of the verifier (not base64url; the page
 *    says so twice). The answer comes back with `code`, `scopes` and `state`;
 *  - `POST https://open.tiktokapis.com/v2/oauth/token/` (form) trades the code,
 *    with the client key and secret and the verifier, for an access token that
 *    lasts two hours and a refresh token that lasts 180 days. Refresh tokens
 *    ROTATE: every refresh answers a new one and the old one stops working, so
 *    the new one is saved every time or the next refresh fails for good;
 *  - `POST /v2/oauth/revoke/` (form: key, secret, token) disconnects the app;
 *  - `GET /v2/user/info/?fields=...` names the account (`user.info.basic`);
 *  - an upload is `POST /v2/post/publish/inbox/video/init/` (`video.upload`; six a
 *    minute per user) with `source_info: { source: FILE_UPLOAD, video_size,
 *    chunk_size, total_chunk_count }`, answered with a `publish_id` and an
 *    `upload_url` on TikTok's upload host that lasts one hour. Every API answer
 *    carries `error.code`, and anything but `ok` is a refusal;
 *  - the bytes go to that URL by PUT, in order, with `Content-Range: bytes
 *    a-b/total` and the film's type (video/mp4, video/quicktime or video/webm;
 *    no Authorization header in TikTok's own examples, and none is sent: the
 *    URL is its own permission). The chunk rules are strict: total_chunk_count
 *    is the size divided by the chunk size, rounded DOWN; every chunk is 5 MB to
 *    64 MB except the last, which carries the remainder (up to 128 MB); a film
 *    under 5 MB goes whole; at most 1,000 chunks. 206 means more is wanted, 201
 *    that all of it is in, 416 that the range is not where TikTok is (with its
 *    count in the answer's Content-Range), 403 that the hour has passed, 404 that
 *    it never was;
 *  - `POST /v2/post/publish/status/fetch/` says where a draft is:
 *    PROCESSING_UPLOAD, SEND_TO_USER_INBOX (waiting for the owner on the phone),
 *    PUBLISH_COMPLETE (the owner posted from it) or FAILED with a reason;
 *  - at most five drafts may wait unposted in any 24 hours
 *    (`spam_risk_too_many_pending_share`), so a second copy of the same film is
 *    refused here unless asked for, as on Vimeo.
 *
 * Each person makes a TikTok developer app of their own, as each makes a Google
 * project: Login Kit and the Content Posting API (upload) on it, and the
 * redirect above. An app TikTok has not reviewed works in its sandbox for the
 * accounts added there as target users (up to ten, the owner's own), which is
 * all a person's own server needs; TikTok's review matters only for posting
 * straight to public, which this never does.
 *
 * The client key and secret arrive on standard input with `tiktok-login`, or
 * sit in `client.json` in the folder; neither is ever printed. The folder sits
 * beside YouTube's (`~/.config/sendreel/tiktok`, or `SENDREEL_TIKTOK_DIR`).
 */
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { env } from './settings.js';

/* All this server ever asks TikTok for. Never video.publish (the header says why). */
export const TIKTOK_SCOPES = ['user.info.basic', 'video.upload'];
export const TIKTOK_KINDS = { '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm' };
const MB = 1024 * 1024;
/* TikTok writes "5 MB" and "64 MB" without saying which megabyte, so the floor is the larger
   reading (5 MiB) and the ceiling the smaller (64,000,000 bytes): every chunk is then inside both. */
const MIN_CHUNK = 5 * MB;
const MAX_CHUNK = 64_000_000;
const MAX_SIZE = 4 * 1024 ** 3;
const APP_PAGE = 'https://developers.tiktok.com/apps';
const REDIRECT_PATH = '/callback/';

export const tiktokDir = (youtubeDir) => env('TIKTOK_DIR') ?? join(dirname(youtubeDir), 'tiktok');

/* Where TikTok is. The check's stand-in may replace it on this machine's loopback alone: the override
   is sent the client secret and the owner's tokens. */
export function tiktokBase() {
  const o = env('TIKTOK');
  if (!o) return { auth: 'https://www.tiktok.com/v2/auth/authorize/', api: 'https://open.tiktokapis.com' };
  const u = new URL(o);
  if (u.protocol !== 'http:' || u.hostname !== '127.0.0.1') throw new Error(`The TIKTOK override may only name a stand-in on http://127.0.0.1, not ${u.origin}`);
  const b = o.replace(/\/$/, '');
  return { auth: `${b}/auth`, api: b };
}

/* The upload URL is a permission of its own and the film goes wherever it points, so it must be
   TikTok's: https on a host under tiktokapis.com (open-upload.tiktokapis.com, upload.us.tiktokapis.com
   in TikTok's examples), or, under the check, the stand-in's own origin and nothing else. */
export function uploadUrlOk(link, api) {
  try {
    const u = new URL(link);
    if (!api.startsWith('https:')) return u.origin === new URL(api).origin;
    return u.protocol === 'https:' && !u.username && !u.password && u.hostname.endsWith('.tiktokapis.com');
  } catch { return false; }
}

/* TikTok's chunk rules (the header). `want` is the chunk size asked for, held inside 5 MiB..64 MB. */
export function chunkPlan(size, want = 10 * MB) {
  if (size < MIN_CHUNK) return { chunk: size, count: 1 };
  const chunk = Math.min(Math.max(want, MIN_CHUNK), MAX_CHUNK);
  return { chunk, count: Math.max(1, Math.floor(size / chunk)) };
}
const pieceOf = (job, i) => { const start = i * job.chunk; return { start, end: i === job.count - 1 ? job.size - 1 : start + job.chunk - 1 }; };

/*
  deps: { youtubeDir, run (how to call this server, for the words), uploadable (the server's file guard), log }.
  One per server process; `running` is its uploads in flight.
*/
export function makeTikTok({ youtubeDir, run, uploadable, log }) {
  const DIR = tiktokDir(youtubeDir);
  const CLIENT = join(DIR, 'client.json');
  const TOKEN = join(DIR, 'token.json');
  const JOBS = join(DIR, 'uploads.json');
  const B = tiktokBase();
  const CHUNK = Number(env('TIKTOK_CHUNK') ?? 10 * MB);
  const WAIT_MS = Number(env('WAIT_MS') ?? 45_000);
  const BACKOFF_MS = Number(env('BACKOFF_MS') ?? 1_000);
  const PUT_MS = Number(env('PUT_MS') ?? 120_000);
  /* Six inits a minute per user: a 429 waits this long (at most twice), never more, so a call still answers. */
  const RATE_MS = Number(env('TIKTOK_RATE_MS') ?? 20_000);
  const TRIES = 8;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const running = new Map();
  const OFF = `TikTok is not signed in. In a terminal: ${run} tiktok-login (it says what to make on ${APP_PAGE} first).`;

  function writePrivate(file, text) {
    mkdirSync(DIR, { recursive: true, mode: 0o700 });
    chmodSync(DIR, 0o700);
    const tmp = `${file}.${process.pid}.tmp`;
    writeFileSync(tmp, text, { mode: 0o600 });
    chmodSync(tmp, 0o600);
    renameSync(tmp, file);
  }
  const readJson = (file, what) => {
    if (!existsSync(file)) return null;
    try { return JSON.parse(readFileSync(file, 'utf8')); } catch { throw new Error(`${file} is not valid JSON: ${what}.`); }
  };
  const client = () => {
    const c = readJson(CLIENT, `save it again with ${run} tiktok-login`);
    if (!c?.client_key || !c?.client_secret) throw new Error(`No TikTok app yet. ${howTo()}`);
    return c;
  };
  let token = null;
  const loadToken = () => (token ??= readJson(TOKEN, `run ${run} tiktok-login again`));
  const scopesOf = (t) => (Array.isArray(t?.scope) ? t.scope : String(t?.scope ?? '').split(',').map((s) => s.trim()).filter(Boolean));

  function howTo() {
    return `On ${APP_PAGE}: make an app (Sandbox is enough), add Login Kit with the redirect URI http://127.0.0.1:*${REDIRECT_PATH} (Desktop) and the Content Posting API with Upload, add your own TikTok account as a sandbox target user, then copy the Client key and Client secret onto two lines and run: pbpaste | ${run} tiktok-login`;
  }

  async function form(path, fields) {
    const r = await fetch(B.api + path, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'cache-control': 'no-cache' }, body: new URLSearchParams(fields) });
    return { r, j: await r.json().catch(() => ({})) };
  }
  const keep = (j, prev = {}) => ({
    ...prev, access_token: j.access_token, expires_at: Date.now() + (j.expires_in ?? 7200) * 1000,
    // Rotated on every refresh: the old one is dead the moment this one is issued.
    refresh_token: j.refresh_token ?? prev.refresh_token, refresh_expires_at: Date.now() + (j.refresh_expires_in ?? 180 * 86400) * 1000,
    open_id: j.open_id ?? prev.open_id, scope: j.scope ? scopesOf(j) : prev.scope,
  });

  async function access(force = false) {
    const t = loadToken();
    if (!t?.refresh_token) throw new Error(OFF);
    if (!force && t.access_token && t.expires_at - 60_000 > Date.now()) return t.access_token;
    const c = client();
    const { r, j } = await form('/v2/oauth/token/', { client_key: c.client_key, client_secret: c.client_secret, grant_type: 'refresh_token', refresh_token: t.refresh_token });
    if (!r.ok || !j.access_token) throw new Error(`TikTok would not renew the sign-in (${j.error ?? r.status}): run ${run} tiktok-login again. A sign-in lasts 180 days.`);
    token = keep(j, t);
    writePrivate(TOKEN, JSON.stringify(token, null, 2));
    return token.access_token;
  }

  function need(scope) {
    const t = loadToken();
    if (!t?.refresh_token) throw new Error(OFF);
    if (!scopesOf(t).includes(scope)) throw new Error(`The TikTok sign-in has no ${scope}: the box was unticked on TikTok's page, or the app lacks ${scope === 'video.upload' ? 'the Content Posting API' : 'Login Kit'}. Run ${run} tiktok-login again and leave it ticked.`);
  }

  const HINT = {
    spam_risk_too_many_pending_share: 'TikTok holds at most five unposted drafts in 24 hours: post or delete the ones waiting in the TikTok app\'s inbox, or try tomorrow.',
    spam_risk_user_banned_from_posting: 'TikTok has stopped this account from posting.',
    scope_not_authorized: `the sign-in lacks video.upload: run ${run} tiktok-login again and leave it ticked.`,
    access_token_invalid: `TikTok no longer takes the sign-in: run ${run} tiktok-login again.`,
    rate_limit_exceeded: 'TikTok says too many requests (six uploads a minute), still after waiting: try again in a minute.',
  };
  async function ask(path, { body, query, retried = false } = {}) {
    const url = new URL(B.api + path);
    for (const [k, v] of Object.entries(query ?? {})) url.searchParams.set(k, String(v));
    for (let attempt = 0; ; attempt++) {
      const r = await fetch(url, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${await access(retried)}`, ...(body ? { 'content-type': 'application/json; charset=UTF-8' } : {}) }, body: body ? JSON.stringify(body) : undefined });
      const j = await r.json().catch(() => ({}));
      const code = j?.error?.code ?? (r.ok ? 'ok' : String(r.status));
      if (code === 'rate_limit_exceeded' && attempt < 2) { await sleep(RATE_MS); continue; }
      // An access key TikTok stopped taking before its two hours: renewed once, then asked again.
      if (code === 'access_token_invalid' && !retried) return ask(path, { body, query, retried: true });
      if (code !== 'ok') throw new Error(`TikTok refused (${code}): ${HINT[code] ?? j?.error?.message ?? ''}`.trim());
      return j.data ?? {};
    }
  }

  // ── Drafts ───────────────────────────────────────────────────────────

  const readJobs = () => { try { return JSON.parse(readFileSync(JOBS, 'utf8')).jobs ?? []; } catch { return []; } };
  const saveJob = (job) => {
    const jobs = readJobs();
    const i = jobs.findIndex((j) => j.id === job.id);
    if (i < 0) jobs.push(job); else jobs[i] = job;
    writePrivate(JOBS, JSON.stringify({ jobs }, null, 2));
  };
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
  const busyElsewhere = (j) => j.pid && j.pid !== process.pid && alive(j.pid) && Date.now() - (j.beat ?? 0) < 120_000;
  /* The upload URL lasts an hour from its init; a job older than that is not resumed but begun again. */
  const fresh = (j) => Date.now() - Date.parse(j.created) < 55 * 60_000;

  const INBOX = 'In the TikTok app on the phone: the inbox has a notification for it; open it to finish the draft (sound, caption, who can see it) and post it there.';
  function view(j) {
    const pct = j.size ? Math.floor((100 * (j.sent ?? 0)) / j.size) : 0;
    const state = j.state === 'uploading' && !running.has(j.id) && !busyElsewhere(j) ? 'stopped (ask tiktok_upload again with the same file to resume)' : j.state;
    return {
      job: j.id, state, file: j.file, sent: `${pct}%`,
      ...(j.tiktok ? { tiktok: j.tiktok } : {}), ...(j.error ? { error: j.error } : {}),
      ...(j.state === 'done' ? { next: `TikTok processes it for a minute, then sends it to the owner's inbox as a draft: tiktok_status with this job says when. ${INBOX}` } : {}),
      ...(j.state === 'uploading' ? { next: 'Still going: tiktok_status says how far.' } : {}),
    };
  }

  async function send(job, onProgress) {
    const fh = await open(job.file, 'r');
    try {
      let fails = 0;
      const failed = async (why) => {
        if (++fails > TRIES) throw new Error(`The upload stopped after ${TRIES} tries (${why}); ask tiktok_upload again with the same file to resume within the hour.`);
        await sleep(BACKOFF_MS * 2 ** Math.min(fails - 1, 5));
      };
      let i = Math.floor((job.sent ?? 0) / job.chunk);
      while (i < job.count) {
        const { start, end } = pieceOf(job, i);
        const buf = Buffer.alloc(end - start + 1);
        await fh.read(buf, 0, buf.length, start);
        let r = null;
        try { r = await fetch(job.uploadUrl, { method: 'PUT', headers: { 'content-type': job.mime, 'content-range': `bytes ${start}-${end}/${job.size}` }, body: buf, signal: AbortSignal.timeout(PUT_MS) }); } catch { /* a drop: send the piece again; a 416 then says where TikTok is */ }
        if (r) await r.arrayBuffer().catch(() => {});
        if (r && (r.status === 206 || r.status === 201)) {
          i++; fails = 0;
          Object.assign(job, { sent: end + 1, beat: Date.now(), pid: process.pid });
          saveJob(job);
          onProgress?.(end + 1, job.size);
          if (r.status === 201) break;
          continue;
        }
        /* Out of step: TikTok says in Content-Range how much it holds (bytes 0-<last>/<total>), and
           the next piece starts there. A piece the drop above took whole is not sent twice. */
        if (r && r.status === 416) {
          const m = /bytes\s+0-(\d+)\/(\d+)/.exec(r.headers.get('content-range') ?? '');
          const have = m ? Number(m[1]) + 1 : 0;
          if (have % job.chunk !== 0 && have !== job.size) throw new Error(`TikTok holds ${have} bytes, which is not where a piece ends; ask tiktok_upload again with again: true to start over.`);
          i = have >= job.size ? job.count : have / job.chunk;
          Object.assign(job, { sent: have }); saveJob(job);
          await failed('TikTok was further on');
          continue;
        }
        if (r && (r.status === 403 || r.status === 404)) throw Object.assign(new Error('TikTok\'s upload link has lapsed (it lasts an hour). Ask tiktok_upload again with the same file to start a fresh draft.'), { expired: true });
        if (r && r.status >= 400 && r.status < 500) throw new Error(`TikTok's upload server refused a piece (${r.status}).`);
        await failed(r ? `TikTok answered ${r.status}` : 'the connection dropped');
      }
      if (i < job.count) throw new Error('TikTok said the film was complete before every piece was sent.');
      Object.assign(job, { sent: job.size, state: 'done', finished: new Date().toISOString() });
      delete job.error;
    } catch (e) {
      job.state = e.expired ? 'expired' : 'uploading';
      job.error = String(e?.message ?? e);
      log(`tiktok ${job.id}: ${job.error}`);
    } finally {
      await fh.close();
      saveJob(job);
    }
    return job;
  }

  async function upload(a, onProgress) {
    need('video.upload');
    const { path, type } = uploadable(a.file, TIKTOK_KINDS, 'A TikTok video');
    const st = statSync(path);
    if (!st.size) throw new Error(`${path} is empty.`);
    if (st.size > MAX_SIZE) throw new Error(`${path} is over TikTok's 4 GB.`);
    const same = (j) => j.file === path && j.size === st.size && j.mtimeMs === st.mtimeMs;
    const jobs = readJobs();
    const done = jobs.find((j) => same(j) && j.state === 'done');
    if (done && !a.again) throw new Error(`${path} is already a TikTok draft (job ${done.job ?? done.id}, sent ${done.finished}). TikTok holds at most five waiting drafts a day, so pass again: true only when the owner wants a second one.`);
    let job = a.again ? null : jobs.find((j) => same(j) && j.state === 'uploading' && fresh(j));
    if (job && busyElsewhere(job)) throw new Error(`${path} is uploading in another session (${view(job).sent}); tiktok_status says how far.`);
    if (!job) {
      const { chunk, count } = chunkPlan(st.size, CHUNK);
      const d = await ask('/v2/post/publish/inbox/video/init/', { body: { source_info: { source: 'FILE_UPLOAD', video_size: st.size, chunk_size: chunk, total_chunk_count: count } } });
      if (!d.publish_id || !d.upload_url) throw new Error('TikTok did not hand back an upload link; nothing was sent.');
      if (!uploadUrlOk(d.upload_url, B.api)) throw new Error(`TikTok's answer named an upload link that is not TikTok's (${new URL(d.upload_url).origin}); nothing was sent.`);
      job = { id: `t${Date.now().toString(36)}`, file: path, size: st.size, mtimeMs: st.mtimeMs, mime: type, chunk, count, publishId: d.publish_id, uploadUrl: d.upload_url, sent: 0, state: 'uploading', created: new Date().toISOString() };
      saveJob(job);
    }
    delete job.error;
    const p = running.get(job.id) ?? send(job, onProgress).finally(() => running.delete(job.id));
    running.set(job.id, p);
    const out = await Promise.race([p, sleep(WAIT_MS).then(() => null)]);
    if (out && out.state !== 'done') throw new Error(out.error ?? `The upload is ${out.state}.`);
    return view(out ?? job);
  }

  const STATUS = {
    PROCESSING_UPLOAD: 'TikTok is still taking in or processing the film.',
    SEND_TO_USER_INBOX: `Waiting for the owner. ${INBOX}`,
    PUBLISH_COMPLETE: 'The owner has posted from this draft in the TikTok app.',
    FAILED: 'TikTok could not take the film.',
  };
  async function status(a) {
    const jobs = readJobs();
    if (!a.job) {
      const shown = jobs.filter((j, i) => j.state !== 'done' || i >= jobs.length - 10);
      return shown.length ? shown.map(view) : 'No TikTok drafts yet.';
    }
    const job = jobs.find((j) => j.id === a.job);
    if (!job) throw new Error(`No TikTok job ${a.job} on this computer: tiktok_status without a job lists them.`);
    if (job.state !== 'done') return view(job);
    need('video.upload');
    const d = await ask('/v2/post/publish/status/fetch/', { body: { publish_id: job.publishId } });
    job.tiktok = d.status;
    saveJob(job);
    return { ...view(job), says: STATUS[d.status] ?? d.status, ...(d.fail_reason ? { fail_reason: d.fail_reason } : {}) };
  }

  async function account() {
    need('user.info.basic');
    const d = await ask('/v2/user/info/', { query: { fields: 'open_id,display_name,avatar_url' } });
    const scopes = scopesOf(loadToken());
    return { name: d.user?.display_name, scopes, missing: TIKTOK_SCOPES.filter((s) => !scopes.includes(s)), drafts_only: 'Films go to the TikTok inbox as drafts; posting is done by the owner in the TikTok app.' };
  }

  async function call(name, a) {
    switch (name) {
      case 'tiktok_account': return account();
      case 'tiktok_upload': return upload(a);
      case 'tiktok_status': return status(a);
      default: throw new Error(`No such tool: ${name}`);
    }
  }

  // ── The sign-in ──────────────────────────────────────────────────────

  /* The app's key and secret, as pasted: two words (key, then secret) or the JSON client.json holds. */
  function parseClient(raw) {
    const t = String(raw ?? '').trim();
    let key, secret;
    try { const j = JSON.parse(t); key = j.client_key; secret = j.client_secret; } catch { [key, secret] = t.split(/\s+/); }
    if (!/^[A-Za-z0-9]{8,64}$/.test(key ?? '') || !/^[A-Za-z0-9_-]{16,128}$/.test(secret ?? '') || t.split(/\s+/).length > 2 && !t.startsWith('{')) {
      throw new Error('What arrived is not a TikTok Client key and Client secret (two lines of letters and digits, key first); nothing was saved.');
    }
    return { client_key: key, client_secret: secret };
  }

  /* `tiktok-login`: the key and secret from standard input (or client.json), then TikTok's consent page
     in the browser, answered on this machine's loopback. Neither key nor token is ever printed. */
  async function login(raw) {
    const c = raw !== undefined && String(raw).trim() ? parseClient(raw) : (() => { try { return client(); } catch { throw new Error(`No TikTok app yet. ${howTo()}`); } })();
    const verifier = randomBytes(48).toString('base64url');
    const challenge = createHash('sha256').update(verifier).digest('hex');
    const state = randomBytes(16).toString('base64url');
    const srv = createServer();
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    const redirect = `http://127.0.0.1:${srv.address().port}${REDIRECT_PATH}`;
    const url = new URL(B.auth);
    for (const [k, v] of Object.entries({ client_key: c.client_key, scope: TIKTOK_SCOPES.join(','), response_type: 'code', redirect_uri: redirect, state, code_challenge: challenge, code_challenge_method: 'S256' })) url.searchParams.set(k, v);
    log(`Sign in with the TikTok account the drafts should go to. The page should open by itself; if not, open:\n${url}`);
    if (!env('NO_BROWSER')) {
      const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open';
      spawn(cmd, [String(url)], { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
    }
    const code = await new Promise((res, rej) => {
      const timer = setTimeout(() => rej(new Error('No answer from TikTok in 5 minutes.')), 300_000);
      srv.on('request', (req, resp) => {
        const u = new URL(req.url, redirect);
        if (u.pathname !== REDIRECT_PATH || u.searchParams.get('state') !== state) { resp.writeHead(400, { 'content-type': 'text/plain' }).end('This is not the sign-in this window asked for.'); return; }
        clearTimeout(timer);
        const e = u.searchParams.get('error');
        if (e) { resp.writeHead(200, { 'content-type': 'text/plain' }).end(`TikTok said: ${e}. You can close this tab.`); rej(new Error(`TikTok said: ${e} ${u.searchParams.get('error_description') ?? ''}`.trim())); return; }
        resp.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end('<!doctype html><p style="font:16px system-ui;margin:3em">Signed in to TikTok. You can close this tab.</p>');
        res(u.searchParams.get('code'));
      });
    }).finally(() => srv.close());
    const { r, j } = await form('/v2/oauth/token/', { client_key: c.client_key, client_secret: c.client_secret, code, grant_type: 'authorization_code', redirect_uri: redirect, code_verifier: verifier });
    if (!r.ok || !j.access_token || !j.refresh_token) throw new Error(`TikTok would not finish the sign-in (${j.error ?? r.status}${j.error_description ? `: ${j.error_description}` : ''}); nothing was saved. Check the Client key and secret, and that the app's redirect URI is http://127.0.0.1:*${REDIRECT_PATH}`);
    // Kept only now that TikTok took them: a mistyped secret is never saved.
    writePrivate(CLIENT, JSON.stringify(c, null, 2));
    token = keep(j);
    writePrivate(TOKEN, JSON.stringify(token, null, 2));
    const missing = TIKTOK_SCOPES.filter((s) => !token.scope.includes(s));
    let name = '?';
    try { name = (await ask('/v2/user/info/', { query: { fields: 'open_id,display_name' } })).user?.display_name ?? '?'; } catch (e) { log(`tiktok: naming the account: ${e.message}`); }
    token.user = name;
    writePrivate(TOKEN, JSON.stringify(token, null, 2));
    if (missing.length) throw new Error(`Signed in to TikTok as ${name}, but without ${missing.join(', ')}: it was unticked on TikTok's page. Run tiktok-login again and leave it ticked.`);
    return `Signed in to TikTok as ${name}; kept in ${TOKEN}, readable by you alone. Films sent from here land in that account's inbox as drafts, to finish and post in the TikTok app.${raw ? ' Clear the clipboard now (on a Mac: pbcopy < /dev/null).' : ''}`;
  }

  async function logout() {
    const t = (() => { try { return loadToken(); } catch { return null; } })();
    if (!t) return 'TikTok was not signed in.';
    let revoked = false;
    try {
      const c = client();
      const { r, j } = await form('/v2/oauth/revoke/', { client_key: c.client_key, client_secret: c.client_secret, token: await access() });
      revoked = r.ok && !j.error;
    } catch (e) { log(`tiktok: revoking: ${e.message}`); }
    unlinkSync(TOKEN); token = null;
    return revoked ? 'Signed out of TikTok; the app is disconnected from the account and the sign-in forgotten.' : 'Forgotten here, but TikTok did not confirm the disconnect: remove the app in the TikTok app (Settings and privacy, Security and permissions, Apps and services).';
  }

  /* One line of `setup`: optional, so off is never a TODO; a saved sign-in TikTok refuses is. */
  async function setupLine() {
    const t = (() => { try { return loadToken(); } catch { return { broken: true }; } })();
    if (!t?.refresh_token) return { ok: true, what: 'TikTok drafts', detail: `optional, off: ${howTo()}` };
    try {
      await access(true);
      const missing = TIKTOK_SCOPES.filter((s) => !scopesOf(token).includes(s));
      return { ok: true, what: 'TikTok drafts', detail: `on as ${token.user ?? '?'}${missing.length ? `; the sign-in lacks ${missing.join(', ')}` : ''}` };
    } catch (e) { return { ok: false, what: 'TikTok drafts', fix: e.message }; }
  }

  return { call, login, logout, setupLine, running: () => [...running.values()] };
}

const str = { type: 'string' };
export const TIKTOK_TOOLS = [
  {
    name: 'tiktok_account',
    description: 'The TikTok account the saved sign-in sends drafts to (after tiktok-login): its name and which of the sign-in\'s scopes are missing.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'tiktok_upload',
    description: 'Send a film (.mp4, .mov or .webm, up to 10 minutes and 4 GB) to the owner\'s TikTok inbox as a DRAFT: nothing is posted; the owner finishes and posts it in the TikTok app. Answers within about 45 seconds; a long film answers "uploading" and carries on (tiktok_status). Asking again with the same file within the hour resumes; a film already sent is refused unless again: true (TikTok holds at most five waiting drafts a day).',
    inputSchema: {
      type: 'object', required: ['file'],
      properties: {
        file: { ...str, description: 'Full path to the video file on this computer.' },
        again: { type: 'boolean', description: 'Send a second draft of a film already sent.' },
      },
    },
  },
  {
    name: 'tiktok_status',
    description: 'With job: where that draft is at TikTok (processing, waiting in the owner\'s inbox, posted, or failed with the reason). Without: this computer\'s TikTok drafts, the unfinished ones and the last ten.',
    inputSchema: { type: 'object', properties: { job: str } },
  },
];

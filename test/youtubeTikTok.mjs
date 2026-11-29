/**
 * TikTok drafts, for `npm test` (PLAN 44i-2h). A module of test/youtube.mjs, as
 * youtubeVimeo.mjs is.
 *
 * The stand-in TikTok here answers as TikTok for Developers' own pages say (read in
 * a browser 2026-11-29: Login Kit for Desktop, the token, refresh and revoke pages,
 * the inbox upload, the media transfer guide, post status). Before the owner's app
 * exists nothing real can be sent, so this stand-in is the whole of what is measured
 * until then:
 *  - the consent page records what it was asked (`client_key`, a comma-separated
 *    `scope`, the loopback `redirect_uri`, `state`, the PKCE challenge) and answers on
 *    the redirect with `code`, `scopes` (what the person left ticked) and `state`;
 *  - the token endpoint takes the code only with the right key and secret, the same
 *    redirect, and a verifier whose SHA-256 in HEX is the challenge (TikTok's desktop
 *    rule; Google's base64url would fail here, as it does at TikTok); access tokens
 *    last two hours, and every refresh ROTATES the refresh token, the old one dead;
 *  - every API answer carries `error.code`; a token without `video.upload` is
 *    `scope_not_authorized`, a stale one `access_token_invalid`, and one 429
 *    `rate_limit_exceeded` when asked;
 *  - the inbox init holds the chunk rules exactly (count = size / chunk rounded down,
 *    5 MiB to 64 MB a chunk, the last up to 128 MB, a film under 5 MiB whole) and
 *    refuses `invalid_param` otherwise; it answers an `upload_url` on its own origin;
 *  - the upload URL takes PUTs in order with `Content-Range` and a video type, 206
 *    until the last, 201 then; a range not where it is answers 416 with its count in
 *    Content-Range; a dropped connection after the piece arrived keeps the piece, so a
 *    client that sends it again is told 416 and must read where TikTok is;
 *  - post status answers PROCESSING_UPLOAD, then SEND_TO_USER_INBOX;
 *  - a direct post (`/v2/post/publish/video/init/`) or creator info is counted, and
 *    is never asked for.
 */
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
const EXIT_WAIT_MS = 15_000;
/* How long a command that ends by itself (setup, tiktok-login, tiktok-logout) is given to end. It
   waits on the exit, so a correct run costs only its own time; the bound is for a mutant that hangs.
   Eight seconds was too few for `setup` on a two-core CI runner with eight scenarios beside it
   (Node 22, 2026-11-29: the unchanged copy printed nothing before it was killed). */
const CLI_WAIT_MS = 30_000;

const MiB = 1024 * 1024;
const CH = 5 * MiB;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await sleep(50); } return false; };
const sha = (b) => createHash('sha256').update(b).digest('hex');
const rnd = (p) => `${p}${randomBytes(12).toString('hex')}`;
const KEY = 'sbawstandin0key01';
const SECRET = `sec${randomBytes(12).toString('hex')}`;

function tiktokState() {
  return {
    asked: [], codes: new Map(), access: new Map(), refresh: new Map(), deadRefresh: 0, refreshes: 0,
    requests: 0, inits: [], direct: 0, uploads: new Map(), puts: [], s416: 0, faults: new Map(), held: false,
    rateNext: 0, rateAt: 0, retryAt: 0, pendingNext: 0, linkHost: null, revoked: [], revokeFails: 0, untick: false, statusLooks: new Map(),
  };
}

export async function tiktokRoutes(g, req, res, p, q, { body }) {
  const t = g.tt ??= tiktokState();
  t.requests++;
  const send = (status, obj, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json', ...headers }); res.end(JSON.stringify(obj)); };
  const api = (status, code, data = {}, message = '') => send(status, { data, error: { code, message, log_id: 'standin' } });
  const formBody = async () => new URLSearchParams((await body(req)).toString());
  const M = req.method;

  // The consent page, as a person who signs in and presses Authorize.
  if (p === '/auth' && M === 'GET') {
    const a = Object.fromEntries(q);
    t.asked.push(a);
    const code = rnd('code');
    t.codes.set(code, a);
    const granted = a.scope.split(',').filter((s) => !(t.untick && s === 'video.upload'));
    const back = new URL(a.redirect_uri);
    for (const [k, v] of Object.entries({ code, scopes: granted.join(','), state: a.state })) back.searchParams.set(k, v);
    a.granted = granted;
    return res.writeHead(302, { location: String(back) }).end();
  }
  if (p === '/v2/oauth/token/' && M === 'POST') {
    const f = await formBody();
    if (f.get('client_key') !== KEY || f.get('client_secret') !== SECRET) return send(401, { error: 'invalid_client', error_description: 'Client key or secret is incorrect.', log_id: 'x' });
    const issue = (scope) => {
      const at = rnd('act.'); const rt = rnd('rft.');
      t.access.set(at, { scope, until: Date.now() + 7200_000 }); t.refresh.set(rt, scope);
      g.secrets?.add(at); g.secrets?.add(rt);
      return { access_token: at, expires_in: 7200, refresh_token: rt, refresh_expires_in: 15552000, open_id: 'open-standin', scope: scope.join(','), token_type: 'Bearer' };
    };
    if (f.get('grant_type') === 'authorization_code') {
      const a = t.codes.get(f.get('code'));
      t.codes.delete(f.get('code'));
      if (!a) return send(400, { error: 'invalid_grant', error_description: 'Authorization code is expired.', log_id: 'x' });
      if (f.get('redirect_uri') !== a.redirect_uri) return send(400, { error: 'invalid_request', error_description: 'Redirect_uri is not matched with the uri when requesting code.', log_id: 'x' });
      t.pkceOk = a.code_challenge_method === 'S256' && sha(f.get('code_verifier') ?? '') === a.code_challenge;
      if (!t.pkceOk) return send(400, { error: 'invalid_request', error_description: 'Code verifier or code challenge is invalid.', log_id: 'x' });
      return send(200, issue(a.granted));
    }
    if (f.get('grant_type') === 'refresh_token') {
      const scope = t.refresh.get(f.get('refresh_token'));
      if (!scope) { t.deadRefresh++; return send(400, { error: 'invalid_grant', error_description: 'Refresh token is invalid or expired.', log_id: 'x' }); }
      t.refresh.delete(f.get('refresh_token')); // rotated: the one sent is dead now
      t.refreshes++;
      return send(200, issue(scope));
    }
    return send(400, { error: 'unsupported_grant_type', log_id: 'x' });
  }
  if (p === '/v2/oauth/revoke/' && M === 'POST') {
    const f = await formBody();
    if (t.revokeFails > 0) { t.revokeFails--; return send(500, { error: 'internal_error', log_id: 'x' }); }
    if (f.get('client_key') !== KEY || f.get('client_secret') !== SECRET || !t.access.has(f.get('token'))) return send(400, { error: 'invalid_request', log_id: 'x' });
    t.access.delete(f.get('token'));
    t.revoked.push(f.get('token'));
    return send(200, {});
  }

  // The upload URL: no Authorization (TikTok's examples send none); its own id and token are the permission.
  const up = /^\/upload\/(\w+)$/.exec(p);
  if (up) {
    const raw = await body(req);
    const u = t.uploads.get(up[1]);
    t.puts.push({ auth: Boolean(req.headers.authorization), range: req.headers['content-range'], n: raw.length });
    if (!u || q.get('upload_token') !== u.token) return res.writeHead(404).end();
    if (M !== 'PUT') return res.writeHead(405).end();
    if (!['video/mp4', 'video/quicktime', 'video/webm'].includes(req.headers['content-type'])) return res.writeHead(400).end();
    const m = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(req.headers['content-range'] ?? '');
    if (!m || Number(m[3]) !== u.size || Number(m[2]) - Number(m[1]) + 1 !== raw.length) return res.writeHead(400).end();
    const start = Number(m[1]);
    const have = u.have.length;
    if (start !== have) { t.s416++; return res.writeHead(416, { 'content-range': have ? `bytes 0-${have - 1}/${u.size}` : `bytes */${u.size}` }).end(); }
    const i = Math.round(start / u.chunk);
    const want = i === u.count - 1 ? u.size - (u.count - 1) * u.chunk : u.chunk;
    if (start !== i * u.chunk || raw.length !== want) return res.writeHead(400).end();
    const f = t.faults.get(`any:${t.puts.length}`); // faults are set by the run's count of PUTs
    if (f === '503') return res.writeHead(503).end();
    u.have = Buffer.concat([u.have, raw]);
    const last = u.have.length === u.size;
    if (last) u.complete = true;
    if (f === 'drop') { req.socket.destroy(); return; } // the piece arrived; the answer never does
    if (f === 'hold') { t.held = u.have.length; return; } // the piece arrived; no answer, ever
    return res.writeHead(last ? 201 : 206, { 'content-range': `bytes 0-${u.have.length - 1}/${u.size}` }).end();
  }

  // The API: a bearer token or nothing.
  const tok = (req.headers.authorization ?? '').replace(/^Bearer /, '');
  const a = t.access.get(tok);
  const json = async () => { try { return JSON.parse((await body(req)).toString() || '{}'); } catch { return null; } };
  if (!a || a.until < Date.now()) { await body(req); return api(401, 'access_token_invalid', {}, 'The access token is invalid or not found in the request.'); }
  if (p === '/v2/user/info/' && M === 'GET') {
    if (!a.scope.includes('user.info.basic')) return api(401, 'scope_not_authorized');
    return api(200, 'ok', { user: { open_id: 'open-standin', display_name: 'Stand-in Dancer', avatar_url: 'https://p16.example.com/a.jpg' } });
  }
  if ((p === '/v2/post/publish/video/init/' || p === '/v2/post/publish/creator_info/query/') && M === 'POST') { t.direct++; await body(req); return api(401, 'scope_not_authorized', {}, 'video.publish'); }
  if (p === '/v2/post/publish/inbox/video/init/' && M === 'POST') {
    if (!a.scope.includes('video.upload')) { await body(req); return api(401, 'scope_not_authorized'); }
    const b = await json();
    t.inits.push(b);
    if (t.rateNext > 0) { t.rateNext--; t.rateAt = Date.now(); return api(429, 'rate_limit_exceeded'); }
    if (t.pendingNext > 0) { t.pendingNext--; return api(403, 'spam_risk_too_many_pending_share', {}, 'There may be at most 5 pending shares within any 24-hour period.'); }
    const s = b?.source_info ?? {};
    const size = Number(s.video_size); const chunk = Number(s.chunk_size); const count = Number(s.total_chunk_count);
    const bad = s.source !== 'FILE_UPLOAD' || !(size > 0) || !(chunk > 0) || count !== Math.floor(size / chunk)
      || (size < CH ? (count !== 1 || chunk !== size) : (chunk < CH || chunk > 64_000_000 || size - (count - 1) * chunk > 128 * 1_000_000 || count > 1000));
    if (bad) return api(400, 'invalid_param', {}, `source_info does not follow the chunk rules: ${JSON.stringify(s)}`);
    const id = randomBytes(6).toString('hex'); const token = randomBytes(8).toString('hex');
    const upload_url = `${t.linkHost ?? `http://${req.headers.host}`}/tiktok/upload/${id}?upload_id=${id}&upload_token=${token}`;
    t.linkHost = null;
    g.secrets?.add(token);
    const publish_id = `v_inbox_file~v2.${id}`;
    t.uploads.set(id, { size, chunk, count, have: Buffer.alloc(0), token, publish_id });
    return api(200, 'ok', { publish_id, upload_url });
  }
  if (p === '/v2/post/publish/status/fetch/' && M === 'POST') {
    const b = await json();
    const u = [...t.uploads.values()].find((x) => x.publish_id === b?.publish_id);
    if (!u) return api(400, 'invalid_publish_id');
    const looks = (t.statusLooks.get(u.publish_id) ?? 0) + 1;
    t.statusLooks.set(u.publish_id, looks);
    const status = !u.complete || looks < 2 ? 'PROCESSING_UPLOAD' : 'SEND_TO_USER_INBOX';
    return api(200, 'ok', { status, uploaded_bytes: u.have.length, publicaly_available_post_id: [] });
  }
  await body(req);
  return api(404, 'not_found', {}, `The stand-in has no ${M} ${p}`);
}

export async function tiktokScenario({ server, start, env, dir, g, line, logs, gport }) {
  const t = g.tt ??= tiktokState();
  const conf = join(dir, 'conf-tiktok');
  const ydir = join(conf, 'youtube');
  const tdir = join(conf, 'tiktok');
  mkdirSync(ydir, { recursive: true, mode: 0o700 });
  const tenv = { ...env, SENDREEL_DIR: ydir, SENDREEL_TIKTOK: `http://127.0.0.1:${gport}/tiktok`, SENDREEL_TIKTOK_CHUNK: String(CH), SENDREEL_TIKTOK_RATE_MS: '300' };
  g.secrets.add(SECRET);
  const mine = [];
  const film = (name, n) => { const f = join(dir, name); writeFileSync(f, randomBytes(n)); return f; };
  const session = async () => {
    const s = start(server, tenv); logs.push(s.out); mine.push(s.out);
    await s.rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'check', version: '1' } });
    return s;
  };
  const end = async (s) => { s.child.stdin.end(); await Promise.race([s.exited, sleep(3000)]); };
  const cli = async (args, input) => {
    const c = start(server, tenv, args); logs.push(c.out); mine.push(c.out);
    if (input !== undefined) c.child.stdin.end(input);
    const code = await Promise.race([c.exited, sleep(CLI_WAIT_MS).then(() => 'hung')]);
    if (code === 'hung') await c.kill();
    return { code, text: c.out.all };
  };
  /* tiktok-login with a browser played here: the consent page's URL read off the log, its redirect followed. */
  const login = async (input, { forge = false } = {}) => {
    const c = start(server, tenv, ['tiktok-login']); logs.push(c.out); mine.push(c.out);
    c.child.stdin.end(input);
    let url = null;
    await until(() => { url = /(http:\/\/127\.0\.0\.1:\d+\/tiktok\/auth\?\S+)/.exec(c.out.stderr)?.[1]; return url || c.out.stderr.includes('failed:'); }, 5000);
    let forged = 0;
    if (url) {
      if (forge) forged = (await fetch(`${new URL(url).searchParams.get('redirect_uri')}?code=forged&state=not-this-one`).catch(() => ({ status: 0 }))).status;
      const r = await fetch(url, { redirect: 'manual' });
      const back = r.headers.get('location');
      if (back) await fetch(back).catch(() => {});
    }
    const code = await Promise.race([c.exited, sleep(CLI_WAIT_MS).then(() => 'hung')]);
    if (code === 'hung') await c.kill();
    return { code, text: c.out.all, url, forged };
  };
  const pair = `${KEY}\n${SECRET}\n`;
  const tokenFile = join(tdir, 'token.json'); const clientFile = join(tdir, 'client.json');
  const readJson = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
  const mode = (f) => (existsSync(f) ? statSync(f).mode & 0o777 : null);
  const setupLine = async () => /^.*TikTok drafts: .*$/m.exec((await cli(['setup'])).text)?.[0] ?? '';
  const uploadOf = (job) => [...t.uploads.values()].find((u) => u.publish_id === job?.publishId);
  const jobs = () => readJson(join(tdir, 'uploads.json'))?.jobs ?? [];
  const settle = async (s, file) => {
    let j = null;
    await until(async () => { const r = await s.tool('tiktok_status'); j = Array.isArray(r.v) ? r.v.find((x) => x.file?.endsWith(file)) : null; return j && j.state !== 'uploading'; }, 20_000);
    return j;
  };

  // The override names another host: the server stops before anything.
  const away = start(server, { ...tenv, SENDREEL_TIKTOK: 'http://example.com' }); logs.push(away.out);
  const awayCode = await Promise.race([away.exited, sleep(EXIT_WAIT_MS).then(() => 'running')]);
  if (awayCode === 'running') await away.kill();
  line('tiktokLoopback', 'TikTok: an override that is not 127.0.0.1 stops the server at start', awayCode !== 'running' && awayCode !== 0 && /TIKTOK override may only name a stand-in/.test(away.out.stderr), `exit ${awayCode}`);

  // Before tiktok-login: words, nothing asked; setup says off and how.
  const a = film('tiktok-a.mp4', 3 * CH + 777);
  const r0 = t.requests;
  let s = await session();
  const off = await s.tool('tiktok_upload', { file: a });
  await end(s);
  line('tiktokOff', 'TikTok: before tiktok-login a draft is refused with that command, nothing asked', off.error && /tiktok-login/.test(off.text) && t.requests === r0, off.text.slice(0, 120));
  const offLine = await setupLine();
  line('setupTikTok', 'TikTok: setup says off and how to make the app', /TikTok drafts: optional, off: .*127\.0\.0\.1:\*\/callback\/.*tiktok-login/.test(offLine), offLine);

  // What arrives on standard input: junk is refused unsent; a wrong secret is not kept.
  const r1 = t.requests;
  const junk = await cli(['tiktok-login'], 'hello there, not a key at all\n');
  line('tiktokClientShape', 'TikTok: tiktok-login refuses a paste that is not a key and a secret, sending nothing and keeping nothing', junk.code === 1 && t.requests === r1 && !existsSync(clientFile), `${junk.code} ${t.requests - r1}`);
  const wrong = await login(`${KEY}\nnot${SECRET}\n`);
  line('tiktokBadClient', 'TikTok: a secret TikTok refuses is not kept, and no sign-in is', wrong.code === 1 && /would not finish the sign-in/.test(wrong.text) && !existsSync(clientFile) && !existsSync(tokenFile), wrong.text.slice(-160));

  // A sign-in where the person unticks Upload: said, and drafts stay off before any request.
  t.untick = true;
  const thin = await login(pair);
  t.untick = false;
  s = await session();
  const i0 = t.requests;
  const noScope = await s.tool('tiktok_upload', { file: a });
  await end(s);
  line('tiktokUnticked', 'TikTok: a sign-in without video.upload ends in a failure that says so, and a draft is refused before TikTok is asked', thin.code === 1 && /without video\.upload/.test(thin.text) && noScope.error && /no video\.upload/.test(noScope.text) && t.requests === i0, `${thin.text.slice(-100)} | ${noScope.text.slice(0, 100)}`);

  // The real sign-in, through a forged answer first.
  const lg = await login(pair, { forge: true });
  const asked = t.asked.at(-1) ?? {};
  line('tiktokState', 'TikTok: a sign-in answer with the wrong state is refused (400) and the sign-in waits for the real one', lg.forged === 400 && lg.code === 0, `forged ${lg.forged}, exit ${lg.code}`);
  line('tiktokPkce', 'TikTok: the sign-in passes PKCE as TikTok\'s desktop rule says (S256, the challenge the hex of the verifier\'s SHA-256), back to 127.0.0.1 /callback/', lg.code === 0 && t.pkceOk && /^[0-9a-f]{64}$/.test(asked.code_challenge ?? '') && /^http:\/\/127\.0\.0\.1:\d+\/callback\/$/.test(asked.redirect_uri ?? ''), `${lg.text.slice(-160)} | ${asked.code_challenge}`);
  line('tiktokScopes', 'TikTok: the sign-in asks for user.info.basic and video.upload and never video.publish, so it can never post', t.asked.length >= 2 && t.asked.every((x) => x.scope === 'user.info.basic,video.upload'), JSON.stringify(t.asked.map((x) => x.scope)));
  line('tiktokLogin', 'TikTok: tiktok-login keeps the app and the sign-in and says whose account the drafts go to', lg.code === 0 && /Signed in to TikTok as Stand-in Dancer/.test(lg.text) && readJson(clientFile)?.client_secret === SECRET && t.refresh.has(readJson(tokenFile)?.refresh_token), lg.text.slice(-200));
  line('tiktokPrivate', 'TikTok: client.json and token.json are the owner\'s alone (0600)', mode(clientFile) === 0o600 && mode(tokenFile) === 0o600, `${mode(clientFile)?.toString(8)} ${mode(tokenFile)?.toString(8)}`);
  const onLine = await setupLine();
  line('setupTikTok', 'TikTok: setup then says on, and whose', /TikTok drafts: on as Stand-in Dancer/.test(onLine), onLine);

  // The first draft, in three pieces (the last carrying the remainder), through a drop that keeps a piece and a 503.
  s = await session();
  const acct = await s.tool('tiktok_account');
  line('tiktokAccount', 'TikTok: the account names itself, misses no scope and says drafts only', acct.v?.name === 'Stand-in Dancer' && acct.v?.missing?.length === 0 && /drafts/.test(acct.v?.drafts_only ?? ''), acct.text.slice(0, 160));
  const p0 = t.puts.length; const s416 = t.s416;
  t.faults = new Map([[`any:${p0 + 1}`, 'drop'], [`any:${p0 + 3}`, '503']]);
  const ia = t.inits.length;
  const upA = await s.tool('tiktok_upload', { file: a });
  const ja = upA.error ? null : await settle(s, 'tiktok-a.mp4');
  const jobA = jobs().find((j) => j.file?.endsWith('tiktok-a.mp4'));
  const uA = uploadOf(jobA);
  const init = t.inits[ia]?.source_info;
  line('tiktokChunks', 'TikTok: the init follows TikTok\'s chunk rules (three 5 MiB chunks, the last carrying the rest) and TikTok takes it', init?.total_chunk_count === 3 && init?.chunk_size === CH && init?.video_size === 3 * CH + 777 && uA, `${upA.text.slice(0, 120)} | ${JSON.stringify(init)}`);
  line('tiktokBytes', 'TikTok: the film arrives whole, byte for byte, and the draft is done', ja?.state === 'done' && uA?.complete && sha(uA.have) === sha(readFileSync(a)), `${JSON.stringify(ja)}`);
  const wire = t.puts.slice(p0).reduce((n, x) => n + x.n, 0);
  line('tiktokResume', 'TikTok: after a drop it reads where TikTok is from the 416 and carries on, sending at most the film and one piece', t.s416 > s416 && wire <= 3 * CH + 777 + 2 * CH && uA?.complete, `416s ${t.s416 - s416}, wire ${wire}`);
  line('tiktokKeyHost', 'TikTok: no piece sent to the upload URL carries the sign-in', t.puts.length > p0 && t.puts.every((x) => !x.auth), `${t.puts.filter((x) => x.auth).length} of ${t.puts.length}`);

  // Status: processing, then waiting in the owner's inbox, with the words for the phone.
  const st1 = await s.tool('tiktok_status', { job: jobA?.id });
  const st2 = await s.tool('tiktok_status', { job: jobA?.id });
  line('tiktokStatus', 'TikTok: tiktok_status reads TikTok\'s post status, and once it waits in the inbox says to finish it in the app', st1.v?.tiktok === 'PROCESSING_UPLOAD' && st2.v?.tiktok === 'SEND_TO_USER_INBOX' && /inbox/.test(st2.v?.says ?? ''), `${st1.text.slice(0, 80)} | ${st2.text.slice(0, 160)}`);

  // Twice: refused, nothing begun.
  const i1 = t.inits.length;
  const twice = await s.tool('tiktok_upload', { file: a });
  line('tiktokTwice', 'TikTok: the same film again is refused (five waiting drafts a day), nothing begun', twice.error && /already a TikTok draft/.test(twice.text) && t.inits.length === i1, twice.text.slice(0, 120));

  // A small film goes whole, through one 429; a full inbox is said in TikTok's words.
  const c = film('tiktok-c.webm', MiB + 5);
  t.rateNext = 1;
  const ic = t.inits.length;
  const upC = await s.tool('tiktok_upload', { file: c }, 30_000);
  const jc = upC.error ? null : await settle(s, 'tiktok-c.webm');
  const initC = t.inits.at(-1)?.source_info;
  line('tiktokChunks', 'TikTok: a film under 5 MiB goes whole, as one chunk of its own size', jc?.state === 'done' && initC?.total_chunk_count === 1 && initC?.chunk_size === MiB + 5, `${upC.text.slice(0, 100)} | ${JSON.stringify(initC)}`);
  line('tiktokRate', 'TikTok: a 429 on the init is waited out and the init sent again', jc?.state === 'done' && t.inits.length === ic + 2, `${t.inits.length - ic} inits`);
  const e = film('tiktok-e.mov', MiB);
  t.pendingNext = 1;
  const full = await s.tool('tiktok_upload', { file: e });
  line('tiktokPending', 'TikTok: an inbox already holding five drafts is said in words the owner can act on', full.error && /five unposted drafts/.test(full.text), full.text.slice(0, 160));

  // An upload URL that is not TikTok's is never sent to.
  let strays = 0;
  const other = createServer((req, res) => { strays++; req.resume(); req.on('end', () => res.writeHead(201).end()); });
  await new Promise((r) => other.listen(0, '127.0.0.1', r));
  t.linkHost = `http://127.0.0.1:${other.address().port}`;
  const d = film('tiktok-d.mp4', MiB);
  const awayLink = await s.tool('tiktok_upload', { file: d }, 30_000);
  other.closeAllConnections?.(); other.close();
  const { uploadUrlOk } = await import(pathToFileURL(join(dirname(server), 'youtube', 'tiktok.js')).href);
  const real = 'https://open.tiktokapis.com';
  const realOk = uploadUrlOk('https://open-upload.tiktokapis.com/video/?upload_id=1&upload_token=x', real) && uploadUrlOk('https://upload.us.tiktokapis.com/video/?upload_id=1', real)
    && !uploadUrlOk('https://evil.example/video/', real) && !uploadUrlOk('https://tiktokapis.com.evil.example/x', real) && !uploadUrlOk('http://open-upload.tiktokapis.com/x', real) && !uploadUrlOk('https://u:p@open-upload.tiktokapis.com/x', real);
  line('tiktokLinkHost', 'TikTok: an upload URL that is not TikTok\'s is refused and nothing reaches it; against TikTok only https under tiktokapis.com is taken', awayLink.error && /not TikTok's/.test(awayLink.text) && strays === 0 && realOk, `${awayLink.text.slice(0, 100)} | ${strays} reached | real ${realOk}`);

  // The access token TikTok stops taking: renewed once, the call goes through.
  t.access.clear();
  const r2 = t.refreshes;
  const acct2 = await s.tool('tiktok_account');
  line('tiktokRetry', 'TikTok: an access token TikTok stopped taking is renewed once and the call goes through', !acct2.error && t.refreshes === r2 + 1, acct2.text.slice(0, 100));
  await end(s);

  // Three renewals in a row, each with the refresh token the last one handed back (TikTok rotates them).
  const dead = t.deadRefresh; const r3 = t.refreshes;
  let rotated = true;
  for (let k = 0; k < 3; k++) {
    const tk = readJson(tokenFile);
    if (!tk) { rotated = false; break; } // no sign-in to renew (a mutant broke it): the line fails, the run goes on
    writeFileSync(tokenFile, JSON.stringify({ ...tk, expires_at: Date.now() - 1000 }), { mode: 0o600 });
    s = await session();
    rotated = !(await s.tool('tiktok_account')).error && rotated;
    await end(s);
  }
  line('tiktokRotate', 'TikTok: every renewal keeps the new refresh token TikTok hands back, so the next one still works', rotated && t.refreshes === r3 + 3 && t.deadRefresh === dead && t.refresh.has(readJson(tokenFile)?.refresh_token), `renewals ${t.refreshes - r3}, dead ${t.deadRefresh - dead}`);

  // The server killed mid-upload: the next one carries on in the same draft from TikTok's count.
  const b = film('tiktok-b.mov', 3 * CH + 99);
  const pb = t.puts.length;
  t.faults = new Map([[`any:${pb + 2}`, 'hold']]);
  t.held = false;
  const s1 = await session();
  const ib = t.inits.length;
  await s1.tool('tiktok_upload', { file: b });
  await until(() => t.held, 8000);
  await s1.kill();
  const s2 = await session();
  const stopped = await s2.tool('tiktok_status');
  const b416 = t.s416;
  const resumed = await s2.tool('tiktok_upload', { file: b });
  const jb = resumed.error ? null : await settle(s2, 'tiktok-b.mov');
  const uB = uploadOf(jobs().find((j) => j.file?.endsWith('tiktok-b.mov')));
  await end(s2);
  line('tiktokRestart', 'TikTok: killed mid-upload, the next server shows it stopped and finishes the same draft from where TikTok has it', t.held && Array.isArray(stopped.v) && stopped.v.some((x) => /^stopped/.test(x.state)) && jb?.state === 'done' && t.inits.length === ib + 1 && t.s416 > b416 && uB && sha(uB.have) === sha(readFileSync(b)), `${resumed.text.slice(0, 100)} | inits ${t.inits.length - ib} | 416 +${t.s416 - b416}`);

  // Drafts only, across the whole run: no direct post or creator query was ever sent.
  line('tiktokScopes', 'TikTok: no request in the whole run went to the direct-post or creator endpoints, only the inbox', t.direct === 0 && t.inits.length >= 4, `${t.direct} direct, ${t.inits.length} inbox`);

  // Nothing secret where it should not be.
  const jobsRaw = (() => { try { return readFileSync(join(tdir, 'uploads.json'), 'utf8'); } catch { return ''; } })();
  const said = mine.map((o) => o.all).join('\n');
  const keys = [SECRET, ...t.access.keys(), ...t.refresh.keys(), ...t.revoked];
  line('tiktokLeak', 'TikTok: no secret or token in uploads.json, a reply or the log, and no upload URL in a reply', jobsRaw.length > 0 && !keys.some((x) => jobsRaw.includes(x) || said.includes(x)) && !/\/tiktok\/upload\//.test(said), 'found');

  // tiktok-logout when TikTok does not answer: forgotten here, not said to be disconnected.
  t.revokeFails = 1;
  const unsure = await cli(['tiktok-logout']);
  line('tiktokLogoutWords', 'TikTok: a logout TikTok did not confirm forgets the sign-in and does not say it disconnected', unsure.code === 0 && !existsSync(tokenFile) && /did not confirm/.test(unsure.text) && !/disconnected from/.test(unsure.text), unsure.text.slice(-160));
  await login(pair);
  const rv = t.revoked.length;
  const out = await cli(['tiktok-logout']);
  s = await session();
  const after = await s.tool('tiktok_account');
  await end(s);
  line('tiktokLogout', 'TikTok: tiktok-logout disconnects at TikTok with the app\'s key and forgets the sign-in', out.code === 0 && t.revoked.length === rv + 1 && !existsSync(tokenFile) && after.error && /not signed in/.test(after.text), `${out.code} ${t.revoked.length - rv} ${after.text.slice(0, 60)}`);
}

export const TIKTOK_MUTANTS = [
  { rule: 'tiktokLoopback', in: 'youtube/tiktok.js', find: "if (u.protocol !== 'http:' || u.hostname !== '127.0.0.1') throw", replace: 'if (false) throw' },
  { rule: 'setupTikTok', in: 'youtube/setup.js', find: 'if (deps.tiktok) lines.push(', replace: 'if (false) lines.push(' },
  { rule: 'tiktokClientShape', in: 'youtube/tiktok.js', find: "throw new Error('What arrived is not a TikTok Client key", replace: "void new Error('What arrived is not a TikTok Client key" },
  { rule: 'tiktokBadClient', in: 'youtube/tiktok.js', find: "const c = raw !== undefined && String(raw).trim() ? parseClient(raw)", replace: "const c = raw !== undefined && String(raw).trim() ? (() => { const x = parseClient(raw); writePrivate(CLIENT, JSON.stringify(x)); return x; })()" },
  { rule: 'tiktokUnticked', in: 'youtube/tiktok.js', find: "if (!scopesOf(t).includes(scope)) throw", replace: 'if (false) throw' },
  { rule: 'tiktokState', in: 'youtube/tiktok.js', find: "if (u.pathname !== REDIRECT_PATH || u.searchParams.get('state') !== state) {", replace: 'if (false) {' },
  { rule: 'tiktokPkce', in: 'youtube/tiktok.js', find: "createHash('sha256').update(verifier).digest('hex')", replace: "createHash('sha256').update(verifier).digest('base64url')" },
  { rule: 'tiktokScopes', in: 'youtube/tiktok.js', find: "export const TIKTOK_SCOPES = ['user.info.basic', 'video.upload'];", replace: "export const TIKTOK_SCOPES = ['user.info.basic', 'video.upload', 'video.publish'];" },
  { rule: 'tiktokScopes', in: 'youtube/tiktok.js', find: "ask('/v2/post/publish/inbox/video/init/'", replace: "ask('/v2/post/publish/video/init/'", as: 'tiktokDirect' },
  { rule: 'tiktokPrivate', in: 'youtube/tiktok.js', find: "writeFileSync(tmp, text, { mode: 0o600 });\n    chmodSync(tmp, 0o600);", replace: "writeFileSync(tmp, text, { mode: 0o644 });\n    chmodSync(tmp, 0o644);" },
  { rule: 'tiktokChunks', in: 'youtube/tiktok.js', find: 'count: Math.max(1, Math.floor(size / chunk))', replace: 'count: Math.ceil(size / chunk)' },
  { rule: 'tiktokChunks', in: 'youtube/tiktok.js', find: 'if (size < MIN_CHUNK) return { chunk: size, count: 1 };', replace: '', as: 'tiktokWhole' },
  { rule: 'tiktokResume', in: 'youtube/tiktok.js', find: "i = have >= job.size ? job.count : have / job.chunk;", replace: "throw new Error('out of step');" },
  { rule: 'tiktokKeyHost', in: 'youtube/tiktok.js', find: "method: 'PUT', headers: { 'content-type': job.mime,", replace: "method: 'PUT', headers: { authorization: `Bearer ${loadToken().access_token}`, 'content-type': job.mime," },
  { rule: 'tiktokStatus', in: 'youtube/tiktok.js', find: 'job.tiktok = d.status;', replace: '' },
  { rule: 'tiktokTwice', in: 'youtube/tiktok.js', find: 'if (done && !a.again) throw', replace: 'if (false) throw' },
  { rule: 'tiktokRate', in: 'youtube/tiktok.js', find: "if (code === 'rate_limit_exceeded' && attempt < 2) {", replace: 'if (false) {' },
  { rule: 'tiktokPending', in: 'youtube/tiktok.js', find: "spam_risk_too_many_pending_share: 'TikTok holds at most five unposted drafts in 24 hours:", replace: "spam_risk_too_many_pending_share_: 'TikTok holds at most five unposted drafts in 24 hours:" },
  { rule: 'tiktokLinkHost', in: 'youtube/tiktok.js', find: 'if (!uploadUrlOk(d.upload_url, B.api)) throw', replace: 'if (false) throw' },
  { rule: 'tiktokLinkHost', in: 'youtube/tiktok.js', find: "u.hostname.endsWith('.tiktokapis.com')", replace: 'true', as: 'tiktokLinkReal' },
  { rule: 'tiktokRetry', in: 'youtube/tiktok.js', find: "if (code === 'access_token_invalid' && !retried)", replace: 'if (false)' },
  { rule: 'tiktokRotate', in: 'youtube/tiktok.js', find: 'refresh_token: j.refresh_token ?? prev.refresh_token,', replace: 'refresh_token: prev.refresh_token ?? j.refresh_token,' },
  { rule: 'tiktokRestart', in: 'youtube/tiktok.js', find: "let job = a.again ? null : jobs.find((j) => same(j) && j.state === 'uploading' && fresh(j));", replace: 'let job = null;' },
  { rule: 'tiktokLeak', in: 'youtube/tiktok.js', find: 'return `Signed in to TikTok as ${name};', replace: 'return `${c.client_secret} Signed in to TikTok as ${name};' },
  { rule: 'tiktokLogoutWords', in: 'youtube/tiktok.js', find: 'revoked = r.ok && !j.error;', replace: 'revoked = true;' },
  { rule: 'tiktokLogout', in: 'youtube/tiktok.js', find: "const { r, j } = await form('/v2/oauth/revoke/',", replace: "const { r, j } = { r: { ok: true }, j: {} }; void ('/v2/oauth/revoke/'," },
];

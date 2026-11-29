#!/usr/bin/env node
/**
 * `node test/repotest.mjs`: the repository's own rules, run last by `npm test`.
 *
 *   (a) every test file in test/ is run by `npm test`, so a check cannot be
 *       written and then never run: each is the script itself or imported by
 *       a script `npm test` names.
 *   (b) every channel's file (the Claude Code, Codex and Antigravity plugins,
 *       both marketplaces, .mcp.json, mcp_config.json and the Desktop
 *       extension's manifest) is what scripts/manifests.mjs makes from
 *       package.json: one version and one description everywhere, and each
 *       plugin starts this very version of the server.
 *   (c) no shipped text holds a home or machine folder, an email address or a
 *       model's name; shown to catch a line planted in the server, a module, a
 *       test and the skill, each at its file and line.
 *   (d) `npm pack --dry-run` packs the server and every module beside it, the
 *       licence and the README, and no test.
 *   (e) the command runs as npx runs it, through a link in a bin folder:
 *       `sendreel setup` with an empty folder exits 1 and names the client
 *       file, and the protocol answers `initialize` with this package's
 *       version.
 *   (f) the release publishes by trusted publishing: release.yml asks for an
 *       OIDC token, updates npm to 11.5.1 or later and publishes with
 *       provenance.
 *   (g) the MCP registry entry: server.json is named by package.json's mcpName
 *       (the registry refuses an npm version without it), in the registry's
 *       namespace/name form, with at most 100 characters of description, naming
 *       this package at this version; and registry.yml publishes it by hand or as
 *       the release's last job (after npm has the version, with only the OIDC
 *       login), by GitHub's OIDC, with a pinned and verified mcp-publisher and no
 *       token; shown to catch six copies, each with one of those broken.
 *   (h) the way in for someone who needs help: SECURITY.md sends a vulnerability to
 *       GitHub's private reporting and names the promises it guards; the issue
 *       forms turn off blank issues, send a security problem to private reporting,
 *       and the setup form requires what `npx sendreel setup` prints and warns
 *       against pasting the key folder. Shown to fail on a copy with the setup
 *       form's required field, and SECURITY.md's private link, taken out.
 */
import { spawnSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { madeFiles } from '../scripts/manifests.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const failures = [];
const check = (ok, what, detail = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}${ok || !detail ? '' : `  [${detail}]`}`); if (!ok) failures.push(what); };

// (a) every test is run.
const testScript = pkg.scripts.test;
const named = [...testScript.matchAll(/node (test\/[\w.]+\.mjs)/g)].map((m) => path.basename(m[1]));
const imported = named.flatMap((f) => [...fs.readFileSync(path.join(ROOT, 'test', f), 'utf8').matchAll(/from '\.\/([\w.]+\.mjs)'/g)].map((m) => m[1]));
const tests = fs.readdirSync(path.join(ROOT, 'test')).filter((f) => f.endsWith('.mjs'));
const unrun = tests.filter((f) => !named.includes(f) && !imported.includes(f));
check(tests.length >= 7 && unrun.length === 0, `(a) every test file is run by npm test (${tests.length} files)`, unrun.join(', '));

// (b) the channel files.
const stale = madeFiles(ROOT).filter((f) => f.want !== f.have);
check(stale.length === 0, '(b) every channel file is what scripts/manifests.mjs makes from package.json', stale.map((f) => `${f.file}: run node scripts/manifests.mjs`).join('; '));
const mcp = JSON.parse(fs.readFileSync(path.join(ROOT, '.mcp.json'), 'utf8'));
check(mcp.mcpServers?.sendreel?.args?.includes(`sendreel@${pkg.version}`), `(b) the plugins start sendreel@${pkg.version}`);

// (c) nothing private.
export const BANNED = [
  [/\/Users\/[a-z]|\/home\/[a-z]|\/root\/|\/mnt\/[a-z]|\b[a-z]:\\{1,2}Users\\{1,2}[a-z]/i, 'a home or machine folder'],
  // Not after ':' or '/': a URL's user:password@host (the Vimeo test refuses one) is not an address.
  [/(?<![:/\w.%+-])[A-Za-z0-9._%+-]+@(?!anthropic\.com|example\.(?:com|org))[A-Za-z0-9.-]+\.[a-z]{2,}/, 'an address'],
  [/\b(opus|sonnet|haiku|fable|gpt-?\d|gemini|hydrogen|carbon)(?![a-z-])/i, 'a model'],
];
const TEXT = /\.(m?js|json|md|ya?ml|txt|toml)$|^(LICENSE|\.gitignore|\.gitattributes)$/;
const SELF = path.join('test', 'repotest.mjs');
function scan(root) {
  const hits = []; let files = 0;
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (['.git', 'node_modules'].includes(e.name)) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      const rel = path.relative(root, p);
      if (!TEXT.test(e.name) || rel === SELF) continue;
      files++;
      fs.readFileSync(p, 'utf8').split('\n').forEach((line, i) => {
        for (const [re, what] of BANNED) if (re.test(line)) hits.push(`${rel}:${i + 1} ${what}`);
      });
    }
  };
  walk(root);
  return Object.assign(hits, { files });
}
const hits = scan(ROOT);
check(hits.files >= 20 && hits.length === 0, `(c) no home or machine folder, address or model name, over ${hits.files} files`, hits.slice(0, 6).join('; '));
// Planted in a copy: the words are put together here so this file holds none of them.
const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'sendreel-scan-'));
for (const d of ['src', 'test', 'skills']) fs.cpSync(path.join(ROOT, d), path.join(copy, d), { recursive: true });
const plants = [[path.join('src', 'sendreel.js'), `// saved in /ho${'me'}/someone/films`], [path.join('src', 'youtube', 'vimeo.js'), `// mail someone${'@'}somewhere.net`],
  [path.join('test', 'youtube.mjs'), `// written by Son${'net'} 4`], [path.join('skills', 'sendreel', 'SKILL.md'), `see C:\\Us${'ers'}\\someone\\clips`]];
for (const [f, line] of plants) fs.appendFileSync(path.join(copy, f), `\n${line}\n`);
const planted = scan(copy);
const caught = plants.filter(([f, line]) => planted.some((h) => h.startsWith(`${f}:${fs.readFileSync(path.join(copy, f), 'utf8').split('\n').indexOf(line) + 1} `)));
check(caught.length === plants.length, '(c) a line planted in the server, a module, a test and the skill is each reported at its file and line', `${caught.length}/${plants.length}`);
fs.rmSync(copy, { recursive: true, force: true });

// (d) what npm packs.
const packed = spawnSync('npm', ['pack', '--dry-run', '--json'], { cwd: ROOT, encoding: 'utf8', shell: process.platform === 'win32' });
let names = [];
try { names = JSON.parse(packed.stdout.slice(packed.stdout.indexOf('['))).at(0).files.map((f) => f.path); } catch { /* checked below */ }
const mods = fs.readdirSync(path.join(ROOT, 'src', 'youtube')).filter((f) => f.endsWith('.js')).map((f) => `src/youtube/${f}`);
check(names.includes('src/sendreel.js') && mods.every((m) => names.includes(m)) && names.includes('LICENSE') && names.includes('README.md') && !names.some((n) => n.startsWith('test/')),
  `(d) npm packs the server, its ${mods.length} modules, the licence and the README, and no test`, `${names.length} files: ${names.join(', ').slice(0, 300)}`);

// (e) the command through a bin link, as npx runs it.
if (process.platform !== 'win32') {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'sendreel-bin-'));
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'sendreel-conf-'));
  fs.symlinkSync(path.join(ROOT, 'src', 'sendreel.js'), path.join(bin, 'sendreel'));
  const env = { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}`, SENDREEL_DIR: empty, CHROMAGLASS_YOUTUBE_DIR: '' };
  const setup = spawnSync('sendreel', ['setup'], { env, encoding: 'utf8', timeout: 20_000 });
  check(setup.status === 1 && /TODO {2}Google client file/.test(setup.stdout + setup.stderr), '(e) `sendreel setup` through a bin link exits 1 and names the client file', `exit ${setup.status}: ${String(setup.error ?? '')}${`${setup.stdout}${setup.stderr}`.slice(0, 200)}`);
  const version = await new Promise((resolve) => {
    const p = spawn('sendreel', [], { env, stdio: ['pipe', 'pipe', 'ignore'] });
    let out = '';
    const done = (v) => { p.kill(); resolve(v); };
    p.stdout.on('data', (b) => { out += b; const line = out.split('\n').find((l) => l.includes('"serverInfo"')); if (line) done(JSON.parse(line).result.serverInfo); });
    p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'repotest', version: '1' } } })}\n`);
    setTimeout(() => done(null), 10_000);
  });
  check(version?.name === 'sendreel' && version?.version === pkg.version, `(e) the server answers initialize as sendreel ${pkg.version}`, JSON.stringify(version));
  fs.rmSync(bin, { recursive: true, force: true }); fs.rmSync(empty, { recursive: true, force: true });
}

// (f) the release.
const release = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'release.yml'), 'utf8');
check(/id-token:\s*write/.test(release) && /npm install -g npm@\^11\.5\.1/.test(release) && /npm publish --provenance --access public/.test(release) && !/NPM_TOKEN|NODE_AUTH_TOKEN/.test(release),
  '(f) the release publishes by trusted publishing (OIDC, npm 11.5.1+, provenance) and names no npm token');

// (g) the MCP registry entry.
const entry = JSON.parse(fs.readFileSync(path.join(ROOT, 'server.json'), 'utf8'));
const npmPkg = entry.packages?.find((p) => p.registryType === 'npm');
check(entry.name === pkg.mcpName && /^io\.github\.jstevoh\/[a-zA-Z0-9._-]+$/.test(entry.name ?? '') && entry.description?.length <= 100
  && npmPkg?.identifier === pkg.name && npmPkg?.version === pkg.version && entry.version === pkg.version && npmPkg?.transport?.type === 'stdio',
  `(g) server.json is ${pkg.mcpName} ${pkg.version} on npm, with ${entry.description?.length} of 100 description characters`, JSON.stringify({ name: entry.name, mcpName: pkg.mcpName, npm: npmPkg }));
const registry = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'registry.yml'), 'utf8');
// What is wrong with a release.yml and registry.yml pair, as a list (empty when right):
// a function so that the copies below, each with one rule broken, show it is caught.
export function registryRules(rel, reg) {
  const wrong = [];
  const on = reg.slice(reg.indexOf('\non:'), reg.indexOf('\npermissions:'));
  if (!/^\s*workflow_dispatch:\s*$/m.test(on) || /push:|tags:|schedule:|workflow_run:|pull_request/.test(on)) wrong.push('registry.yml starts by a trigger other than by hand or a call');
  if (!/^\s*workflow_call:\s*$/m.test(on)) wrong.push('registry.yml cannot be called by the release');
  if (!/id-token:\s*write/.test(reg) || !/mcp-publisher login github-oidc/.test(reg)) wrong.push('registry.yml does not log in by GitHub OIDC');
  if (!/MCP_PUBLISHER_VERSION: v\d+\.\d+\.\d+/.test(reg) || !/cosign verify-blob/.test(reg)) wrong.push('mcp-publisher is not pinned and verified');
  if (!/npm view "sendreel@\$V" mcpName/.test(reg)) wrong.push('registry.yml does not ask npm for the mcpName first');
  if (/TOKEN|secrets\./.test(reg.replace(/token\.actions\.githubusercontent\.com/g, ''))) wrong.push('registry.yml names a token');
  // The release's last job: after the release job (so npm has the version), this very
  // file, and no more than the OIDC login and a read of the repository.
  const job = rel.match(/^ {2}registry:\n((?: {4}.*\n?|\s*\n)*)/m)?.[1] ?? '';
  if (!/^ {4}uses: \.\/\.github\/workflows\/registry\.yml\s*$/m.test(job)) wrong.push('the release does not run registry.yml');
  if (!/^ {4}needs: release\s*$/m.test(job)) wrong.push('the registry job does not wait for the release job');
  if (!/^ {6}id-token: write\s*$/m.test(job) || !/^ {6}contents: read\s*$/m.test(job) || /secrets:|write-all|contents: write/.test(job)) wrong.push('the registry job is given more than contents: read and id-token: write');
  return wrong;
}
const regWrong = registryRules(release, registry);
check(regWrong.length === 0, '(g) registry.yml publishes by hand or as the release\'s last job, by GitHub OIDC, with a pinned and verified mcp-publisher, after npm shows the mcpName, and names no token', regWrong.join('; '));
const regBroken = [
  ['a tag trigger', release, registry.replace('  workflow_call:\n', '  workflow_call:\n  push:\n    tags: [\'v*\']\n')],
  ['no call', release, registry.replace('  workflow_call:\n', '')],
  ['the job removed', release.replace(/\n {2}registry:\n[\s\S]*$/, '\n'), registry],
  ['no wait for the release', release.replace('    needs: release\n', ''), registry],
  ['secrets passed on', release.replace('    uses: ./.github/workflows/registry.yml', '    uses: ./.github/workflows/registry.yml\n    secrets: inherit'), registry],
  ['a registry token', release, registry.replace('./mcp-publisher publish', './mcp-publisher publish --token "${{ secrets.MCP_TOKEN }}"')],
].filter(([what, rel, reg]) => registryRules(rel, reg).length === 0).map(([what]) => what);
check(regBroken.length === 0, '(g) a copy with a tag trigger, no call, no registry job, no wait, secrets passed on or a registry token each fails', `passed: ${regBroken.join(', ')}`);

// (h) security policy and issue forms. A function of the folder, so a copy with a rule
// taken out can show the check would fail.
const ADVISORY = 'https://github.com/jstevoh/sendreel/security/advisories/new';
export function helpDocs(root) {
  const read = (...p) => { try { return fs.readFileSync(path.join(root, ...p), 'utf8'); } catch { return ''; } };
  const sec = read('SECURITY.md'), cfg = read('.github', 'ISSUE_TEMPLATE', 'config.yml'), help = read('.github', 'ISSUE_TEMPLATE', 'setup-help.yml');
  const setupField = help.slice(help.indexOf('id: setup'), help.indexOf('\n  - type:', help.indexOf('id: setup')) >>> 0);
  const missing = [];
  if (!sec.includes(ADVISORY)) missing.push('SECURITY.md: the private reporting link');
  for (const promise of ['No key reaches the assistant or the log', 'Private first', 'Nothing deleted']) if (!sec.includes(promise)) missing.push(`SECURITY.md: "${promise}"`);
  if (!/^blank_issues_enabled:\s*false\s*$/m.test(cfg) || !cfg.includes(ADVISORY)) missing.push('config.yml: no blank issues, security to private reporting');
  if (!/npx sendreel setup/.test(setupField) || !/required:\s*true/.test(setupField)) missing.push('setup-help.yml: the required `npx sendreel setup` field');
  if (!/Never paste `client_secret\.json`, `token\.json`/.test(help)) missing.push('setup-help.yml: the warning against pasting keys');
  return missing;
}
const helpMissing = helpDocs(ROOT);
check(helpMissing.length === 0, '(h) SECURITY.md sends vulnerabilities to private reporting; the issue forms ask for `npx sendreel setup` and warn against pasting keys', helpMissing.join('; '));
const helpCopy = fs.mkdtempSync(path.join(os.tmpdir(), 'sendreel-help-'));
for (const f of ['SECURITY.md', '.github']) fs.cpSync(path.join(ROOT, f), path.join(helpCopy, f), { recursive: true });
const helpFile = path.join(helpCopy, '.github', 'ISSUE_TEMPLATE', 'setup-help.yml');
fs.writeFileSync(helpFile, fs.readFileSync(helpFile, 'utf8').replace(/(id: setup[\s\S]*?)required: true/, '$1required: false'));
const noReq = helpDocs(helpCopy);
fs.writeFileSync(path.join(helpCopy, 'SECURITY.md'), fs.readFileSync(path.join(helpCopy, 'SECURITY.md'), 'utf8').replaceAll(ADVISORY, 'https://github.com/jstevoh/sendreel/issues'));
const noLink = helpDocs(helpCopy).filter((m) => !noReq.includes(m));
check(noReq.some((m) => m.startsWith('setup-help.yml')) && noLink.some((m) => m.startsWith('SECURITY.md')), '(h) a copy with the setup field made optional, then SECURITY.md pointed at public issues, fails each', JSON.stringify({ noReq, noLink }));
fs.rmSync(helpCopy, { recursive: true, force: true });

console.log(failures.length ? `\n${failures.length} FAILED.` : '\nAll repository checks pass.');
process.exit(failures.length ? 1 : 0);

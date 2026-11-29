#!/usr/bin/env node
/**
 * `node scripts/manifests.mjs`: write every channel's file from package.json.
 *
 * sendreel reaches people seven ways from this one repository: npm, a Claude Code
 * plugin that is its own marketplace, a Codex plugin and marketplace, an
 * Antigravity plugin, a Claude Desktop extension (.mcpb, built at release), and
 * by hand in any other MCP client, which may find it in the MCP registry. Each wants the same name, version and
 * description in its own file, and the plugin files each start the server with
 * `npx -y sendreel@<version>`, so a plugin installed from a release runs that
 * release's code and not whatever npx last cached. Written by hand, the seven
 * drift at the first version bump; so they are made here, never edited, and
 * `--check` (run by test/repotest.mjs and by the release) exits 1 while what is
 * on disk differs from what this would write, naming each file.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = 'https://github.com/jstevoh/sendreel';
const AUTHOR = { name: 'OmniBrains', url: 'https://omnibrains.org' };
const SHORT = 'Upload and manage your YouTube videos from your assistant: private-first resumable uploads, captions, chapters, credits, Shorts, folders, analytics and comments.';
const KEYWORDS = ['youtube', 'video-upload', 'captions', 'chapters', 'shorts', 'analytics', 'creator-tools', 'mcp'];
// The MCP registry (registry.modelcontextprotocol.io) holds at most 100 characters of
// description, and refuses a longer one at publish; test/repotest.mjs (g) holds it here.
export const REGISTRY_DESCRIPTION = 'Your YouTube channel from your assistant: private-first uploads, captions, Shorts, analytics.';
// The icon (assets/icon.svg, drawn for sendreel in the OmniBrains mark's liquid style and
// colours: a reel whose film pours off into an arrow; no platform's mark, by Google's
// brand rules) is kept beside its 512-pixel PNG,
// which is what the channels take. Codex reads it from the plugin folder, the Desktop
// extension from the bundle's root (scripts/mcpb.mjs copies it there, as `icon.png`,
// because the packer accepts only a plain relative path), and the MCP registry only by
// an https address: GitHub's raw copy at this release's tag, so a listing never shows an
// icon newer or older than the version it names. The Claude Code plugin and Antigravity
// files have no icon field to fill. test/repotest.mjs (i) holds every one of these.
export const ICON = 'assets/icon.png';
export const BUNDLE_ICON = 'icon.png';
export const iconUrl = (v) => `https://raw.githubusercontent.com/jstevoh/sendreel/v${v}/${ICON}`;
const BRAND = '#a78bfa';
const PROMPTS = ['Upload ~/Movies/film.mp4 to my channel as a private video', 'Which of my videos were watched longest this month?', 'Show me the comments nobody has answered yet'];

export const json = (o) => `${JSON.stringify(o, null, 2)}\n`;

/** { file: object } for every made file, from package.json. */
export function manifests(pkg) {
  const v = pkg.version;
  const server = { command: 'npx', args: ['-y', `sendreel@${v}`] };
  return {
    '.mcp.json': { mcpServers: { sendreel: server } },
    'mcp_config.json': { mcpServers: { sendreel: server } },
    '.claude-plugin/plugin.json': {
      name: 'sendreel', version: v, description: pkg.description, author: AUTHOR,
      homepage: REPO, repository: REPO, license: pkg.license, keywords: KEYWORDS,
    },
    '.claude-plugin/marketplace.json': {
      name: 'sendreel', owner: AUTHOR,
      metadata: { description: 'sendreel: your YouTube channel from your assistant.', version: v },
      plugins: [{ name: 'sendreel', source: './', description: SHORT, version: v, category: 'productivity', homepage: REPO, license: pkg.license }],
    },
    '.codex-plugin/plugin.json': {
      $schema: 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json',
      name: 'sendreel', version: v, description: pkg.description, author: AUTHOR,
      homepage: REPO, repository: REPO, license: pkg.license, keywords: KEYWORDS,
      skills: './skills/', mcpServers: './.mcp.json',
      interface: {
        displayName: 'sendreel', shortDescription: SHORT, longDescription: pkg.description,
        developerName: AUTHOR.name, category: 'Productivity', capabilities: ['Read', 'Write'],
        defaultPrompt: PROMPTS, websiteURL: AUTHOR.url,
        brandColor: BRAND, composerIcon: `./${ICON}`, logo: `./${ICON}`,
      },
    },
    '.antigravity-plugin/plugin.json': {
      $schema: 'https://antigravity.google/schemas/v1/plugin.json',
      name: 'sendreel', displayName: 'sendreel', version: v, description: SHORT,
      suggestedPrompts: PROMPTS, author: AUTHOR, homepage: REPO, repository: REPO,
      license: pkg.license, keywords: KEYWORDS,
    },
    '.agents/plugins/marketplace.json': {
      name: 'sendreel', interface: { displayName: 'sendreel' },
      plugins: [{ name: 'sendreel', source: { source: 'local', path: './' }, policy: { installation: 'AVAILABLE', authentication: 'ON_INSTALL' }, category: 'Productivity' }],
    },
    // The MCP registry's entry. It names the npm package at this version; the registry
    // takes it only if that version's package.json carries the same `mcpName`, which is
    // how it knows the package and the name belong to one publisher. Its name is under
    // io.github.jstevoh because the registry proves that namespace by GitHub's OIDC from
    // this repository's own workflow (registry.yml), so no registry token exists.
    'server.json': {
      $schema: 'https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json',
      name: pkg.mcpName, title: 'sendreel', description: REGISTRY_DESCRIPTION,
      repository: { url: REPO, source: 'github' }, websiteUrl: `${REPO}#readme`, version: v,
      icons: [{ src: iconUrl(v), mimeType: 'image/png', sizes: ['512x512'] }],
      packages: [{ registryType: 'npm', registryBaseUrl: 'https://registry.npmjs.org', identifier: pkg.name, version: v, transport: { type: 'stdio' } }],
    },
    // The Claude Desktop extension carries the code itself (scripts/mcpb.mjs copies src/ beside
    // this), so it runs offline and needs no npx: Claude Desktop brings its own Node.
    'mcpb/manifest.json': {
      manifest_version: '0.3', name: 'sendreel', display_name: 'sendreel', version: v,
      description: SHORT, long_description: `${pkg.description}\n\nBefore first use, sign in once from a terminal: \`npx sendreel setup\` says which step is next, and \`npx sendreel login\` opens Google's consent page. The sign-in stays on this computer; the assistant never sees a key.`,
      author: AUTHOR, repository: { type: 'git', url: REPO }, homepage: REPO, documentation: `${REPO}#readme`, support: `${REPO}/issues`,
      license: pkg.license, keywords: KEYWORDS, icon: BUNDLE_ICON,
      server: { type: 'node', entry_point: 'src/sendreel.js', mcp_config: { command: 'node', args: ['${__dirname}/src/sendreel.js'] } },
      compatibility: { platforms: ['darwin', 'win32', 'linux'], runtimes: { node: '>=20.0.0' } },
    },
  };
}

/** [{ file, want, have }] under `root`. */
export function madeFiles(root = ROOT) {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  return Object.entries(manifests(pkg)).map(([file, o]) => {
    const p = path.join(root, file);
    return { file, want: json(o), have: fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null };
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  const stale = madeFiles().filter((f) => f.want !== f.have);
  if (process.argv.includes('--check')) {
    for (const f of stale) console.log(`${f.file} differs from what scripts/manifests.mjs makes: run node scripts/manifests.mjs`);
    process.exit(stale.length ? 1 : 0);
  }
  for (const f of stale) {
    fs.mkdirSync(path.dirname(path.join(ROOT, f.file)), { recursive: true });
    fs.writeFileSync(path.join(ROOT, f.file), f.want);
    console.log(`wrote ${f.file}`);
  }
  if (!stale.length) console.log('every channel file is current');
}

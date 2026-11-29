#!/usr/bin/env node
/**
 * `node scripts/mcpb.mjs [out.mcpb]`: build the Claude Desktop extension.
 *
 * A Desktop extension is a zip that Claude Desktop installs with a double click:
 * the manifest (made by scripts/manifests.mjs) and the server's own files. The
 * server needs no packages, so the extension is the manifest, its icon (at the
 * bundle's root, where the manifest names it), src/, the licence and the README, staged in a scratch folder and packed by Anthropic's own
 * packer (@anthropic-ai/mcpb, pinned), which validates the manifest as it packs.
 * The release attaches the result to the GitHub release.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ICON, BUNDLE_ICON } from './manifests.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const MCPB = '@anthropic-ai/mcpb@2.1.2';
const out = path.resolve(process.argv[2] ?? 'sendreel.mcpb');
const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'sendreel-mcpb-'));
fs.copyFileSync(path.join(ROOT, 'mcpb', 'manifest.json'), path.join(stage, 'manifest.json'));
fs.copyFileSync(path.join(ROOT, ICON), path.join(stage, BUNDLE_ICON));
fs.cpSync(path.join(ROOT, 'src'), path.join(stage, 'src'), { recursive: true });
for (const f of ['LICENSE', 'README.md', 'package.json']) fs.copyFileSync(path.join(ROOT, f), path.join(stage, f));
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
execFileSync(npx, ['-y', MCPB, 'pack', stage, out], { stdio: 'inherit', shell: process.platform === 'win32' });
fs.rmSync(stage, { recursive: true, force: true });
console.log(`built ${out}`);

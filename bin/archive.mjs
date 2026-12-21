#!/usr/bin/env node
// Local record archive. Format: skills/research-method/archive.md
// Usage:
//   archive.mjs list                             every SITE/VOLUME with its image count
//   archive.mjs have SITE/VOLUME [PREFIX]        archived image numbers, as ranges
//   archive.mjs missing SITE/VOLUME FROM TO [PREFIX]   numbers in FROM..TO not yet archived
//   archive.mjs path SITE/VOLUME N [PREFIX]      where image N goes
//   archive.mjs manifest [FILE]                  write every archive file's SHA-256 to FILE
//   archive.mjs verify [FILE]                    check the archive (or a backup, with --root) against FILE
// The archive is paths.archive from the nearest agentree.json; set --root PATH to use another.
// FILE defaults to archive-manifest.sha256 next to the ledger.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { buildManifest, imagePath, listVolumes, missing, parseManifest, ranges, verifyManifest, volumeImages } from '../lib/archive.mjs';
import { loadConfig } from '../lib/config.mjs';

function fail(msg) {
  console.error(msg);
  process.exit(1);
}
const usage = 'Usage: archive.mjs list | have SITE/VOLUME [PREFIX] | missing SITE/VOLUME FROM TO [PREFIX] | path SITE/VOLUME N [PREFIX] | manifest [FILE] | verify [FILE]  [--root PATH]';

const args = process.argv.slice(2);
const r = args.indexOf('--root');
let root, cfg;
try { cfg = loadConfig(); } catch (e) { if (r < 0) fail(e.message); }
if (r >= 0) {
  root = args[r + 1];
  args.splice(r, 2);
  if (!root) fail('--root needs a path');
  root = resolve(root);
} else {
  root = cfg.paths.archive;
}

const [cmd, target, ...rest] = args;
if (cmd === 'manifest' || cmd === 'verify') {
  const file = target ?? (cfg ? join(dirname(cfg.paths.ledger), 'archive-manifest.sha256') : fail('Name the manifest FILE (no agentree.json here)'));
  if (!existsSync(root)) fail(`${root}: not found`);
  let n = 0;
  const onFile = () => { if (++n % 500 === 0) console.error(`${n} files...`); };
  if (cmd === 'manifest') {
    const text = buildManifest(root, { onFile });
    writeFileSync(file, text);
    console.log(`${text.split('\n').filter(Boolean).length} files -> ${file}`);
  } else {
    if (!existsSync(file)) fail(`${file}: not found. Run: archive.mjs manifest`);
    const { entries, errors } = parseManifest(readFileSync(file, 'utf8'));
    if (errors.length) fail(`${file}: ${errors.join('; ')}`);
    const v = verifyManifest(root, entries, { onFile });
    const show = (label, list) => list.length && console.log(`${list.length} ${label}:\n  ${list.slice(0, 20).join('\n  ')}${list.length > 20 ? `\n  ... and ${list.length - 20} more` : ''}`);
    console.log(`${root}: ${v.ok.length} of ${entries.size} files match`);
    show('missing', v.missing);
    show('changed (different contents)', v.changed);
    show('not in the manifest (newer than it, or extra)', v.extra);
    if (v.missing.length || v.changed.length) process.exit(2);
  }
  process.exit(0);
}
if (cmd === 'list') {
  const vols = listVolumes(root);
  if (!vols.length) console.log(`${root}: empty`);
  for (const v of vols) console.log(`${v.site}/${v.volume} | ${v.images} images${v.list ? ' | images.txt' : ''}`);
  process.exit(0);
}

const parts = target?.split('/') ?? [];
if (parts.length !== 2 || !parts[0] || !parts[1]) fail(usage);
const [site, volume] = parts;
const dir = join(root, site, volume);
const num = s => (/^\d+$/.test(s ?? '') && Number(s) >= 1 ? Number(s) : fail(`Not an image number: ${s}\n${usage}`));

if (cmd === 'have') {
  const nums = [...volumeImages(dir, rest[0]).keys()];
  console.log(nums.length ? `${nums.length} images: ${ranges(nums)}` : 'none');
} else if (cmd === 'missing') {
  const [from, to] = [num(rest[0]), num(rest[1])];
  if (to < from) fail('TO must not be below FROM');
  const m = missing(dir, from, to, rest[2]);
  console.log(m.length ? `${m.length} missing: ${ranges(m)}` : 'none missing');
} else if (cmd === 'path') {
  console.log(imagePath(root, site, volume, num(rest[0]), rest[1] ? { prefix: rest[1] } : {}));
} else {
  fail(usage);
}

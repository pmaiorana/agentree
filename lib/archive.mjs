// Local record archive: every downloaded record image, kept for good.
// Layout: <archive>/<site>/<volume>/<prefix>-<n>.<ext>, plus <volume>/images.txt (line n = online id of image n).
// Format: skills/research-method/archive.md
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

export const IMAGE_EXT = /\.(jpe?g|png|tiff?|webp|gif)$/i;
const NUMBERED = /^(.+)-(\d+)\.[^.]+$/;

// Where image n of a volume goes. prefix defaults to the volume name.
export function imagePath(root, site, volume, n, { prefix = volume, ext = 'jpg' } = {}) {
  return join(root, site, volume, `${prefix}-${n}.${ext}`);
}

// Numbered images in a volume folder: Map n -> file name. Unnumbered files are skipped.
// With `prefix`, only files with that prefix count.
export function volumeImages(dir, prefix) {
  const out = new Map();
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir)) {
    if (!IMAGE_EXT.test(f)) continue;
    const m = NUMBERED.exec(f);
    if (!m || (prefix !== undefined && m[1] !== prefix)) continue;
    out.set(Number(m[2]), f);
  }
  return out;
}

// [1,2,3,7,9,10] -> "1-3, 7, 9-10"
export function ranges(nums) {
  const s = [...new Set(nums)].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    out.push(i === j ? `${s[i]}` : `${s[i]}-${s[j]}`);
    i = j;
  }
  return out.join(', ');
}

// Images from..to not yet in the volume.
export function missing(dir, from, to, prefix) {
  const have = volumeImages(dir, prefix);
  const out = [];
  for (let n = from; n <= to; n++) if (!have.has(n)) out.push(n);
  return out;
}

// Every <site>/<volume> folder with its image count (numbered or not).
export function listVolumes(root) {
  const out = [];
  if (!existsSync(root)) return out;
  for (const site of readdirSync(root).sort()) {
    const sdir = join(root, site);
    if (!statSync(sdir).isDirectory()) continue;
    for (const volume of readdirSync(sdir).sort()) {
      const vdir = join(sdir, volume);
      if (!statSync(vdir).isDirectory()) continue;
      const images = readdirSync(vdir).filter(f => IMAGE_EXT.test(f)).length;
      out.push({ site, volume, images, list: existsSync(join(vdir, 'images.txt')) });
    }
  }
  return out;
}

// ---- backup manifest: every file in the archive with its SHA-256, in `shasum -a 256` format ----

// Every file under root, as paths relative to it with / between folders, sorted. Hidden files are skipped.
export function archiveFiles(root) {
  const out = [];
  const walk = dir => {
    for (const f of readdirSync(dir)) {
      if (f.startsWith('.')) continue;
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else out.push(relative(root, p).split(sep).join('/'));
    }
  };
  if (existsSync(root)) walk(root);
  return out.sort();
}

export const sha256 = file => createHash('sha256').update(readFileSync(file)).digest('hex');

// Manifest text: one "<sha256>  <path>" line per file.
export function buildManifest(root, { onFile = () => {} } = {}) {
  const lines = [];
  for (const rel of archiveFiles(root)) {
    lines.push(`${sha256(join(root, rel))}  ${rel}`);
    onFile(rel);
  }
  return lines.join('\n') + (lines.length ? '\n' : '');
}

// Reads manifest text into Map path -> hash. Bad lines are listed in errors.
export function parseManifest(text) {
  const entries = new Map(), errors = [];
  text.split('\n').forEach((line, i) => {
    if (!line.trim()) return;
    const m = /^([0-9a-f]{64}) [ *](.+)$/.exec(line);
    if (!m) errors.push(`line ${i + 1}: not "<sha256>  <path>"`);
    else entries.set(m[2], m[1]);
  });
  return { entries, errors };
}

// Checks a copy of the archive (root) against a manifest. Returns { ok, missing, changed, extra } as lists of paths.
export function verifyManifest(root, entries, { onFile = () => {} } = {}) {
  const ok = [], missing = [], changed = [];
  for (const [rel, hash] of entries) {
    const p = join(root, ...rel.split('/'));
    if (!existsSync(p)) missing.push(rel);
    else if (sha256(p) !== hash) changed.push(rel);
    else ok.push(rel);
    onFile(rel);
  }
  const extra = archiveFiles(root).filter(rel => !entries.has(rel));
  return { ok, missing, changed, extra };
}

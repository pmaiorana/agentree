#!/usr/bin/env node
// FamilySearch visit list: restricted images to see in person. Format: skills/research-method/visits.md
// Usage:
//   visits.mjs add FILM IMAGE[-IMAGE] --access TEXT --purpose TEXT [--of N] [--ledger ID] [--checked DATE]
//   visits.mjs list [--all]             the list as markdown (open items; --all adds done and dropped)
//   visits.mjs export [FILE] [--all]    write it to FILE (default: visit-list.md next to the visits file)
//   visits.mjs file PHOTO ID            file a photo taken at the Center as item ID's image; marks it done
//   visits.mjs drop ID REASON           take an item off the list
//   visits.mjs check                    check the file
// The file is paths.visits from the nearest agentree.json; --config FILE picks another agentree.json.
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, extname, join } from 'node:path';
import { loadConfig } from '../lib/config.mjs';
import { IMAGE_EXT } from '../lib/archive.mjs';
import { accessProblem, checkItem, imageCount, nextId, photoPath, readVisits, render, writeVisits } from '../lib/visits.mjs';

function fail(msg) {
  console.error(msg);
  process.exit(1);
}
const today = () => new Date().toISOString().slice(0, 10);

const args = process.argv.slice(2);
const opt = {};
for (let i = 0; i < args.length;) {
  if (args[i] === '--all') { opt.all = true; args.splice(i, 1); continue; }
  const m = /^--(config|access|purpose|of|ledger|checked)$/.exec(args[i]);
  if (!m) { i++; continue; }
  if (args[i + 1] === undefined) fail(`${args[i]} needs a value`);
  opt[m[1]] = args[i + 1];
  args.splice(i, 2);
}
const [cmd, ...rest] = args;
const USAGE = 'Usage: visits.mjs add FILM IMAGE[-IMAGE] --access TEXT --purpose TEXT [--of N] [--ledger ID] [--checked DATE]\n' +
  '       visits.mjs list [--all] | export [FILE] [--all] | file PHOTO ID | drop ID REASON | check   [--config FILE]';

let cfg;
try { cfg = opt.config ? loadConfig(opt.config) : loadConfig(); } catch (e) { fail(e.message); }
const file = cfg.paths.visits;
const { items, errors } = readVisits(file);
if (errors.length) fail(`${file}: ${errors.length} problem(s)\n  ${errors.join('\n  ')}`);
const find = id => items.find(v => v.id === id) ?? fail(`No item ${id}. Run: visits.mjs list --all`);

if (cmd === 'add' && rest.length === 2) {
  const [film, range] = rest;
  const m = /^(\d+)(?:-(\d+))?$/.exec(range);
  if (!/^\d+$/.test(film.replace(/\D/g, '')) || !m) fail(USAGE);
  const [from, to] = [Number(m[1]), Number(m[2] ?? m[1])];
  if (to < from || to - from > 50) fail('IMAGE range must run upward, at most 50 images');
  const problem = accessProblem(opt.access);
  if (problem) fail(problem);
  const of = opt.of ? Number(opt.of) : imageCount(cfg.paths.archive, film);
  const added = [];
  for (let n = from; n <= to; n++) {
    const dup = items.find(v => v.status === 'open' && v.film.replace(/^0+/, '') === film.replace(/\D/g, '').replace(/^0+/, '') && v.image === n);
    if (dup) { console.log(`img ${n}: already on the list as ${dup.id}`); continue; }
    const v = { id: nextId(items), film: film.replace(/\D/g, ''), image: n, of: of ?? undefined, access: opt.access,
      checked: opt.checked ?? today(), purpose: opt.purpose, ledger: opt.ledger, status: 'open' };
    const p = checkItem(v);
    if (p.length) fail(p.join('\n'));
    items.push(v);
    added.push(v.id);
  }
  writeVisits(file, items);
  if (added.length) console.log(`added ${added.join(', ')} to ${file}`);
} else if (cmd === 'list' && !rest.length) {
  process.stdout.write(render(items, { all: opt.all, date: today() }));
} else if (cmd === 'export' && rest.length <= 1) {
  const out = rest[0] ?? join(dirname(file), 'visit-list.md');
  writeFileSync(out, render(items, { all: opt.all, date: today() }));
  console.log(`${items.filter(v => opt.all || v.status === 'open').length} item(s) -> ${out}`);
} else if (cmd === 'file' && rest.length === 2) {
  const [photo, id] = rest;
  const v = find(id);
  if (v.status !== 'open') fail(`${id} is ${v.status}${v.file ? `: ${v.file}` : ''}`);
  if (!existsSync(photo)) fail(`${photo}: not found`);
  const ext = extname(photo).slice(1).toLowerCase();
  const heic = ext === 'heic' || ext === 'heif';
  if (!heic && !IMAGE_EXT.test(photo)) fail(`${photo}: not an image agentree reads (jpg, png, tif, webp, gif, heic)`);
  const dest = photoPath(cfg.paths.archive, v, heic ? 'jpg' : ext === 'jpeg' ? 'jpg' : ext);
  if (existsSync(dest)) fail(`${dest} already exists. If it is the same image, run: visits.mjs drop ${id} "already archived"`);
  mkdirSync(dirname(dest), { recursive: true });
  if (heic) {
    const r = spawnSync('sips', ['-s', 'format', 'jpeg', photo, '--out', dest], { encoding: 'utf8' });
    if (r.status !== 0) fail(`Couldn't convert ${photo} to JPEG: ${(r.stderr || r.error?.message || '').trim()}`);
  } else {
    copyFileSync(photo, dest);
  }
  Object.assign(v, { status: 'done', done: today(), file: dest });
  writeVisits(file, items);
  console.log(`${id} done: ${dest} (the photo is copied; the original stays where it was)`);
  console.log(`Look for: ${v.purpose}${v.ledger ? ` (ledger ${v.ledger})` : ''}`);
  console.log('Read it now like any downloaded image, then update the ledger and the coverage "Not online" row.');
} else if (cmd === 'drop' && rest.length === 2) {
  const v = find(rest[0]);
  if (v.status !== 'open') fail(`${v.id} is already ${v.status}`);
  Object.assign(v, { status: 'dropped', done: today(), note: rest[1] });
  writeVisits(file, items);
  console.log(`${v.id} dropped: ${rest[1]}`);
} else if (cmd === 'check' && !rest.length) {
  console.log(`${file}: ${items.length} item(s) OK, ${items.filter(v => v.status === 'open').length} open`);
} else {
  fail(USAGE);
}

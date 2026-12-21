#!/usr/bin/env node
// FamilySearch visit list: restricted images to get at a FamilySearch Center or affiliate library.
// Format: skills/research-method/visits.md
// Usage:
//   visits.mjs add FILM [IMAGE[-IMAGE]] --access TEXT --purpose TEXT [--priority 1-5] [--of N] [--ledger ID] [--checked DATE]
//   visits.mjs add --ark ARK --access TEXT --purpose TEXT [...]
//   visits.mjs fetch [--at center|affiliate] [--dry-run]   on the laptop at the Center: download the open items, in priority order
//   visits.mjs export [FILE] [--all]    the printed list (default: visit-list.md next to the visits file)
//   visits.mjs list [--all]             the same, printed here
//   visits.mjs file PHOTO ID [IMAGE]    file a photo taken at the Center as an item's image
//   visits.mjs priority ID N            1 (first) to 5
//   visits.mjs drop ID REASON           take an item off the list
//   visits.mjs check                    check the file
// The file is paths.visits from the nearest agentree.json; --config FILE picks another agentree.json.
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../lib/config.mjs';
import { IMAGE_EXT, missing } from '../lib/archive.mjs';
import { filmId } from '../lib/fsaccess.mjs';
import { accessProblem, checkItem, fetchable, frame, imageCount, inOrder, nextId, photoPath, readVisits, render, writeVisits } from '../lib/visits.mjs';

function fail(msg) {
  console.error(msg);
  process.exit(1);
}
const today = () => new Date().toISOString().slice(0, 10);
const FS_CLI = process.env.AGENTREE_FS_CLI ?? join(dirname(fileURLToPath(import.meta.url)), 'familysearch.mjs');

const args = process.argv.slice(2);
const opt = {};
for (let i = 0; i < args.length;) {
  if (args[i] === '--all' || args[i] === '--dry-run') { opt[args[i].slice(2)] = true; args.splice(i, 1); continue; }
  const m = /^--(config|access|purpose|of|ledger|checked|priority|ark|at)$/.exec(args[i]);
  if (!m) { i++; continue; }
  if (args[i + 1] === undefined) fail(`${args[i]} needs a value`);
  opt[m[1]] = args[i + 1];
  args.splice(i, 2);
}
const [cmd, ...rest] = args;
const USAGE = 'Usage: visits.mjs add FILM [IMAGE[-IMAGE]] | add --ark ARK   --access TEXT --purpose TEXT [--priority 1-5] [--of N] [--ledger ID] [--checked DATE]\n' +
  '       visits.mjs fetch [--at center|affiliate] [--dry-run] | export [FILE] [--all] | list [--all] | file PHOTO ID [IMAGE] | priority ID N | drop ID REASON | check   [--config FILE]';

let cfg;
try { cfg = opt.config ? loadConfig(opt.config) : loadConfig(); } catch (e) { fail(e.message); }
const file = cfg.paths.visits;
const singleFolder = cfg.archives.familysearch?.singleFolder ?? 'by-id';
const load = () => {
  const r = readVisits(file);
  if (r.errors.length) fail(`${file}: ${r.errors.length} problem(s)\n  ${r.errors.join('\n  ')}`);
  return r.items;
};
let items = load();
const find = id => items.find(v => v.id === id) ?? fail(`No item ${id}. Run: visits.mjs list --all`);
const num = s => (/^\d+$/.test(s ?? '') ? Number(s) : fail(`Not a number: ${s}`));

if (cmd === 'add' && (opt.ark ? rest.length === 0 : rest.length === 1 || rest.length === 2)) {
  const problem = accessProblem(opt.access);
  if (problem) fail(problem);
  const v = { id: nextId(items) };
  if (opt.ark) v.ark = opt.ark;
  else {
    v.film = rest[0].replace(/\D/g, '');
    if (rest[1] !== undefined) {
      const m = /^(\d+)(?:-(\d+))?$/.exec(rest[1]) ?? fail(USAGE);
      v.image = Number(m[1]);
      if (m[2] && Number(m[2]) !== v.image) v.to = Number(m[2]);
    }
    const of = opt.of ? num(opt.of) : imageCount(cfg.paths.archive, v.film);
    if (of) v.of = of;
  }
  Object.assign(v, { access: opt.access, checked: opt.checked ?? today(), purpose: opt.purpose });
  if (opt.ledger) v.ledger = opt.ledger;
  if (opt.priority) v.priority = num(opt.priority);
  v.status = 'open';
  const same = items.find(x => x.status === 'open' && (v.ark ? x.ark === v.ark
    : x.film && filmId(x.film) === filmId(v.film) && x.image === v.image && x.to === v.to));
  if (same) fail(`Already on the list as ${same.id}`);
  const p = checkItem(v);
  if (p.length) fail(p.join('\n'));
  items.push(v);
  writeVisits(file, items);
  console.log(`added ${v.id} (${frame(v)}) to ${file}`);
} else if (cmd === 'fetch' && !rest.length) {
  const at = opt.at ?? 'center';
  if (!['center', 'affiliate'].includes(at)) fail('--at must be center or affiliate');
  const got = [], left = [];
  // Read the file again before each item, so the list can be edited or reordered while this runs.
  const tried = new Set();
  for (;;) {
    items = load();
    const v = inOrder(items.filter(x => fetchable(x, at) && !tried.has(x.id)))[0];
    if (!v) break;
    tried.add(v.id);
    console.log(`\n${v.id}: ${frame(v)}${v.film ? ` of film ${v.film}` : ''} (${v.purpose})`);
    if (opt['dry-run']) continue;
    const fs = (...a) => spawnSync(process.execPath, [FS_CLI, ...a, '--config', cfg.file], { stdio: 'inherit' }).status;
    let code, where;
    if (v.ark) {
      where = photoPath(cfg.paths.archive, v, 'jpg', { singleFolder });
      code = fs('ark', v.ark, where);
    } else {
      const dir = join(cfg.paths.archive, 'familysearch', filmId(v.film));
      code = existsSync(join(dir, 'images.txt')) ? 0 : fs('film', v.film);
      if (code === 0) {
        const count = imageCount(cfg.paths.archive, v.film);
        const [from, to] = [v.image ?? 1, v.to ?? v.image ?? count];
        code = fs('get', filmId(v.film), String(from), String(to));
        if (code === 0 && missing(dir, from, to, filmId(v.film)).length) code = 1;
        where = dir;
      }
    }
    if (code === 2 || code === 3) { left.push(v.id); console.log('Stopped: FamilySearch asked to slow down. Try again in 30 minutes.'); break; }
    items = load();
    const cur = items.find(x => x.id === v.id);
    if (code === 0 && cur) {
      Object.assign(cur, { status: 'done', done: today(), file: where });
      writeVisits(file, items);
      got.push(v.id);
    } else left.push(v.id);
  }
  if (opt['dry-run']) console.log(`\n${tried.size} item(s) would be fetched at ${at === 'center' ? 'a FamilySearch Center' : 'an affiliate library'}.`);
  else {
    console.log(`\nfetched ${got.length}${got.length ? ` (${got.join(', ')})` : ''}; not fetched ${left.length}${left.length ? ` (${left.join(', ')})` : ''}`);
    const byHand = items.filter(x => x.status === 'open' && !fetchable(x, at)).length;
    if (byHand) console.log(`${byHand} open item(s) can't be downloaded here (view only, or another kind of access): they're on the printed list (visits.mjs export).`);
    if (got.length) console.log('Read the new images in the next session, like any download, and update the ledger and coverage.');
  }
} else if (cmd === 'list' && !rest.length) {
  process.stdout.write(render(items, { all: opt.all, date: today() }));
} else if (cmd === 'export' && rest.length <= 1) {
  const out = rest[0] ?? join(dirname(file), 'visit-list.md');
  writeFileSync(out, render(items, { all: opt.all, date: today() }));
  console.log(`${items.filter(v => opt.all || v.status === 'open').length} item(s) -> ${out}`);
} else if (cmd === 'file' && (rest.length === 2 || rest.length === 3)) {
  const [photo, id, n] = rest;
  const v = find(id);
  if (v.status !== 'open') fail(`${id} is ${v.status}${v.file ? `: ${v.file}` : ''}`);
  const image = n !== undefined ? num(n) : v.to === undefined ? v.image : undefined;
  if (!v.ark && (image === undefined || (v.to === undefined && v.image !== undefined && image !== v.image) || (v.to !== undefined && (image < v.image || image > v.to)))) {
    fail(`Say which image of ${id} (${frame(v)}) this photo shows: visits.mjs file PHOTO ${id} IMAGE`);
  }
  if (!existsSync(photo)) fail(`${photo}: not found`);
  const ext = extname(photo).slice(1).toLowerCase();
  const heic = ext === 'heic' || ext === 'heif';
  if (!heic && !IMAGE_EXT.test(photo)) fail(`${photo}: not an image agentree reads (jpg, png, tif, webp, gif, heic)`);
  const dest = photoPath(cfg.paths.archive, v, heic || ext === 'jpeg' ? 'jpg' : ext, { n: image, singleFolder });
  if (existsSync(dest)) fail(`${dest} already exists. If it is the same image, it's already archived.`);
  mkdirSync(dirname(dest), { recursive: true });
  if (heic) {
    const r = spawnSync('sips', ['-s', 'format', 'jpeg', photo, '--out', dest], { encoding: 'utf8' });
    if (r.status !== 0) fail(`Couldn't convert ${photo} to JPEG: ${(r.stderr || r.error?.message || '').trim()}`);
  } else {
    copyFileSync(photo, dest);
  }
  // One photo closes a single image; a range or whole film closes when every image is in.
  const dir = v.film ? join(cfg.paths.archive, 'familysearch', filmId(v.film)) : null;
  const complete = v.ark || (v.image !== undefined && v.to === undefined)
    || (v.to !== undefined && !missing(dir, v.image, v.to, filmId(v.film)).length);
  if (complete) Object.assign(v, { status: 'done', done: today(), file: v.to ? dir : dest });
  writeVisits(file, items);
  console.log(`${dest} (copied; the original stays where it was)${complete ? `. ${id} done.` : `. ${id} stays open for its other images.`}`);
  console.log(`Look for: ${v.purpose}${v.ledger ? ` (ledger ${v.ledger})` : ''}`);
  console.log('Read it now like any downloaded image, then update the ledger and the coverage "Not online" row.');
} else if (cmd === 'priority' && rest.length === 2) {
  const v = find(rest[0]);
  v.priority = num(rest[1]);
  const p = checkItem(v);
  if (p.length) fail(p.join('\n'));
  writeVisits(file, items);
  console.log(`${v.id}: priority ${v.priority}`);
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

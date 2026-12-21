// FamilySearch visit list: restricted images to see in person, at a FamilySearch Center or an affiliate library.
// One JSON object per line in paths.visits. Format: skills/research-method/visits.md
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ACCESS, NOT_AN_ANSWER, dgsNum, filmId } from './fsaccess.mjs';

export const STATUSES = ['open', 'done', 'dropped'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// Where an access level can be read in person. null: not a restriction a visit can get past.
export function placeOf(access) {
  const a = String(access ?? '').replace(/, view only$/, '');
  if (a === ACCESS.affiliate) return 'affiliate';
  if (a === ACCESS.center || a === ACCESS.centerOrMember) return 'center';
  if (a === ACCESS.member) return 'member';
  if (/^Restricted \(/.test(a)) return 'other';
  return null;
}

// Why an access text can't go on the list, or null when it can.
export function accessProblem(access) {
  const a = String(access ?? '');
  if (Object.values(NOT_AN_ANSWER).includes(a) || /not an access answer/.test(a)) {
    return `"${a}" is a sign-in or temporary error, not a restriction. Get a fresh token and check the image again later.`;
  }
  if (a === ACCESS.open) return 'Open online: download it instead.';
  if (a.replace(/, view only$/, '') === ACCESS.staff) return 'Staff only: no public access anywhere. Note it in coverage, not on the visit list.';
  if (!placeOf(a)) return `Unknown access "${a}". Use the text familysearch.mjs access prints.`;
  return null;
}

// Problems in one item; [] when fine.
export function checkItem(v) {
  const p = [];
  if (!/^V\d+$/.test(String(v.id))) p.push('id must be V and a number');
  if (typeof v.film !== 'string' || !/^\d+$/.test(v.film)) p.push('film must be the digital film (DGS) number, as a string');
  if (!Number.isInteger(v.image) || v.image < 1) p.push('image must be a whole number above 0');
  if (v.of !== undefined && v.of !== null && !(Number.isInteger(v.of) && v.of >= v.image)) p.push('of must be the film\'s image count');
  const ap = accessProblem(v.access);
  if (ap) p.push(`access: ${ap}`);
  if (!DATE.test(String(v.checked ?? ''))) p.push('checked must be YYYY-MM-DD');
  if (!String(v.purpose ?? '').trim()) p.push('purpose is needed: what to look for and why');
  if (!STATUSES.includes(v.status)) p.push(`status must be one of ${STATUSES.join(', ')}`);
  if (v.status === 'done' && !v.file) p.push('a done item needs file: the archived image');
  return p;
}

// Reads the file. Returns { items, errors }; a missing file is an empty list.
export function readVisits(file) {
  const items = [], errors = [];
  if (!existsSync(file)) return { items, errors };
  readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
    if (!line.trim()) return;
    let v;
    try { v = JSON.parse(line); } catch (e) { errors.push(`line ${i + 1}: bad JSON (${e.message})`); return; }
    for (const p of checkItem(v)) errors.push(`line ${i + 1} (${v.id ?? '?'}): ${p}`);
    items.push(v);
  });
  const seen = new Set();
  for (const v of items) {
    if (seen.has(v.id)) errors.push(`${v.id}: used twice`);
    seen.add(v.id);
  }
  return { items, errors };
}

export function writeVisits(file, items) {
  writeFileSync(file, items.map(v => JSON.stringify(v)).join('\n') + (items.length ? '\n' : ''));
}

export const nextId = items => `V${items.reduce((m, v) => Math.max(m, Number(String(v.id).slice(1)) || 0), 0) + 1}`;

// The film's image count from its saved image list, or null.
export function imageCount(archive, film) {
  const list = join(archive, 'familysearch', filmId(film), 'images.txt');
  if (!existsSync(list)) return null;
  return readFileSync(list, 'utf8').split('\n').filter(s => s.trim()).length || null;
}

const frame = v => `img ${v.image}${v.of ? ` of ${v.of}` : ''}`;
const cell = s => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');

const SECTIONS = [
  ['affiliate', 'Affiliate library or FamilySearch Center', 'Any FamilySearch affiliate library (often a public library) or Center.'],
  ['center', 'FamilySearch Center', 'A FamilySearch Center or the Family History Library. "Center or member" images also open in a Church member\'s own account.'],
  ['member', 'Church member only', 'Only in a Church member\'s own account; a Center visit won\'t show them.'],
  ['other', 'Other restrictions', 'FamilySearch gave roles agentree doesn\'t know. Ask at the Center.'],
];

// The list as markdown: open items, by where they can be seen, then by film. With all, done and dropped items too.
export function render(items, { all = false, date } = {}) {
  const shown = items.filter(v => all || v.status === 'open');
  const films = new Set(shown.map(v => dgsNum(v.film)));
  const out = [`# FamilySearch visit list`, '', `${date ? `Made ${date}. ` : ''}${shown.length} image(s) on ${films.size} film(s).` +
    ' "img X of N" is the image number in the FamilySearch viewer. View-only images can\'t be saved: photograph the screen.'];
  if (!shown.length) out.push('', 'Nothing to see in person.');
  for (const [key, title, note] of SECTIONS) {
    const here = shown.filter(v => placeOf(v.access) === key);
    if (!here.length) continue;
    out.push('', `## ${title}`, '', note);
    const byFilm = new Map();
    for (const v of here) byFilm.set(dgsNum(v.film), [...(byFilm.get(dgsNum(v.film)) ?? []), v]);
    for (const [dgs, vs] of [...byFilm].sort(([a], [b]) => a.localeCompare(b))) {
      out.push('', `### DGS ${dgs}`, '', '| Image | Look for | Access | Checked | Status | Item |', '|---|---|---|---|---|---|');
      for (const v of vs.sort((a, b) => a.image - b.image)) {
        const status = v.status === 'done' ? `done ${v.done ?? ''}`.trim() : v.status;
        out.push(`| ${frame(v)} | ${cell(v.purpose)}${v.ledger ? ` (${cell(v.ledger)})` : ''} | ${cell(v.access)} | ${v.checked} | ${status} | ${v.id} |`);
      }
    }
  }
  return out.join('\n') + '\n';
}

// Where a photo of item v goes in the archive: familysearch/<film>/<film>-<image>.<ext>.
export function photoPath(archive, v, ext) {
  const film = filmId(v.film);
  return join(archive, 'familysearch', film, `${film}-${v.image}.${ext}`);
}

// FamilySearch visit list: restricted images to get at a FamilySearch Center or affiliate library, either
// downloaded on the laptop there (visits.mjs fetch) or looked at by hand from a printed list (visits.mjs export).
// One JSON object per line in paths.visits. Format: skills/research-method/visits.md
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ACCESS, NOT_AN_ANSWER, dgsNum, filmId } from './fsaccess.mjs';

export const STATUSES = ['open', 'done', 'dropped'];
export const NOT_CHECKED = 'not checked';
export const DEFAULT_PRIORITY = 3;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ARK = /^3:1:[A-Z0-9-]+$/i;

export const viewOnly = access => /, view only$/.test(String(access ?? ''));

// Where an access level can be seen in person. null: not a restriction a visit can get past.
export function placeOf(access) {
  const a = String(access ?? '').replace(/, view only$/, '');
  if (a === NOT_CHECKED) return 'unchecked';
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
  if (!placeOf(a)) return `Unknown access "${a}". Use the text familysearch.mjs access prints, or "${NOT_CHECKED}".`;
  return null;
}

// Can the laptop download it at a Center (at: 'center') or an affiliate library (at: 'affiliate')?
export function fetchable(v, at = 'center') {
  if (v.status !== 'open' || viewOnly(v.access)) return false;
  const p = placeOf(v.access);
  return at === 'affiliate' ? p === 'affiliate' || p === 'unchecked' : p !== 'member';
}

// Problems in one item; [] when fine.
export function checkItem(v) {
  const p = [];
  if (!/^V\d+$/.test(String(v.id))) p.push('id must be V and a number');
  if (v.film !== undefined && (typeof v.film !== 'string' || !/^\d+$/.test(v.film))) p.push('film must be the digital film (DGS) number, as a string');
  if (v.ark !== undefined && !ARK.test(String(v.ark))) p.push('ark must be a FamilySearch image id, 3:1:…');
  if (v.film === undefined && v.ark === undefined) p.push('give film or ark');
  if (v.film !== undefined && v.ark !== undefined) p.push('give film or ark, not both');
  if (v.image !== undefined && (!Number.isInteger(v.image) || v.image < 1)) p.push('image must be a whole number above 0');
  if (v.image !== undefined && v.film === undefined) p.push('image needs film');
  if (v.to !== undefined && !(Number.isInteger(v.to) && Number.isInteger(v.image) && v.to > v.image)) p.push('to must be an image number above image');
  if (v.of !== undefined && v.of !== null && !(Number.isInteger(v.of) && v.of >= (v.to ?? v.image ?? 1))) p.push('of must be the film\'s image count');
  if (v.priority !== undefined && !(Number.isInteger(v.priority) && v.priority >= 1 && v.priority <= 5)) p.push('priority must be 1 (first) to 5');
  const ap = accessProblem(v.access);
  if (ap) p.push(`access: ${ap}`);
  if (!DATE.test(String(v.checked ?? ''))) p.push('checked must be YYYY-MM-DD');
  if (!String(v.purpose ?? '').trim()) p.push('purpose is needed: what to look for and why');
  if (!STATUSES.includes(v.status)) p.push(`status must be one of ${STATUSES.join(', ')}`);
  if (v.status === 'done' && !v.file) p.push('a done item needs file: where it was archived');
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

// Open items in the order to work them: priority (1 first), then the order they were added.
export const inOrder = items => items.map((v, i) => [v, i])
  .sort(([a, i], [b, j]) => (a.priority ?? DEFAULT_PRIORITY) - (b.priority ?? DEFAULT_PRIORITY) || i - j).map(([v]) => v);

// The film's image count from its saved image list, or null.
export function imageCount(archive, film) {
  const list = join(archive, 'familysearch', filmId(film), 'images.txt');
  if (!existsSync(list)) return null;
  return readFileSync(list, 'utf8').split('\n').filter(s => s.trim()).length || null;
}

// What to open in the viewer, in words.
export function frame(v) {
  if (v.ark) return `image ${v.ark}`;
  const of = v.of ? ` of ${v.of}` : '';
  if (v.image === undefined) return `whole film${v.of ? ` (${v.of} images)` : ''}`;
  return v.to ? `img ${v.image}-${v.to}${of}` : `img ${v.image}${of}`;
}

const cell = s => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');

const SECTIONS = [
  ['affiliate', 'Affiliate library or FamilySearch Center', 'Any FamilySearch affiliate library (often a public library) or Center.'],
  ['center', 'FamilySearch Center', 'A FamilySearch Center or the Family History Library. "Center or member" images also open in a Church member\'s own account.'],
  ['unchecked', 'Access not checked', 'Where these can be seen wasn\'t recorded. Try them at a Center.'],
  ['member', 'Church member only', 'Only in a Church member\'s own account; a Center visit won\'t show them.'],
  ['other', 'Other restrictions', 'FamilySearch gave roles agentree doesn\'t know. Ask at the Center.'],
];

// The printed list as markdown: open items by where they can be seen, then by film, in priority order.
// With all, done and dropped items too.
export function render(items, { all = false, date } = {}) {
  const shown = items.filter(v => all || v.status === 'open');
  const films = new Set(shown.map(v => v.film ?? 'ark'));
  const out = ['# FamilySearch visit list', '', `${date ? `Made ${date}. ` : ''}${shown.length} item(s), ${films.size} film(s) or image id(s).` +
    ' "img X of N" is the image number in the FamilySearch viewer. "Download" items can be fetched with the laptop (`visits.mjs fetch`);' +
    ' "photograph" items are view only: photograph the screen, one photo per image, in list order.'];
  if (!shown.length) out.push('', 'Nothing to get in person.');
  for (const [key, title, note] of SECTIONS) {
    const here = inOrder(shown.filter(v => placeOf(v.access) === key));
    if (!here.length) continue;
    out.push('', `## ${title}`, '', note);
    const groups = new Map();
    for (const v of here) {
      const g = v.film ? `DGS ${dgsNum(v.film)}` : 'Single images (open by id)';
      groups.set(g, [...(groups.get(g) ?? []), v]);
    }
    for (const [g, vs] of groups) {
      out.push('', `### ${g}`, '', '| Get | Look for | How | Access | Checked | Status | Item |', '|---|---|---|---|---|---|---|');
      for (const v of vs) {
        const status = v.status === 'done' ? `done ${v.done ?? ''}`.trim() : v.status;
        const how = viewOnly(v.access) ? 'photograph' : 'download';
        out.push(`| ${frame(v)} | ${cell(v.purpose)}${v.ledger ? ` (${cell(v.ledger)})` : ''} | ${how} | ${cell(v.access)} | ${v.checked} | ${status} | ${v.id} |`);
      }
    }
  }
  return out.join('\n') + '\n';
}

// Where a photo of image n of item v goes in the archive: familysearch/<film>/<film>-<n>.<ext>,
// or for an item by id, the single-image folder.
export function photoPath(archive, v, ext, { n = v.image, singleFolder = 'by-id' } = {}) {
  if (v.ark) return join(archive, 'familysearch', singleFolder, `${v.ark.replace(/[^A-Za-z0-9-]/g, '_')}.${ext}`);
  const film = filmId(v.film);
  return join(archive, 'familysearch', film, `${film}-${n}.${ext}`);
}

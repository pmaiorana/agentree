// The family booklet: a printable PDF of the research, and the replies relatives send back.
// How it's used: skills/family-booklet/SKILL.md. The look: booklet/template.typ.
//
// The project's own text is <paths.booklet>/booklet.typ. Everything else in the PDF (badges, transcriptions,
// citations, pictures, the tree) is read from the ledger and the tree on every build, so it can't drift.
// Nothing here changes the ledger, the tree or the log.
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkLedgerFile } from './ledger.mjs';
import { fold } from './names.mjs';
import { livingIds } from './tree.mjs';

const TEMPLATE = fileURLToPath(new URL('../booklet/template.typ', import.meta.url));
const STARTER = fileURLToPath(new URL('../booklet/starter.typ', import.meta.url));

export const files = cfg => {
  const dir = cfg.paths.booklet;
  return {
    dir, text: join(dir, 'booklet.typ'), checked: join(dir, 'checked.json'), replies: join(dir, 'replies.jsonl'),
    editions: join(dir, 'editions'), build: join(dir, 'build'), ignore: join(dir, '.gitignore'),
  };
};

const readJson = (file, none) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : none);
const pad = n => String(n).padStart(2, '0');
export const localDay = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// ---- The project's files ----

export function loadProject(cfg) {
  const { entries, errors } = existsSync(cfg.paths.ledger) ? checkLedgerFile(cfg.paths.ledger) : { entries: [], errors: [] };
  if (errors.length) throw new Error(`The ledger has problems; fix them first:\n  ${errors.join('\n  ')}`);
  return { entries, tree: readJson(cfg.paths.tree, { people: [], families: [], sources: [] }) };
}

// The badge. A lead is never more than a lead, and a line that waits on the user is an open question,
// whatever its status says.
export function grade(e) {
  const status = String(e.status).trim().split(/[\s(;,:]/)[0].toLowerCase();
  if (status === 'rejected') return 'rejected';
  if (e.needs_user || /^pending/.test(e.review ?? '')) return 'open';
  return status === 'confirmed' ? 'confirmed' : 'lead';
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// A tree date (tree.md, "Dates") in words.
export function showDate(s) {
  const d = String(s ?? '').trim();
  const lead = { '~': 'about ', '<': 'before ', '>': 'after ' }[d[0]];
  if (lead) return lead + showDate(d.slice(1));
  if (d.includes('/')) return d.split('/').map(showDate).join(' or ');
  if (/^\d{3}\?$/.test(d)) return `${d.slice(0, 3)}0s`;
  const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(d);
  if (!m) return d;
  return [m[3] && String(+m[3]), m[2] && MONTHS[+m[2] - 1], m[1]].filter(Boolean).join(' ');
}

// ---- The text ----

// Without // and /* */ comments ("://" in a link is not a comment).
const uncomment = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const unquote = s => s.replace(/\\(["\\])/g, '$1');

// What the text asks for. `mentioned` also counts ids in comments: that is how the writer notes which
// records a sentence rests on, or which ones were left out on purpose.
export function readText(text) {
  const live = uncomment(text);
  const questions = [...live.matchAll(/#ask\(\s*"([^"]+)"\s*,\s*"((?:[^"\\]|\\.)+)"([^[]*)\[/g)].map((m, i) => ({
    n: i + 1, id: m[1], text: unquote(m[2]), about: [...m[3].matchAll(/"([A-Z]+\d+)"/g)].map(x => x[1]),
  }));
  return {
    live, questions,
    records: [...new Set([...live.matchAll(/#record\(\s*"([^"]+)"/g)].map(m => m[1]))],
    pedigrees: [...live.matchAll(/#pedigree\(([^)]*)\)/g)].map(m => ({
      person: /"([^"]+)"/.exec(m[1])?.[1] ?? '', generations: +(/generations:\s*(\d+)/.exec(m[1])?.[1] ?? 4),
    })),
    mentioned: new Set(text.match(/\bL\d{3,}\b/g) ?? []),
  };
}

function textProblems(t, entries) {
  const known = new Set(entries.map(e => e.id));
  const out = [];
  const missing = [...new Set([...t.records, ...t.mentioned])].filter(id => !known.has(id));
  if (missing.length) out.push(`Not in the ledger: ${missing.join(', ')}`);
  const calls = (t.live.match(/#ask\(/g) ?? []).length;
  if (calls !== t.questions.length) out.push('A question isn\'t written as #ask("short-id", "The question?")[Why we ask.]');
  const ids = t.questions.map(q => q.id);
  const twice = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (twice.length) out.push(`Two questions share an id: ${[...new Set(twice)].join(', ')}`);
  return out;
}

// ---- Living people ----

const nameForms = name => {
  const nick = /[“"]([^”"]+)[”"]/.exec(name)?.[1];
  const full = name.replace(/[“"][^”"]*[”"]/g, ' ').replace(/\([^)]*\)/g, ' ').trim();
  const words = full.split(/\s+/);
  const forms = [full, `${words[0]} ${words.at(-1)}`]; // with and without middle names
  if (nick) forms.push(`${nick} ${words.slice(1).join(' ')}`, `${nick} ${words.at(-1)}`);
  return words.length > 1 ? [...new Set(forms)] : [];
};
// fold() keeps only a-z, so names in other scripts are compared as they are, lower-cased.
const plain = s => (/[^\u0000-\u024f\u1e00-\u1eff\u2000-\u206f]/.test(s) ? s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim() : fold(s));

// Living people on the tree who would be named in the PDF: in the text, or in a record it shows.
// Returns [{ name, where }]. It can only know people on the tree, and only by first name (or nickname) and surname together.
export function livingNamed({ tree, entries, t, now = new Date() }) {
  const living = livingIds(tree, now);
  const byId = new Map(entries.map(e => [e.id, e]));
  const cites = new Map();
  for (const s of tree.sources ?? []) for (const id of s.ledger ?? []) {
    cites.set(id, [...(cites.get(id) ?? []), ...(s.cites ?? []).map(c => c.person)]);
  }
  const places = [
    { where: 'the text', words: t.live },
    ...t.records.filter(id => byId.has(id)).map(id => {
      const e = byId.get(id);
      return { where: id, words: `${e.person} \n ${e.source} \n ${e.verbatim}`, people: cites.get(id) ?? [] };
    }),
  ];
  const out = [];
  for (const p of (tree.people ?? []).filter(x => living.has(x.id))) {
    const forms = nameForms(p.name);
    for (const { where, words, people = [] } of places) {
      const hit = people.includes(p.id) || forms.some(f => ` ${plain(words)} `.includes(` ${plain(f)} `));
      if (hit) out.push({ name: p.name, where });
    }
  }
  return out;
}

// ---- The tree chart ----

const parentsOf = tree => new Map((tree.families ?? []).flatMap(f => (f.children ?? []).map(c => [c, f.partners ?? []])));

// The person with the deepest line of ancestors: where the chart starts when the text names no one.
export function deepest(tree) {
  const parents = parentsOf(tree);
  const memo = new Map();
  const depth = (id, seen) => {
    if (memo.has(id)) return memo.get(id);
    if (seen.has(id)) return 0;
    const up = (parents.get(id) ?? []).map(p => depth(p, new Set([...seen, id])));
    const d = up.length ? 1 + Math.max(...up) : 0;
    memo.set(id, d);
    return d;
  };
  let best = null;
  for (const p of tree.people ?? []) if (!best || depth(p.id, new Set()) > depth(best, new Set())) best = p.id;
  return best;
}

// The boxes of one person's ancestor chart: gen (column), y (row) and the child's row. null: nobody to show.
export function pedigree(tree, person, generations = 4, now = new Date()) {
  const people = new Map((tree.people ?? []).map(p => [p.id, p]));
  if (generations < 1 || generations > 5) throw new Error('#pedigree: generations can be 1 to 5; more won\'t fit on a page');
  const start = person || deepest(tree);
  if (!start) return null;
  if (!people.has(start)) throw new Error(`#pedigree("${start}"): no such person on the tree`);
  const parents = parentsOf(tree);
  const living = livingIds(tree, now);
  const cited = new Set((tree.sources ?? []).flatMap(s => (s.cites ?? []).map(c => c.person)));
  const nodes = [];
  let rows = 0;
  const box = id => {
    if (!id) return { name: 'Not yet known', facts: [], state: 'unknown' };
    if (living.has(id)) return { name: 'Living person', facts: [], state: 'living' };
    const p = people.get(id);
    // Five generations leave room only for the years.
    const say = d => showDate(generations > 4 ? d.replace(/(\d{4})(-\d{2}){1,2}/g, '$1') : d);
    const facts = [[generations > 4 ? 'b.' : 'born', p.birth], [generations > 4 ? 'd.' : 'died', p.death]]
      .filter(([, e]) => e?.date).map(([w, e]) => `${w} ${say(e.date)}`);
    return { name: p.name, facts, state: cited.has(id) ? 'proven' : 'uncited' };
  };
  const place = (id, gen) => {
    const node = { ...box(id), gen };
    nodes.push(node);
    const up = gen + 1 < generations ? [...(parents.get(id) ?? [])] : [];
    // One parent known: show the gap, father above mother.
    if (up.length === 1) up.splice(people.get(up[0])?.sex === 'f' ? 0 : 1, 0, null);
    else if (people.get(up[0])?.sex === 'f') up.reverse();
    const above = up.map(a => place(a, gen + 1));
    node.y = above.length ? above.reduce((s, a) => s + a.y, 0) / above.length : rows++;
    for (const a of above) a.child_y = node.y;
    return node;
  };
  place(start, 0);
  return { nodes, rows, gens: 1 + Math.max(...nodes.map(n => n.gen)) };
}

// ---- Editions: the dated copies people were given ----

const editionKey = name => { const m = /^(\d{4}-\d{2}-\d{2})(?:-(\d+))?$/.exec(name); return m && [m[1], +(m[2] ?? 1)]; };

export function listEditions(cfg) {
  const { editions } = files(cfg);
  if (!existsSync(editions)) return [];
  return readdirSync(editions).filter(f => f.endsWith('.json')).map(f => basename(f, '.json')).filter(editionKey)
    .sort((a, b) => { const [x, y] = [editionKey(a), editionKey(b)]; return x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : x[1] - y[1]; });
}
export const readEdition = (cfg, name) => readJson(join(files(cfg).editions, `${name}.json`), null);

// A second edition on one day gets "-2", so a copy someone already has is never replaced.
function nextEdition(cfg, day) {
  const taken = new Set(listEditions(cfg));
  let name = day;
  for (let n = 2; taken.has(name); n++) name = `${day}-${n}`;
  return name;
}

// What the text shows now that the last edition didn't, or showed with another badge.
export function whatsNew(last, now) {
  if (!last) return null;
  const had = new Set(last.people);
  return {
    since: last.edition,
    records: Object.entries(now.records).filter(([id, g]) => last.records[id] !== g).map(([id, g]) => ({ id, was: last.records[id] ?? null, now: g })),
    people: now.people.filter(id => !had.has(id)),
  };
}

// ---- Building ----

// Everything the template reads. `edition`: a name for a dated copy, or null for a draft.
export function gather(cfg, { now = new Date(), edition = null, update = false } = {}) {
  const f = files(cfg);
  if (!existsSync(f.text)) throw new Error(`${f.text}: not found. Run: booklet.mjs init`);
  const { entries, tree } = loadProject(cfg);
  const t = readText(readFileSync(f.text, 'utf8'));
  const problems = textProblems(t, entries);
  if (problems.length) throw new Error(problems.join('\n'));
  const byId = new Map(entries.map(e => [e.id, e]));
  const pictures = {};
  const records = {};
  for (const id of t.records) {
    const e = byId.get(id);
    if (e.crop) {
      const from = resolve(cfg.paths.crops, e.crop);
      if (!existsSync(from)) throw new Error(`${id}: crop not found: ${from}`);
      pictures[id] = { from, to: `crops/${id}${extname(from).toLowerCase()}` };
    }
    records[id] = {
      person: e.person, source: e.source, transcript: e.verbatim, grade: grade(e),
      url: /https?:\/\/[^\s;)]+/.exec(e.image ?? '')?.[0] ?? null, crop: pictures[id]?.to ?? null,
    };
  }
  const living = livingIds(tree, now);
  const snapshot = {
    edition, update, questions: t.questions,
    records: Object.fromEntries(t.records.map(id => [id, records[id].grade])),
    people: (tree.people ?? []).filter(p => !living.has(p.id)).map(p => p.id),
  };
  const names = new Map((tree.people ?? []).map(p => [p.id, p.name]));
  const last = listEditions(cfg).at(-1);
  const fresh = whatsNew(last ? readEdition(cfg, last) : null, snapshot);
  const pedigrees = {};
  for (const p of t.pedigrees) pedigrees[`${p.person}/${p.generations}`] = pedigree(tree, p.person, p.generations, now);
  const newest = entries.map(e => e.date_logged.slice(0, 10)).sort().at(-1);
  return {
    data: {
      edition, update, printed: showDate(localDay(now)), researched: newest ? showDate(newest) : null,
      records, questions: t.questions, pedigrees,
      new: fresh && { ...fresh, since: showDate(fresh.since.slice(0, 10)), people: fresh.people.map(id => names.get(id)) },
    },
    pictures: Object.values(pictures), snapshot, living: livingNamed({ tree, entries, t, now }), todo: /\bTODO\b/.test(t.live),
  };
}

// Puts the text, the template, the data and the pictures in build/, the only folder Typst reads.
// The project's own template.typ, if it has one, is used instead of the plugin's.
export function stage(cfg, { data, pictures }) {
  const f = files(cfg);
  rmSync(f.build, { recursive: true, force: true });
  mkdirSync(join(f.build, 'crops'), { recursive: true });
  const leaveOut = new Set([f.build, f.editions, f.replies, f.checked, f.ignore]);
  for (const name of readdirSync(f.dir)) {
    const from = join(f.dir, name);
    if (!leaveOut.has(from)) cpSync(from, join(f.build, name), { recursive: true });
  }
  if (!existsSync(join(f.build, 'template.typ'))) copyFileSync(TEMPLATE, join(f.build, 'template.typ'));
  for (const p of pictures) copyFileSync(p.from, join(f.build, p.to));
  writeFileSync(join(f.build, 'data.json'), JSON.stringify(data, null, 1));
  return join(f.build, 'booklet.typ');
}

export function init(cfg) {
  const f = files(cfg);
  if (existsSync(f.text)) throw new Error(`${f.text} already exists.`);
  const { tree } = loadProject(cfg);
  mkdirSync(f.dir, { recursive: true });
  writeFileSync(f.text, readFileSync(STARTER, 'utf8').replace('"TITLE"', () => JSON.stringify(tree.title || 'Our family history')));
  // Editions hold pictures of records, so they stay out of git; the .json beside each says what it asked.
  if (!existsSync(f.ignore)) writeFileSync(f.ignore, 'build/\neditions/*.pdf\n');
  return f.text;
}

// ---- Has the text caught up with the research? ----

function fingerprint(cfg, e) {
  const h = createHash('sha256');
  for (const k of ['person', 'source', 'verbatim', 'proof', 'skeptic']) h.update(`${e[k] ?? ''}\0`);
  h.update(grade(e));
  const crop = e.crop && resolve(cfg.paths.crops, e.crop);
  if (crop && existsSync(crop)) h.update(readFileSync(crop));
  return h.digest('hex').slice(0, 16);
}

// changed: records the text rests on that aren't as they were when its wording was last accepted.
// fresh: finds logged since then that it doesn't mention (not rejected ones, nor copies of another record).
export function check(cfg) {
  const f = files(cfg);
  if (!existsSync(f.text)) throw new Error(`${f.text}: not found. Run: booklet.mjs init`);
  const { entries } = loadProject(cfg);
  const t = readText(readFileSync(f.text, 'utf8'));
  const before = readJson(f.checked, { records: {}, seen: [] });
  const seen = new Set(before.seen);
  const used = entries.filter(e => t.mentioned.has(e.id) || t.records.includes(e.id));
  return {
    problems: textProblems(t, entries), todo: /\bTODO\b/.test(t.live), used,
    changed: used.filter(e => before.records[e.id] !== fingerprint(cfg, e)),
    fresh: entries.filter(e => !used.includes(e) && !seen.has(e.id) && grade(e) !== 'rejected' && !e.copy_of),
    waiting: readReplies(cfg).filter(r => r.status === 'new').length,
  };
}

export function accept(cfg) {
  const { problems, used } = check(cfg);
  if (problems.length) throw new Error(problems.join('\n'));
  const { entries } = loadProject(cfg);
  const records = Object.fromEntries(used.map(e => [e.id, fingerprint(cfg, e)]));
  writeFileSync(files(cfg).checked, JSON.stringify({ records, seen: entries.map(e => e.id) }, null, 1) + '\n');
  return used.length;
}

// Makes a dated copy. compile(root, main, out) writes the PDF. Returns { name, pdf, form }.
export function makeEdition(cfg, { compile, update = false, livingOk = false, now = new Date() }) {
  const c = check(cfg);
  if (c.todo) throw new Error('The text still has a TODO in it.');
  if (c.changed.length) throw new Error(`The wording hasn't been checked against these records as they are now: ${c.changed.map(e => e.id).join(', ')}. Read it again, then run: booklet.mjs accept`);
  const f = files(cfg);
  const name = nextEdition(cfg, localDay(now));
  const g = gather(cfg, { now, edition: name, update });
  refuseLiving(g.living, livingOk);
  const main = stage(cfg, g);
  mkdirSync(f.editions, { recursive: true });
  const pdf = join(f.editions, `${name}.pdf`);
  compile(f.build, main, pdf);
  writeFileSync(join(f.editions, `${name}.json`), JSON.stringify(g.snapshot, null, 1) + '\n');
  let form = null;
  if (!update) {
    form = join(f.editions, `${name}-reply-form.txt`);
    writeFileSync(form, replyForm(g.snapshot));
  }
  return { name, pdf, form };
}

export function refuseLiving(living, ok = false) {
  if (!living.length || ok) return;
  throw new Error(`The booklet would name people the tree treats as living:\n${living.map(l => `  ${l.name} (${l.where})`).join('\n')}\n` +
    'Take them out, or set "living": false on the tree for someone known to be dead. If the user says the readers may see them, add --living-ok.');
}

// ---- Replies ----

// The questions as plain text, to paste into an email and answer there.
export function replyForm({ edition, questions }) {
  const blank = '\n\nYour answer:\n\nHow do you know? (you saw it, someone told you, a paper or photo you have):\n\n';
  return [
    `Family booklet, edition ${edition}`, 'Your name:', '',
    'Answer as many or as few as you like. A guess or a half-remembered story helps too; just say it is one.', '',
    ...questions.map(q => `${q.n}. ${q.text}${blank}`),
    'Anything you would correct or add? If it is about a record, give its "Ref." number.', '', '',
  ].join('\n');
}

export function readReplies(cfg) {
  const { replies } = files(cfg);
  if (!existsSync(replies)) return [];
  return readFileSync(replies, 'utf8').split('\n').filter(l => l.trim()).map((l, i) => {
    try { return JSON.parse(l); } catch { throw new Error(`${replies}: line ${i + 1} is not valid JSON`); }
  });
}
const writeReplies = (cfg, list) => {
  mkdirSync(files(cfg).dir, { recursive: true });
  writeFileSync(files(cfg).replies, list.map(r => JSON.stringify(r)).join('\n') + '\n');
};

// Saves what someone said, in their words. about: a question number in the edition they answered, a ledger
// id, or nothing. Question numbers move between editions, so the question's id and text are kept with it.
export function addReply(cfg, { from, text, about, edition, how, date = localDay() }) {
  if (!from?.trim()) throw new Error('Say who it is from: --from "Zia Anna"');
  if (!text?.trim()) throw new Error('The reply is empty.');
  const list = readReplies(cfg);
  const n = Math.max(0, ...list.map(r => +r.id.slice(1))) + 1;
  const reply = { id: `F${String(n).padStart(3, '0')}`, date, from: from.trim(), edition: edition ?? listEditions(cfg).at(-1) ?? null };
  if (edition && !readEdition(cfg, edition)) throw new Error(`No edition ${edition}. There are: ${listEditions(cfg).join(', ') || 'none yet'}`);
  if (about !== undefined && /^\d+$/.test(about)) {
    if (!reply.edition) throw new Error('No edition has been made yet, so there are no question numbers.');
    const q = readEdition(cfg, reply.edition).questions.find(x => x.n === +about);
    if (!q) throw new Error(`Edition ${reply.edition} has no question ${about}.`);
    Object.assign(reply, { question: q.id, asked: q.text, about: q.about });
  } else if (about !== undefined) {
    if (!loadProject(cfg).entries.some(e => e.id === about)) throw new Error(`${about} is not a question number or a ledger id.`);
    reply.about = [about];
  }
  Object.assign(reply, { text: text.trim(), ...(how ? { how } : {}), status: 'new' });
  writeReplies(cfg, [...list, reply]);
  return reply;
}

// Marks a reply as worked in: the ledger lines it became, or a note on why it needed none.
export function closeReply(cfg, id, { ledger = [], note, date = localDay() } = {}) {
  const list = readReplies(cfg);
  const r = list.find(x => x.id === id);
  if (!r) throw new Error(`No reply ${id}.`);
  if (!ledger.length && !note) throw new Error('Say what became of it: --ledger L012 (the line it was logged as), or --note "why it needed none"');
  const known = new Set(loadProject(cfg).entries.map(e => e.id));
  const missing = ledger.filter(x => !known.has(x));
  if (missing.length) throw new Error(`Not in the ledger: ${missing.join(', ')}`);
  Object.assign(r, { status: 'done', done: date, ...(ledger.length ? { ledger } : {}), ...(note ? { note } : {}) });
  writeReplies(cfg, list);
  return r;
}

export const shown = (cfg, file) => relative(cfg.root, file).split(sep).join('/') || dirname(file);

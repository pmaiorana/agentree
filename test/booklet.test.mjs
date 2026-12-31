import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as b from '../lib/booklet.mjs';
import { loadConfig } from '../lib/config.mjs';
import { compile, findTypst } from '../lib/typst.mjs';

const SAMPLE = fileURLToPath(new URL('../examples/sample-project/', import.meta.url));
const BIN = fileURLToPath(new URL('../bin/booklet.mjs', import.meta.url));
const NOW = new Date(2026, 2, 14, 12);
const noPdf = (root, main, out) => writeFileSync(out, '%PDF-'); // stands in for Typst

const line = (id, person, extra = {}) => ({ id, date_logged: '2026-01-02', person, source: `Town X births, ${person}`, verbatim: 'x', status: 'lead', on_tree: false, ...extra });

// A project with a ledger, a tree and the booklet's text. text: null for no booklet yet.
function project({ ledger = [], tree, text = null }) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'agentree-booklet-')));
  mkdirSync(join(dir, 'research/crops'), { recursive: true });
  writeFileSync(join(dir, 'agentree.json'), '{}');
  if (ledger) writeFileSync(join(dir, 'research/ledger.jsonl'), ledger.map(e => JSON.stringify(e)).join('\n') + '\n');
  if (tree) writeFileSync(join(dir, 'research/tree.json'), JSON.stringify(tree));
  const cfg = loadConfig(join(dir, 'agentree.json'));
  if (text !== null) { mkdirSync(cfg.paths.booklet); writeFileSync(b.files(cfg).text, text); }
  return cfg;
}
const setLedger = (cfg, ledger) => writeFileSync(cfg.paths.ledger, ledger.map(e => JSON.stringify(e)).join('\n') + '\n');
const setText = (cfg, text) => writeFileSync(b.files(cfg).text, text);
const run = (cfg, ...args) => spawnSync('node', [BIN, ...args], { cwd: cfg.root, encoding: 'utf8' });

const TREE = {
  title: 'Rossi family',
  people: [
    { id: 'anna-1990', name: 'Anna “Nina” Rossi', sex: 'f', birth: { date: '1990' } },
    { id: 'pietro-1890', name: 'Pietro Rossi', sex: 'm', birth: { date: '1890-03-02' }, death: { date: '~1950' } },
    { id: 'maria', name: 'Maria Bianchi', sex: 'f', birth: { date: '<1860' }, living: false },
  ],
  families: [
    { id: 'f1', partners: ['pietro-1890'], children: ['anna-1990'] },
    { id: 'f2', partners: ['maria'], children: ['pietro-1890'] },
  ],
  sources: [{ id: 's1', title: 'x', ledger: ['L001'], cites: [{ person: 'pietro-1890' }] }],
};

test('badges never say more than the ledger does', () => {
  const g = extra => b.grade(line('L001', 'A', extra));
  assert.equal(g({ status: 'confirmed' }), 'confirmed');
  assert.equal(g({ status: 'lead (needs a second record)' }), 'lead');
  assert.equal(g({ status: 'rejected: other parents' }), 'rejected');
  assert.equal(g({ status: 'confirmed', needs_user: 'judgement' }), 'open');
  assert.equal(g({ status: 'confirmed', review: 'pending' }), 'open');
  assert.equal(g({ status: 'confirmed', review: 'done 2026-01-02' }), 'confirmed');
});

test('tree dates in words', () => {
  const cases = { '1815-12-03': '3 December 1815', '1815-12': 'December 1815', 1815: '1815', '~1820': 'about 1820', '<1820': 'before 1820', '>1820-05': 'after May 1820', '1916/1917': '1916 or 1917', '192?': '1920s' };
  for (const [d, words] of Object.entries(cases)) assert.equal(b.showDate(d), words);
});

test('reading the text: questions numbered in order, comments not shown but still watched', () => {
  const t = b.readText([
    '// L009 is left out on purpose', '#record("L001", title: [x])[See https://example.com/a // not this L003]',
    '#ask("one", "Who was \\"Nina\\"?", about: ("Q2", "L001"))[Why]', '// #ask("off", "Not asked?")[x]',
    '#ask(\n  "two",\n  "Where?",\n  lines: 3,\n)[Why]', '/* #record("L004")[] */', '#pedigree("pietro-1890", generations: 3)', '#pedigree()',
  ].join('\n'));
  assert.deepEqual(t.questions, [{ n: 1, id: 'one', text: 'Who was "Nina"?', about: ['Q2', 'L001'] }, { n: 2, id: 'two', text: 'Where?', about: [] }]);
  assert.deepEqual(t.records, ['L001']);
  assert.deepEqual([...t.mentioned], ['L009', 'L001', 'L003', 'L004']);
  assert.deepEqual(t.pedigrees, [{ person: 'pietro-1890', generations: 3 }, { person: '', generations: 4 }]);
});

test('mistakes in the text stop the build', () => {
  const bad = text => () => b.gather(project({ ledger: [line('L001', 'A')], text }));
  assert.throws(bad('#record("L002")[]'), /Not in the ledger: L002/);
  assert.throws(bad('#ask("a", [Who?])[x]'), /isn't written as/);
  assert.throws(bad('#ask("a", "Who?")[x] #ask("a", "Where?")[x]'), /share an id: a/);
  assert.throws(bad('#pedigree("nobody")'), /no such person/);
  assert.throws(() => b.gather(project({ ledger: [line('L001', 'A', { crop: 'gone.jpg' })], text: '#record("L001")[]' })), /L001: crop not found/);
  assert.throws(() => b.gather(project({})), /Run: booklet\.mjs init/);
});

test('tree chart: longest line, gaps for a missing parent, living people without their name or dates', () => {
  assert.equal(b.deepest(TREE), 'anna-1990');
  const c = b.pedigree(TREE, '', 4, NOW);
  assert.deepEqual(c.nodes.map(n => [n.gen, n.name, n.state]), [
    [0, 'Living person', 'living'], [1, 'Pietro Rossi', 'proven'], [2, 'Not yet known', 'unknown'], [2, 'Maria Bianchi', 'uncited'], [1, 'Not yet known', 'unknown'],
  ]);
  assert.deepEqual(c.nodes[1].facts, ['born 2 March 1890', 'died about 1950']);
  assert.doesNotMatch(JSON.stringify(c), /Anna|1990/);
  assert.equal(b.pedigree(TREE, 'pietro-1890', 1, NOW).nodes.length, 1);
  assert.equal(b.pedigree({ people: [] }, '', 4, NOW), null);
  assert.deepEqual(b.pedigree(TREE, 'pietro-1890', 5, NOW).nodes[0].facts, ['b. 1890', 'd. about 1950']);
  assert.throws(() => b.pedigree(TREE, '', 6, NOW), /1 to 5/);
});

test('living people: found by whole name, nickname, or a record that cites them', () => {
  const entries = [line('L001', 'Pietro Rossi'), line('L002', 'A child of Pietro'), line('L003', 'x', { verbatim: 'ANNA  ROSSI, daughter' })];
  const tree = { ...TREE, sources: [{ id: 's', title: 'x', ledger: ['L002'], cites: [{ person: 'anna-1990' }] }] };
  const where = text => b.livingNamed({ tree, entries, t: b.readText(text), now: NOW }).map(l => l.where);
  assert.deepEqual(where('Pietro Rossi and Maria Bianchi. Anna, by first name only. #record("L001")[]'), []);
  assert.deepEqual(where('Then Anna\nRossi was born.'), ['the text']);
  assert.deepEqual(where('Then Nina Rossi was born.'), ['the text']);
  assert.deepEqual(where('// Anna Rossi asked us'), []);
  assert.deepEqual(where('#record("L002")[] #record("L003")[]'), ['L002', 'L003']);
  const middle = { people: [{ id: 'm', name: 'Anna Maria Rossi', birth: { date: '1990' } }, { id: 'one', name: 'Anna' }] };
  assert.equal(b.livingNamed({ tree: middle, entries: [], t: b.readText('Anna Rossi, and Anna.'), now: NOW }).length, 1);
  const greek = { people: [{ id: 'g', name: 'Μαρία Παππά', birth: { date: '1990' } }] };
  assert.equal(b.livingNamed({ tree: greek, entries: [], t: b.readText('Η Μαρία Παππά.'), now: NOW }).length, 1);
  assert.throws(() => b.refuseLiving([{ name: 'Anna Rossi', where: 'the text' }]), /Anna Rossi \(the text\)[\s\S]*--living-ok/);
  b.refuseLiving([{ name: 'Anna Rossi', where: 'the text' }], true);
});

test('check: changed records, new finds, and accept', () => {
  const ledger = [line('L001', 'A'), line('L002', 'B', { status: 'rejected' }), line('L003', 'C', { copy_of: 'L001' }), line('L004', 'D')];
  const cfg = project({ ledger, text: '#record("L001")[]' });
  const ids = () => { const c = b.check(cfg); return [c.changed.map(e => e.id), c.fresh.map(e => e.id)]; };
  assert.deepEqual(ids(), [['L001'], ['L004']]);
  assert.equal(b.accept(cfg), 1);
  assert.deepEqual(ids(), [[], []]);
  setLedger(cfg, [{ ...ledger[0], status: 'confirmed' }, ...ledger.slice(1), line('L005', 'E')]);
  assert.deepEqual(ids(), [['L001'], ['L005']]);
  setText(cfg, '#record("L001")[] // L005: another family');
  assert.deepEqual(ids(), [['L001', 'L005'], []]);
});

test('check: a new picture for a record counts as a change', () => {
  const cfg = project({ ledger: [line('L001', 'A', { crop: 'a.png' })], text: '#record("L001")[]' });
  const crop = join(cfg.paths.crops, 'a.png');
  writeFileSync(crop, 'one');
  b.accept(cfg);
  assert.equal(b.check(cfg).changed.length, 0);
  writeFileSync(crop, 'two');
  assert.equal(b.check(cfg).changed.length, 1);
});

test('editions: never replaced, wait for the wording to be checked, and say what is new', () => {
  const ledger = [line('L001', 'Pietro Rossi')];
  const cfg = project({ ledger, tree: { ...TREE, people: TREE.people.slice(0, 2), families: [] }, text: 'TODO #ask("q", "Who?")[] #record("L001")[]' });
  const make = (o = {}) => b.makeEdition(cfg, { compile: noPdf, now: NOW, ...o });
  assert.throws(make, /TODO/);
  setText(cfg, '#ask("q", "Who was his mother?", about: ("Q1",))[] #record("L001")[]');
  assert.throws(make, /L001[\s\S]*accept/);
  b.accept(cfg);
  assert.equal(b.gather(cfg, { now: NOW }).data.new, null); // nothing to compare with yet
  const first = make();
  assert.equal(first.name, '2026-03-14');
  assert.match(readFileSync(first.form, 'utf8'), /edition 2026-03-14[\s\S]*1\. Who was his mother\?/);
  assert.equal(b.gather(cfg, { now: NOW }).data.new.records.length, 0);

  setLedger(cfg, [{ ...ledger[0], status: 'confirmed' }, line('L002', 'B')]);
  writeFileSync(cfg.paths.tree, JSON.stringify(TREE));
  setText(cfg, '#record("L001")[] #record("L002")[]');
  b.accept(cfg);
  assert.deepEqual(b.gather(cfg, { now: NOW }).data.new, {
    since: '14 March 2026', records: [{ id: 'L001', was: 'lead', now: 'confirmed' }, { id: 'L002', was: null, now: 'lead' }], people: ['Maria Bianchi'],
  });
  const second = make({ update: true });
  assert.equal(second.name, '2026-03-14-2');
  assert.equal(second.form, null);
  assert.deepEqual(b.listEditions(cfg), ['2026-03-14', '2026-03-14-2']);
});

test('a failed or refused edition leaves nothing behind', () => {
  const cfg = project({ tree: TREE, text: 'Anna Rossi' });
  assert.throws(() => b.makeEdition(cfg, { compile: noPdf, now: NOW }), /Rossi \(the text\)/);
  setText(cfg, 'Hello');
  assert.throws(() => b.makeEdition(cfg, { compile: () => { throw new Error('no typst'); }, now: NOW }), /no typst/);
  assert.deepEqual(b.listEditions(cfg), []);
});

test('replies: tied to the question as it was asked, then closed with what they became', () => {
  const cfg = project({ ledger: [line('L001', 'A')], text: '#ask("mother", "Who was his mother?", about: ("Q1",))[]' });
  assert.throws(() => b.addReply(cfg, { from: 'Zia Anna', text: 'x', about: '1' }), /No edition has been made/);
  b.makeEdition(cfg, { compile: noPdf, now: NOW });
  setText(cfg, '#ask("other", "Something else?")[] #ask("mother", "Who was his mother?")[]'); // renumbered since
  const r = b.addReply(cfg, { from: 'Zia Anna', text: ' Maria, I think \n', about: '1', how: 'her aunt said', date: '2026-04-01' });
  assert.deepEqual(r, { id: 'F001', date: '2026-04-01', from: 'Zia Anna', edition: '2026-03-14', question: 'mother', asked: 'Who was his mother?', about: ['Q1'], text: 'Maria, I think', how: 'her aunt said', status: 'new' });
  assert.throws(() => b.addReply(cfg, { from: 'Zia Anna', text: 'x', about: '9' }), /has no question 9/);
  assert.throws(() => b.addReply(cfg, { from: 'Zia Anna', text: 'x', about: 'L009' }), /not a question number or a ledger id/);
  assert.throws(() => b.addReply(cfg, { from: 'Zia Anna', text: 'x', edition: '2020-01-01' }), /No edition 2020-01-01/);
  assert.throws(() => b.addReply(cfg, { from: '', text: 'x' }), /who it is from/);
  assert.equal(b.addReply(cfg, { from: 'Zio Pietro', text: 'It says Rosa', about: 'L001' }).id, 'F002');
  assert.equal(b.check(cfg).waiting, 2);
  assert.throws(() => b.closeReply(cfg, 'F001'), /what became of it/);
  assert.throws(() => b.closeReply(cfg, 'F001', { ledger: ['L009'] }), /Not in the ledger: L009/);
  b.closeReply(cfg, 'F001', { ledger: ['L001'], date: '2026-04-02' });
  assert.equal(b.check(cfg).waiting, 1);
  assert.deepEqual(b.readReplies(cfg)[0].ledger, ['L001']);
});

test('command line: a new project with no finds, from init to a reply', () => {
  const cfg = project({ ledger: null });
  assert.match(run(cfg, 'outline').stdout, /Tree: 0 people/);
  assert.match(run(cfg, 'init').stdout, /Started research\/booklet\/booklet\.typ/);
  assert.match(run(cfg, 'init').stderr, /already exists/);
  assert.match(run(cfg, 'check').stdout, /TODO/);
  assert.match(run(cfg, 'reply', '--from', 'Zia Anna', '--text', 'They came by ship').stdout, /Saved F001/);
  assert.match(run(cfg, 'replies').stdout, /F001 .*Zia Anna\n {2}They came by ship/);
  assert.match(run(cfg, 'done', 'F001', '--note', 'already known').stdout, /F001 done/);
  assert.match(run(cfg, 'replies').stdout, /No replies waiting/);
  assert.match(run(cfg, 'replies', '--all').stdout, /Became: already known/);
  for (const args of [[], ['nope'], ['build', '--frm', 'x'], ['done'], ['reply', '--from']]) assert.equal(run(cfg, ...args).status, 1);
});

test('the sample booklet is up to date with its ledger', () => {
  const c = b.check(loadConfig(`${SAMPLE}agentree.json`));
  assert.deepEqual([c.problems, c.changed, c.fresh, c.todo], [[], [], [], false]);
});

// These need Typst. Never through uv, which would download it: tests run without the network.
const typst = findTypst({ offline: true });
const skip = typst ? false : 'Typst is not installed (python3 -m pip install typst)';
const makePdf = (cfg, o = {}) => {
  const g = b.gather(cfg, o);
  const { build } = b.files(cfg);
  const out = join(build, 'booklet.pdf');
  compile(build, b.stage(cfg, g), out, typst);
  assert.equal(readFileSync(out).subarray(0, 5).toString(), '%PDF-');
};

test('PDF: the untouched starter builds, with no ledger or tree', { skip }, () => {
  const cfg = project({ ledger: null });
  b.init(cfg);
  makePdf(cfg);
});

test('PDF: the sample project, as a draft, an update, and an edition after changes', { skip }, () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'agentree-booklet-')));
  cpSync(SAMPLE, dir, { recursive: true });
  const cfg = loadConfig(join(dir, 'agentree.json'));
  makePdf(cfg);
  makePdf(cfg, { update: true });
  b.makeEdition(cfg, { compile: (...a) => compile(...a, typst) });
  writeFileSync(cfg.paths.ledger, readFileSync(cfg.paths.ledger, 'utf8').replace('"status":"lead (', '"needs_user":"judgement","status":"lead ('));
  b.accept(cfg);
  const e = b.makeEdition(cfg, { compile: (...a) => compile(...a, typst), update: true });
  assert.ok(existsSync(e.pdf));
});

test('PDF: a project can bring its own template and photos; a Typst error is passed on', { skip }, () => {
  const cfg = project({ text: '#import "template.typ": *\n#mine\n#read("notes/a.txt")' });
  const { dir } = b.files(cfg);
  mkdirSync(join(dir, 'notes'));
  writeFileSync(join(dir, 'notes/a.txt'), 'hello');
  writeFileSync(join(dir, 'template.typ'), '#let mine = [Mine]');
  makePdf(cfg);
  setText(cfg, '#nothing-here');
  assert.throws(() => makePdf(cfg), /could not make the PDF[\s\S]*nothing-here/);
});

#!/usr/bin/env node
// The family booklet: a printable PDF of the research, and the replies relatives send back.
// How to use it: skills/family-booklet/SKILL.md
// Usage:
//   booklet.mjs outline            what the research holds now, to decide what the booklet should say
//   booklet.mjs init               start the booklet's text (booklet.typ)
//   booklet.mjs build [--update]   make a draft PDF; --update leaves out the questions and reply page
//   booklet.mjs check              what the text hasn't caught up with, and replies waiting
//   booklet.mjs accept             mark the wording as checked against the ledger as it is now
//   booklet.mjs edition [--update] make a dated copy to give people, with a reply form for email
//   booklet.mjs reply --from WHO (--text TEXT | --file FILE) [--about N|LEDGER-ID] [--edition NAME] [--how TEXT]
//                                  save what someone answered; N is the question's number in that edition (default: the last)
//   booklet.mjs replies [--all]    replies not worked in yet
//   booklet.mjs done ID [--ledger L012,L013] [--note TEXT]   mark a reply as worked in
// build and edition stop if the booklet names someone the tree treats as living; --living-ok allows it.
// The folder is paths.booklet from the nearest agentree.json; --config FILE picks another agentree.json.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as b from '../lib/booklet.mjs';
import { loadConfig } from '../lib/config.mjs';
import { livingIds } from '../lib/tree.mjs';
import { compile } from '../lib/typst.mjs';

const USAGE = 'Usage: booklet.mjs outline | init | build [--update] | check | accept | edition [--update] | reply --from WHO (--text TEXT | --file FILE) [--about N|LEDGER-ID] [--edition NAME] [--how TEXT] | replies [--all] | done ID [--ledger IDS] [--note TEXT]   [--living-ok] [--config FILE]';
const FLAGS = ['update', 'living-ok', 'all'];
const VALUES = ['config', 'from', 'text', 'file', 'about', 'edition', 'how', 'ledger', 'note'];

function list(title, entries, max = 20) {
  if (!entries.length) return;
  console.log(`${title} (${entries.length}):`);
  for (const e of entries.slice(0, max)) console.log(`  ${e.id}  ${e.person}: ${e.source}${e.crop ? '  [picture]' : ''}`);
  if (entries.length > max) console.log(`  … and ${entries.length - max} more`);
}

function report(cfg) {
  const c = b.check(cfg);
  if (c.problems.length) throw new Error(c.problems.join('\n'));
  if (c.todo) console.log('The text still has a TODO in it.');
  list('Changed since the wording was last accepted: read it again, then run accept', c.changed);
  list('New finds the text doesn\'t mention', c.fresh);
  if (c.waiting) console.log(`Replies waiting: ${c.waiting}. Run: booklet.mjs replies`);
  if (!c.todo && !c.changed.length && !c.fresh.length && !c.waiting) console.log('The booklet is up to date.');
}

function outline(cfg) {
  const { entries, tree } = b.loadProject(cfg);
  const own = entries.filter(e => !e.copy_of);
  const by = g => own.filter(e => b.grade(e) === g);
  const people = tree.people?.length ?? 0;
  const log = existsSync(cfg.paths.log) ? readFileSync(cfg.paths.log, 'utf8') : '';
  const question = /^\*\*Question:?\*\*:?\s*(.+)$/m.exec(log)?.[1];
  if (question) console.log(`Research question: ${question}`);
  console.log(`Tree: ${people} people, ${livingIds(tree).size} of them treated as living`);
  list('Open questions (waiting on someone)', by('open'));
  list('Confirmed', by('confirmed'));
  list('Leads', by('lead'));
  console.log(`Ruled out: ${by('rejected').length}`);
  const editions = b.listEditions(cfg);
  console.log(`Editions: ${editions.length ? `${editions.length}, the last ${editions.at(-1)}` : 'none yet'}`);
}

try {
  const [cmd, ...args] = process.argv.slice(2);
  const opt = {}, rest = [];
  for (let i = 0; i < args.length; i++) {
    const k = args[i].startsWith('--') ? args[i].slice(2) : null;
    if (k && FLAGS.includes(k)) opt[k] = true;
    else if (k && VALUES.includes(k)) {
      if (args[i + 1] === undefined) throw new Error(`${args[i]} needs a value`);
      opt[k] = args[++i];
    } else if (k) throw new Error(`Unknown option ${args[i]}\n${USAGE}`);
    else rest.push(args[i]);
  }
  if (rest.length !== (cmd === 'done' ? 1 : 0)) throw new Error(USAGE);
  const cfg = opt.config ? loadConfig(opt.config) : loadConfig();

  if (cmd === 'outline') outline(cfg);
  else if (cmd === 'init') console.log(`Started ${b.shown(cfg, b.init(cfg))}`);
  else if (cmd === 'build') {
    const g = b.gather(cfg, { update: opt.update });
    b.refuseLiving(g.living, opt['living-ok']);
    const { build } = b.files(cfg);
    const out = join(build, 'booklet.pdf');
    compile(build, b.stage(cfg, g), out);
    console.log(`Draft: ${b.shown(cfg, out)}`);
    report(cfg);
  } else if (cmd === 'check') report(cfg);
  else if (cmd === 'accept') console.log(`Wording marked as checked against ${b.accept(cfg)} ledger lines.`);
  else if (cmd === 'edition') {
    const e = b.makeEdition(cfg, { compile, update: opt.update, livingOk: opt['living-ok'] });
    console.log(`Edition ${e.name}: ${b.shown(cfg, e.pdf)}`);
    if (e.form) console.log(`Reply form for email: ${b.shown(cfg, e.form)}`);
  } else if (cmd === 'reply') {
    if ((opt.text === undefined) === (opt.file === undefined)) throw new Error('Give the reply as --text or --file.');
    const text = opt.text ?? readFileSync(opt.file, 'utf8');
    const r = b.addReply(cfg, { ...opt, text });
    console.log(`Saved ${r.id}${r.asked ? `, answering "${r.asked}"` : ''}`);
  } else if (cmd === 'replies') {
    const all = b.readReplies(cfg).filter(r => opt.all || r.status === 'new');
    if (!all.length) console.log(opt.all ? 'No replies yet.' : 'No replies waiting.');
    for (const r of all) {
      console.log(`${r.id}  ${r.date}  ${r.from}${r.edition ? `  (edition ${r.edition})` : ''}${r.status === 'done' ? '  done' : ''}`);
      if (r.asked) console.log(`  Asked: ${r.asked}`);
      if (r.about?.length) console.log(`  About: ${r.about.join(', ')}`);
      console.log(`  ${r.text.replace(/\n/g, '\n  ')}`);
      if (r.how) console.log(`  How they know: ${r.how}`);
      if (r.status === 'done') console.log(`  Became: ${[r.ledger?.join(', '), r.note].filter(Boolean).join('; ')}`);
    }
  } else if (cmd === 'done') {
    const r = b.closeReply(cfg, rest[0], { ledger: opt.ledger?.split(/[\s,]+/).filter(Boolean), note: opt.note });
    console.log(`${r.id} done`);
  } else throw new Error(USAGE);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}

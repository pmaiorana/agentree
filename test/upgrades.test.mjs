import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { latest, parseNotes, pending, pendingMessage, readNotes, setUpgrades } from '../lib/upgrades.mjs';
import { init } from '../lib/init.mjs';
import { hookOutput } from '../bin/upgrade.mjs';

const CLI = fileURLToPath(new URL('../bin/upgrade.mjs', import.meta.url));
const dir = () => mkdtempSync(join(tmpdir(), 'upgrades-'));

test('parseNotes reads "## N. Title" sections; pending is what comes after the recorded number', () => {
  const notes = parseNotes('# Upgrading\n\nintro\n\n## 1. First\n\nDo a.\n\n## 2. Second\n\nDo b.\n');
  assert.deepEqual(notes, [{ n: 1, title: 'First', body: 'Do a.' }, { n: 2, title: 'Second', body: 'Do b.' }]);
  assert.equal(latest(notes), 2);
  assert.deepEqual(pending(notes, 1).map(x => x.n), [2]);
  assert.deepEqual(pending(notes).map(x => x.n), [1, 2]);
  assert.equal(pendingMessage(notes, 2), null);
  assert.match(pendingMessage(notes, 0, '/p'), /2 upgrade note\(s\).*1\. First; 2\. Second.*"\/p\/bin\/upgrade.mjs" check/);
});

test('the shipped notes parse, numbered 1, 2, 3 in order', () => {
  const notes = readNotes();
  assert.ok(notes.length >= 1);
  assert.deepEqual(notes.map(x => x.n), notes.map((_, i) => i + 1));
});

test('setUpgrades changes only that line, or adds it, and keeps the rest of the file as written', () => {
  const d = dir();
  const f = join(d, 'agentree.json');
  const original = '{\n    "surnames": [ { "name": "Rossi", "variants": ["Russo"] } ],\n    "browser": "chrome"\n}\n';
  writeFileSync(f, original);
  setUpgrades(f, 1);
  assert.equal(readFileSync(f, 'utf8'), '{\n    "upgrades": 1,\n    "surnames": [ { "name": "Rossi", "variants": ["Russo"] } ],\n    "browser": "chrome"\n}\n');
  setUpgrades(f, 3);
  assert.equal(readFileSync(f, 'utf8'), original.replace('{\n', '{\n    "upgrades": 3,\n'));
  writeFileSync(f, '{}\n');
  setUpgrades(f, 2);
  assert.deepEqual(JSON.parse(readFileSync(f, 'utf8')), { upgrades: 2 });
  writeFileSync(f, '{ "browser": "none" }');
  setUpgrades(f, 1);
  assert.deepEqual(JSON.parse(readFileSync(f, 'utf8')), { upgrades: 1, browser: 'none' });
});

test('a new project starts with every note handled', () => {
  const d = dir();
  init(d, { today: '2026-01-02' });
  assert.equal(JSON.parse(readFileSync(join(d, 'agentree.json'), 'utf8')).upgrades, latest(readNotes()));
  assert.equal(hookOutput({ cwd: d }, {}), null);
});

test('hook: an older project is told; outside a project and in unattended runs it is silent', () => {
  const d = dir();
  writeFileSync(join(d, 'agentree.json'), '{}');
  const out = hookOutput({ cwd: d }, {});
  assert.equal(out.hookSpecificOutput.hookEventName, 'SessionStart');
  assert.match(out.hookSpecificOutput.additionalContext, /upgrade note/);
  assert.match(out.systemMessage, /upgrade note/);
  assert.equal(hookOutput({ cwd: d }, { AGENTREE_UNATTENDED: '1' }), null);
  assert.equal(hookOutput({ cwd: tmpdir() }, {}), null);
});

test('CLI: check, done, hook', () => {
  const d = dir();
  const cfg = join(d, 'agentree.json');
  writeFileSync(cfg, '{\n  "browser": "safari"\n}\n');
  const run = (...a) => spawnSync(process.execPath, [CLI, ...a, '--config', cfg], { encoding: 'utf8' });
  let r = run('check');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /## 1\. /);
  assert.doesNotMatch(r.stdout, /<plugin>/);
  assert.equal(run('done', '999').status, 1);
  const last = latest(readNotes());
  r = run('done', String(last));
  assert.match(r.stdout, /up to date/);
  assert.equal(JSON.parse(readFileSync(cfg, 'utf8')).upgrades, last);
  assert.match(run('check').stdout, /Up to date/);
  assert.match(run('done', '1').stdout, /Already handled/);
  r = spawnSync(process.execPath, [CLI, 'hook'], { input: JSON.stringify({ cwd: d }), encoding: 'utf8' });
  assert.equal(r.stdout, '');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { accessProblem, checkItem, placeOf, readVisits, render } from '../lib/visits.mjs';
import { NOT_AN_ANSWER } from '../lib/fsaccess.mjs';

const CLI = fileURLToPath(new URL('../bin/visits.mjs', import.meta.url));
const item = o => ({ id: 'V1', film: '4012345', image: 12, access: 'FamilySearch Center only', checked: '2026-01-02', purpose: 'Rossi marriage', status: 'open', ...o });

test('placeOf: where each level can be seen; accessProblem refuses errors, open and staff', () => {
  assert.equal(placeOf('Affiliate library OK'), 'affiliate');
  assert.equal(placeOf('FamilySearch Center only, view only'), 'center');
  assert.equal(placeOf('FamilySearch Center or member'), 'center');
  assert.equal(placeOf('Church member only'), 'member');
  assert.equal(placeOf('Restricted (roles: X)'), 'other');
  assert.equal(accessProblem('FamilySearch Center only'), null);
  for (const a of [NOT_AN_ANSWER.firewall, NOT_AN_ANSWER.signedOut]) assert.match(accessProblem(a), /sign-in or temporary error/);
  assert.match(accessProblem('Open online'), /download it/);
  assert.match(accessProblem('Staff only'), /no public access/);
  assert.match(accessProblem('who knows'), /Unknown access/);
});

test('checkItem: fields, and done needs a file', () => {
  assert.deepEqual(checkItem(item()), []);
  const p = checkItem(item({ id: 'x', film: 12, image: 0, checked: 'today', purpose: ' ', status: 'later' }));
  assert.equal(p.length, 6);
  assert.deepEqual(checkItem(item({ status: 'done' })), ['a done item needs file: the archived image']);
  assert.deepEqual(checkItem(item({ of: 5 })), ["of must be the film's image count"]);
});

test('render: open items by place, then film with leading zeros, img X of N', () => {
  const md = render([
    item({ id: 'V1', image: 30, of: 800 }),
    item({ id: 'V2', image: 7, of: 800, ledger: 'L3' }),
    item({ id: 'V3', film: '123', image: 1, access: 'Affiliate library OK' }),
    item({ id: 'V4', image: 9, status: 'dropped' }),
  ], { date: '2026-01-02' });
  assert.match(md, /3 image\(s\) on 2 film\(s\)/);
  assert.ok(md.indexOf('## Affiliate library') < md.indexOf('## FamilySearch Center'));
  assert.match(md, /### DGS 004012345/);
  assert.match(md, /### DGS 000000123/);
  assert.ok(md.indexOf('img 7 of 800') < md.indexOf('img 30 of 800'));
  assert.match(md, /Rossi marriage \(L3\)/);
  assert.doesNotMatch(md, /V4/);
  assert.match(render([item({ status: 'dropped' })], { all: true }), /dropped/);
});

test('readVisits reports bad lines and repeated ids', () => {
  const dir = mkdtempSync(join(tmpdir(), 'visits-'));
  const f = join(dir, 'v.jsonl');
  writeFileSync(f, `${JSON.stringify(item())}\n{bad\n${JSON.stringify(item())}\n`);
  const { items, errors } = readVisits(f);
  assert.equal(items.length, 2);
  assert.equal(errors.length, 2);
  assert.deepEqual(readVisits(join(dir, 'none.jsonl')), { items: [], errors: [] });
});

test('CLI: add, list, export, file, drop', () => {
  const dir = mkdtempSync(join(tmpdir(), 'visits-cli-'));
  writeFileSync(join(dir, 'agentree.json'), '{}');
  const film = join(dir, 'research/archive/familysearch/4012345');
  mkdirSync(film, { recursive: true });
  writeFileSync(join(film, 'images.txt'), Array.from({ length: 40 }, (_, i) => `3:1:A${i}`).join('\n') + '\n');
  const run = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: dir, encoding: 'utf8' });

  let r = run('add', '004012345', '12-13', '--access', NOT_AN_ANSWER.firewall, '--purpose', 'x');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /not a restriction/);
  r = run('add', '004012345', '12-13', '--access', 'FamilySearch Center only, view only', '--purpose', 'Rossi baptism', '--ledger', 'L7');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /added V1, V2/);
  assert.match(run('add', '4012345', '13', '--access', 'FamilySearch Center only', '--purpose', 'y').stdout, /already on the list as V2/);
  const lines = readFileSync(join(dir, 'research/visits.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
  assert.equal(lines[0].of, 40);

  assert.match(run('list').stdout, /img 12 of 40 \| Rossi baptism \(L7\)/);
  r = run('export');
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(join(dir, 'research/visit-list.md')));

  const photo = join(dir, 'IMG_0001.JPEG');
  writeFileSync(photo, 'jpeg bytes');
  r = run('file', photo, 'V1');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Look for: Rossi baptism \(ledger L7\)/);
  assert.equal(readFileSync(join(film, '4012345-12.jpg'), 'utf8'), 'jpeg bytes');
  assert.ok(existsSync(photo));
  assert.match(run('file', photo, 'V1').stderr, /V1 is done/);
  assert.match(run('file', join(dir, 'notes.txt'), 'V2').stderr, /not found/);

  r = run('drop', 'V2', 'online in another collection');
  assert.equal(r.status, 0, r.stderr);
  assert.match(run('list').stdout, /Nothing to see in person/);
  assert.match(run('check').stdout, /2 item\(s\) OK, 0 open/);
});

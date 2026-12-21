import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { accessProblem, checkItem, fetchable, frame, inOrder, placeOf, readVisits, render } from '../lib/visits.mjs';
import { NOT_AN_ANSWER } from '../lib/fsaccess.mjs';

const CLI = fileURLToPath(new URL('../bin/visits.mjs', import.meta.url));
const FAKE_FS = fileURLToPath(new URL('./fixtures/fake-familysearch.mjs', import.meta.url));
const item = o => ({ id: 'V1', film: '4012345', image: 12, access: 'FamilySearch Center only', checked: '2026-01-02', purpose: 'Rossi marriage', status: 'open', ...o });

test('placeOf and accessProblem: real restrictions and "not checked" only', () => {
  assert.equal(placeOf('Affiliate library OK'), 'affiliate');
  assert.equal(placeOf('FamilySearch Center only, view only'), 'center');
  assert.equal(placeOf('FamilySearch Center or member'), 'center');
  assert.equal(placeOf('Church member only'), 'member');
  assert.equal(placeOf('Restricted (roles: X)'), 'other');
  assert.equal(placeOf('not checked'), 'unchecked');
  assert.equal(accessProblem('FamilySearch Center only'), null);
  for (const a of [NOT_AN_ANSWER.firewall, NOT_AN_ANSWER.signedOut]) assert.match(accessProblem(a), /sign-in or temporary error/);
  assert.match(accessProblem('Open online'), /download it/);
  assert.match(accessProblem('Staff only'), /no public access/);
  assert.match(accessProblem('who knows'), /Unknown access/);
});

test('checkItem: one image, a range, a whole film or an ARK', () => {
  assert.deepEqual(checkItem(item()), []);
  assert.deepEqual(checkItem(item({ image: undefined })), []);
  assert.deepEqual(checkItem(item({ to: 20, of: 40 })), []);
  assert.deepEqual(checkItem(item({ film: undefined, image: undefined, ark: '3:1:ABCD-1234' })), []);
  assert.deepEqual(checkItem(item({ film: undefined, image: undefined })), ['give film or ark']);
  assert.deepEqual(checkItem(item({ image: undefined, ark: '3:1:AB' })), ['give film or ark, not both']);
  assert.deepEqual(checkItem(item({ to: 12 })), ['to must be an image number above image']);
  assert.deepEqual(checkItem(item({ to: 20, of: 15 })), ["of must be the film's image count"]);
  assert.deepEqual(checkItem(item({ priority: 9 })), ['priority must be 1 (first) to 5']);
  assert.deepEqual(checkItem(item({ status: 'done' })), ['a done item needs file: where it was archived']);
  assert.equal(checkItem(item({ id: 'x', film: 12, checked: 'today', purpose: ' ', status: 'later' })).length, 5);
});

test('fetchable: downloadable at a Center or library; view only and member-only never', () => {
  assert.ok(fetchable(item()));
  assert.ok(!fetchable(item(), 'affiliate'));
  assert.ok(fetchable(item({ access: 'Affiliate library OK' }), 'affiliate'));
  assert.ok(fetchable(item({ access: 'not checked' }), 'affiliate'));
  assert.ok(!fetchable(item({ access: 'FamilySearch Center only, view only' })));
  assert.ok(!fetchable(item({ access: 'Church member only' })));
  assert.ok(!fetchable(item({ status: 'done', file: 'x' })));
});

test('inOrder: priority first, then the order added; frame says what to open', () => {
  const vs = [item({ id: 'V1' }), item({ id: 'V2', priority: 1 }), item({ id: 'V3', priority: 5 }), item({ id: 'V4' })];
  assert.deepEqual(inOrder(vs).map(v => v.id), ['V2', 'V1', 'V4', 'V3']);
  assert.equal(frame(item({ of: 800 })), 'img 12 of 800');
  assert.equal(frame(item({ to: 14 })), 'img 12-14');
  assert.equal(frame(item({ image: undefined, of: 800 })), 'whole film (800 images)');
  assert.equal(frame({ ark: '3:1:AB' }), 'image 3:1:AB');
});

test('render: by place, then film with leading zeros, download or photograph', () => {
  const md = render([
    item({ id: 'V1', image: 30, of: 800 }),
    item({ id: 'V2', image: 7, of: 800, ledger: 'L3', priority: 1, access: 'FamilySearch Center only, view only' }),
    item({ id: 'V3', film: '123', image: 1, access: 'Affiliate library OK' }),
    item({ id: 'V4', image: 9, status: 'dropped' }),
    item({ id: 'V5', film: undefined, image: undefined, ark: '3:1:AB', access: 'not checked' }),
  ], { date: '2026-01-02' });
  assert.match(md, /4 item\(s\)/);
  assert.ok(md.indexOf('## Affiliate library') < md.indexOf('## FamilySearch Center'));
  assert.match(md, /### DGS 004012345/);
  assert.match(md, /### DGS 000000123/);
  assert.match(md, /## Access not checked[\s\S]*Single images/);
  assert.ok(md.indexOf('img 7 of 800') < md.indexOf('img 30 of 800'));
  assert.match(md, /img 7 of 800 \| Rossi marriage \(L3\) \| photograph/);
  assert.match(md, /img 30 of 800 \| Rossi marriage \| download/);
  assert.doesNotMatch(md, /V4/);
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

function project() {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'visits-cli-')));
  writeFileSync(join(dir, 'agentree.json'), '{}');
  const film = join(dir, 'research/archive/familysearch/4012345');
  mkdirSync(film, { recursive: true });
  writeFileSync(join(film, 'images.txt'), Array.from({ length: 40 }, (_, i) => `3:1:A${i}`).join('\n') + '\n');
  const log = join(dir, 'fs.log');
  const run = (a, env = {}) => spawnSync(process.execPath, [CLI, ...a], { cwd: dir, encoding: 'utf8', env: { ...process.env, AGENTREE_FS_CLI: FAKE_FS, FAKE_FS_LOG: log, ...env } });
  const lines = () => readFileSync(join(dir, 'research/visits.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
  return { dir, film, log, run, lines };
}

test('CLI: add, priority, list, export, file, drop', () => {
  const { dir, film, run, lines } = project();
  let r = run(['add', '004012345', '12-13', '--access', NOT_AN_ANSWER.firewall, '--purpose', 'x']);
  assert.match(r.stderr, /not a restriction/);
  r = run(['add', '004012345', '12-13', '--access', 'FamilySearch Center only, view only', '--purpose', 'Rossi baptism', '--ledger', 'L7']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /added V1 \(img 12-13 of 40\)/);
  assert.match(run(['add', '4012345', '12-13', '--access', 'FamilySearch Center only', '--purpose', 'y']).stderr, /Already on the list as V1/);
  assert.equal(run(['add', '--ark', '3:1:ABCD-1234', '--access', 'not checked', '--purpose', 'Bianchi death', '--priority', '1']).status, 0);
  assert.deepEqual(lines().map(v => [v.id, v.to ?? v.ark]), [['V1', 13], ['V2', '3:1:ABCD-1234']]);
  assert.equal(run(['priority', 'V1', '2']).status, 0);
  assert.equal(run(['priority', 'V1', '7']).status, 1);

  assert.match(run(['list']).stdout, /img 12-13 of 40 \| Rossi baptism \(L7\) \| photograph/);
  assert.equal(run(['export']).status, 0);
  assert.ok(existsSync(join(dir, 'research/visit-list.md')));

  const photo = join(dir, 'IMG_0001.JPEG');
  writeFileSync(photo, 'jpeg bytes');
  assert.match(run(['file', photo, 'V1']).stderr, /Say which image of V1/);
  assert.match(run(['file', photo, 'V1', '20']).stderr, /Say which image of V1/);
  r = run(['file', photo, 'V1', '12']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /V1 stays open for its other images/);
  assert.equal(readFileSync(join(film, '4012345-12.jpg'), 'utf8'), 'jpeg bytes');
  r = run(['file', photo, 'V1', '13']);
  assert.match(r.stdout, /V1 done/);
  assert.match(r.stdout, /Look for: Rossi baptism \(ledger L7\)/);
  assert.ok(existsSync(photo));
  assert.match(run(['file', photo, 'V1', '13']).stderr, /V1 is done/);

  assert.equal(run(['drop', 'V2', 'online in another collection']).status, 0);
  assert.match(run(['list']).stdout, /Nothing to get in person/);
  assert.match(run(['check']).stdout, /2 item\(s\) OK, 0 open/);
});

test('CLI fetch: downloadable items in priority order; view only left for the printed list; stops on a 429', () => {
  const { dir, run, lines, log } = project();
  const add = (...a) => assert.equal(run(['add', ...a]).status, 0);
  add('4012345', '3', '--access', 'FamilySearch Center only', '--purpose', 'a');
  add('7777', '--access', 'FamilySearch Center only', '--purpose', 'whole film', '--priority', '1');
  add('4012345', '5', '--access', 'FamilySearch Center only, view only', '--purpose', 'view only');
  add('--ark', '3:1:ABCD-1234', '--access', 'Church member only', '--purpose', 'member');
  add('4012345', '8-9', '--access', 'Affiliate library OK', '--purpose', 'range');

  let r = run(['fetch', '--dry-run']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /3 item\(s\) would be fetched/);
  assert.equal(existsSync(log), false);
  assert.match(run(['fetch', '--dry-run', '--at', 'affiliate']).stdout, /1 item\(s\) would be fetched/);

  r = run(['fetch']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(readFileSync(log, 'utf8').trim().split('\n').map(l => l.replace(/ --config.*/, '')), [
    'film 7777', 'get 7777 1 5', 'get 4012345 3 3', 'get 4012345 8 9']);
  assert.match(r.stdout, /fetched 3 \(V2, V1, V5\)/);
  assert.match(r.stdout, /2 open item\(s\) can't be downloaded here/);
  const done = lines().filter(v => v.status === 'done');
  assert.deepEqual(done.map(v => v.id), ['V1', 'V2', 'V5']);
  assert.equal(done[1].file, join(dir, 'research/archive/familysearch/7777'));

  add('8888', '--access', 'FamilySearch Center only', '--purpose', 'slow down');
  add('4012345', '20', '--access', 'FamilySearch Center only', '--purpose', 'after');
  r = run(['fetch'], { FAKE_FS_429: '8888' });
  assert.match(r.stdout, /Stopped: FamilySearch asked to slow down/);
  assert.match(r.stdout, /not fetched 1 \(V6\)/);
  assert.equal(lines().find(v => v.id === 'V7').status, 'open');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, mkdirSync, rmSync, writeFileSync, realpathSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { archiveFiles, buildManifest, imagePath, listVolumes, missing, parseManifest, ranges, sha256, verifyManifest, volumeImages } from '../lib/archive.mjs';
import { loadConfig } from '../lib/config.mjs';

function archive() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'agentree-')));
  const vol = join(root, 'familysearch', '1234567');
  mkdirSync(vol, { recursive: true });
  for (const n of [1, 2, 3, 7, 10]) writeFileSync(join(vol, `1234567-${n}.jpg`), '');
  writeFileSync(join(vol, 'm3-4.jpg'), '');
  writeFileSync(join(vol, 'images.txt'), '');
  writeFileSync(join(vol, 'notes.txt'), '');
  mkdirSync(join(root, 'familysearch', 'by-id'));
  writeFileSync(join(root, 'familysearch', 'by-id', 'ABCD-EFG.jpg'), '');
  return { root, vol };
}

test('ranges', () => {
  assert.equal(ranges([9, 1, 2, 3, 7, 10, 2]), '1-3, 7, 9-10');
  assert.equal(ranges([]), '');
});

test('imagePath', () => {
  assert.equal(imagePath('/a', 'fs', '123', 5), join('/a', 'fs', '123', '123-5.jpg'));
  assert.equal(imagePath('/a', 'fs', 'deaths', 5, { prefix: 'm3', ext: 'png' }), join('/a', 'fs', 'deaths', 'm3-5.png'));
});

test('volumeImages, with and without a prefix', () => {
  const { vol } = archive();
  assert.deepEqual([...volumeImages(vol).keys()].sort((a, b) => a - b), [1, 2, 3, 4, 7, 10]);
  assert.deepEqual([...volumeImages(vol, '1234567').keys()].sort((a, b) => a - b), [1, 2, 3, 7, 10]);
  assert.equal(volumeImages(join(vol, 'nope')).size, 0);
});

test('missing', () => {
  const { vol } = archive();
  assert.deepEqual(missing(vol, 1, 8, '1234567'), [4, 5, 6, 8]);
});

test('listVolumes', () => {
  const { root } = archive();
  assert.deepEqual(listVolumes(root), [
    { site: 'familysearch', volume: '1234567', images: 6, list: true },
    { site: 'familysearch', volume: 'by-id', images: 1, list: false },
  ]);
});

test('config expands ~ and keeps absolute paths', () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'agentree-')));
  writeFileSync(join(dir, 'agentree.json'), JSON.stringify({ paths: { archive: '~/Research/archive', log: '/x/LOG.md' } }));
  const cfg = loadConfig(join(dir, 'agentree.json'));
  assert.equal(cfg.paths.archive, join(homedir(), 'Research/archive'));
  assert.equal(cfg.paths.log, resolve(dir, '/x/LOG.md'));
});

test('CLI', () => {
  const { root } = archive();
  const cli = fileURLToPath(new URL('../bin/archive.mjs', import.meta.url));
  const run = (...a) => spawnSync('node', [cli, ...a, '--root', root], { encoding: 'utf8' });
  assert.match(run('list').stdout, /familysearch\/1234567 \| 6 images \| images.txt/);
  assert.equal(run('have', 'familysearch/1234567', '1234567').stdout.trim(), '5 images: 1-3, 7, 10');
  assert.equal(run('missing', 'familysearch/1234567', '1', '10', '1234567').stdout.trim(), '5 missing: 4-6, 8-9');
  assert.equal(run('path', 'familysearch/1234567', '4').stdout.trim(), join(root, 'familysearch/1234567/1234567-4.jpg'));
  assert.equal(run('have', 'familysearch').status, 1);
  assert.equal(run('missing', 'familysearch/1234567', '5', '2').status, 1);
});

test('manifest: every file with its SHA-256; verify finds missing, changed and extra files in a backup', () => {
  const { root } = archive();
  writeFileSync(join(root, '.DS_Store'), 'x');
  const text = buildManifest(root);
  const { entries, errors } = parseManifest(text);
  assert.deepEqual(errors, []);
  assert.deepEqual([...entries.keys()], archiveFiles(root));
  assert.ok(!entries.has('.DS_Store'));
  assert.equal(entries.get('familysearch/1234567/images.txt'), sha256(join(root, 'familysearch/1234567/images.txt')));
  assert.match(text, /^[0-9a-f]{64} {2}\S/);

  const backup = mkdtempSync(join(tmpdir(), 'backup-'));
  cpSync(root, backup, { recursive: true });
  assert.deepEqual(verifyManifest(backup, entries).missing, []);
  const [first, second] = entries.keys();
  rmSync(join(backup, first));
  writeFileSync(join(backup, second), 'changed');
  writeFileSync(join(backup, 'new.jpg'), 'x');
  const v = verifyManifest(backup, entries);
  assert.deepEqual([v.missing, v.changed, v.extra], [[first], [second], ['new.jpg']]);
  assert.equal(v.ok.length, entries.size - 2);
  assert.match(parseManifest('nope\n').errors[0], /line 1/);

  const cli = fileURLToPath(new URL('../bin/archive.mjs', import.meta.url));
  const file = join(backup, '..', `${basename(backup)}.sha256`);
  let r = spawnSync('node', [cli, 'manifest', file, '--root', root], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(spawnSync('node', [cli, 'verify', file, '--root', root], { encoding: 'utf8' }).status, 0);
  r = spawnSync('node', [cli, 'verify', file, '--root', backup], { encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stdout, /1 missing/);
  assert.match(r.stdout, /1 changed/);
});

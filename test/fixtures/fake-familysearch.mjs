#!/usr/bin/env node
// Stands in for bin/familysearch.mjs in visits.mjs fetch tests. Archive: research/archive under the config's folder.
// FAKE_FS_LOG: a file each call is appended to. FAKE_FS_429: a film or ARK that answers "slow down" (exit 3).
// FAKE_FS_REFUSE: a film whose images are refused (exit 1).
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const args = process.argv.slice(2);
const c = args.indexOf('--config');
if (c < 0) process.exit(0); // run on its own by node --test
const root = join(dirname(args[c + 1]), 'research/archive/familysearch');
args.splice(c, 2);
const [cmd, a, b, d] = args;
if (process.env.FAKE_FS_LOG) appendFileSync(process.env.FAKE_FS_LOG, `${args.join(' ')}\n`);
if (a === process.env.FAKE_FS_429) process.exit(3);
if (a === process.env.FAKE_FS_REFUSE) process.exit(1);
if (cmd === 'film') {
  mkdirSync(join(root, a), { recursive: true });
  writeFileSync(join(root, a, 'images.txt'), Array.from({ length: 5 }, (_, i) => `3:1:F${i}`).join('\n') + '\n');
} else if (cmd === 'get') {
  for (let n = Number(b); n <= Number(d); n++) writeFileSync(join(root, a, `${a}-${n}.jpg`), 'img');
} else if (cmd === 'ark') {
  mkdirSync(dirname(b), { recursive: true });
  writeFileSync(b, 'img');
}

#!/usr/bin/env node
// Upgrade notes for an existing project (UPGRADING.md).
// Usage:
//   upgrade.mjs check     the notes this project hasn't handled yet, in full
//   upgrade.mjs done N    record note N (and those before it) as handled, in agentree.json
//   upgrade.mjs hook      SessionStart hook: tells the agent when notes are waiting; silent otherwise
// The project is the nearest agentree.json; --config FILE picks another.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findConfig, loadConfig } from '../lib/config.mjs';
import { latest, pending, pendingMessage, readNotes, setUpgrades } from '../lib/upgrades.mjs';

const PLUGIN = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Hook output for a session starting in `cwd`, or null.
export function hookOutput(input, env = process.env) {
  if (env.AGENTREE_UNATTENDED === '1') return null;
  const file = findConfig(input?.cwd ?? process.cwd());
  if (!file) return null;
  const notes = readNotes();
  const msg = pendingMessage(notes, loadConfig(file).upgrades, PLUGIN);
  if (!msg) return null;
  const n = pending(notes, loadConfig(file).upgrades).length;
  return {
    systemMessage: `agentree: ${n} upgrade note(s) for this project; the agent will go over them with you.`,
    hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: msg },
  };
}

function fail(msg) {
  console.error(msg);
  process.exit(1);
}

function main() {
  const args = process.argv.slice(2);
  const c = args.indexOf('--config');
  const configFile = c >= 0 ? args.splice(c, 2)[1] : findConfig();
  const [cmd, arg] = args;

  if (cmd === 'hook') {
    try {
      const out = hookOutput(JSON.parse(readFileSync(0, 'utf8') || '{}'));
      if (out) console.log(JSON.stringify(out));
    } catch { /* never get in the way */ }
    return;
  }
  if (!configFile) fail('No agentree.json found in this folder or any parent.');
  let cfg;
  try { cfg = loadConfig(configFile); } catch (e) { fail(e.message); }
  const notes = readNotes();

  if (cmd === 'check' && !arg) {
    const p = pending(notes, cfg.upgrades);
    if (!p.length) return console.log(`Up to date (upgrade note ${cfg.upgrades} of ${latest(notes)}).`);
    console.log(`${p.length} upgrade note(s) for ${cfg.file}. Ask the user before changing anything; after each, run: upgrade.mjs done N\n`);
    for (const x of p) console.log(`## ${x.n}. ${x.title}\n\n${x.body.replaceAll('<plugin>', PLUGIN)}\n`);
  } else if (cmd === 'done' && /^\d+$/.test(arg ?? '')) {
    const n = Number(arg);
    if (!notes.some(x => x.n === n)) fail(`No upgrade note ${n}. Notes: 1-${latest(notes)}`);
    if (n <= cfg.upgrades) return console.log(`Already handled (upgrades: ${cfg.upgrades}).`);
    setUpgrades(cfg.file, n);
    const left = pending(notes, n).length;
    console.log(`upgrades: ${n} in ${cfg.file}${left ? `; ${left} note(s) left` : '; up to date'}. Commit agentree.json.`);
  } else {
    fail('Usage: upgrade.mjs check | done N | hook   [--config FILE]');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

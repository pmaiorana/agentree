// Upgrade notes: changes to agentree that need something done to an existing project (UPGRADING.md).
// A project's agentree.json records the last note it has handled as "upgrades": N.
import { readFileSync, writeFileSync } from 'node:fs';

export const NOTES_FILE = new URL('../UPGRADING.md', import.meta.url);

// Notes as [{ n, title, body }], in order. Headings are "## N. Title".
export function parseNotes(text) {
  const notes = [];
  for (const part of text.replace(/\r\n/g, '\n').split(/^## /m).slice(1)) {
    const m = /^(\d+)\.\s+(.+)\n([\s\S]*)$/.exec(part);
    if (m) notes.push({ n: Number(m[1]), title: m[2].trim(), body: m[3].trim() });
  }
  return notes;
}

export const readNotes = () => parseNotes(readFileSync(NOTES_FILE, 'utf8'));
export const latest = notes => notes.reduce((m, x) => Math.max(m, x.n), 0);

// Notes after the project's recorded number (none recorded: all of them).
export const pending = (notes, upgrades = 0) => notes.filter(x => x.n > upgrades);

// Sets "upgrades" in agentree.json, changing only that line (or adding it after the opening brace).
export function setUpgrades(file, n) {
  const text = readFileSync(file, 'utf8');
  let out;
  if (/"upgrades"\s*:\s*\d+/.test(text)) out = text.replace(/("upgrades"\s*:\s*)\d+/, `$1${n}`);
  else if (!Object.keys(JSON.parse(text)).length) out = `{ "upgrades": ${n} }\n`;
  else {
    const indent = /\{\s*\n([ \t]+)"/.exec(text)?.[1] ?? '  ';
    out = text.replace(/\{\s*/, `{\n${indent}"upgrades": ${n},\n${indent}`);
  }
  JSON.parse(out);
  writeFileSync(file, out);
}

// What the agent is told when notes are waiting; null when none are.
export function pendingMessage(notes, upgrades = 0, plugin = '<plugin>') {
  const p = pending(notes, upgrades);
  if (!p.length) return null;
  return `agentree has ${p.length} upgrade note(s) for this project: ${p.map(x => `${x.n}. ${x.title}`).join('; ')}. ` +
    `Run \`node "${plugin}/bin/upgrade.mjs" check\` to read them, and offer them to the user before research. ` +
    'Ask before changing anything; run `upgrade.mjs done N` after each.';
}

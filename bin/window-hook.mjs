#!/usr/bin/env node
// SessionEnd hook (Claude Code, and Codex if it runs SessionEnd hooks): when a session ends, closes its
// agentree window in Safari and Chrome (the tabs agentree marked or opened on archive sites; tabs the user
// opened there stay). Skips /clear: the session goes on after it. Silent, never blocks.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { chrome } from '../lib/chrome.mjs';
import { safari } from '../lib/safari.mjs';
import { sessionPid, stateFile, windowStore } from '../lib/tabs.mjs';

// Closes the session's windows. `browsers` are safari()/chrome() for that session. Returns what closed.
export function hookClose(input, browsers) {
  if (input?.reason === 'clear') return [];
  const out = [];
  for (const b of browsers) {
    try { const r = b.close(); if (r) out.push({ browser: b.name, ...r }); } catch { /* never get in the way */ }
  }
  return out;
}

function main() {
  try {
    const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
    const session = sessionPid();
    if (!session) return 0;
    hookClose(input, [
      safari({ store: windowStore(stateFile('safari-window.json'), { session }) }),
      chrome({ store: windowStore(stateFile('chrome-window.json'), { session }) }),
    ]);
  } catch { /* never get in the way */ }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(main());

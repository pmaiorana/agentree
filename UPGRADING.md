# Upgrading a project

Changes to agentree that need something done to an existing research project. Each project's `agentree.json` records the last note it has handled (`"upgrades": N`); at the start of a session agentree offers the notes after it. Notes are for the agent: each says how to tell whether it applies, then what to do. Ask the user before changing anything, then run `node <plugin>/bin/upgrade.mjs done N`.

Add a note only when an existing project must change. Number notes in order and never renumber them.

## 1. Visit list for FamilySearch images seen in person

agentree now keeps one list of restricted FamilySearch images to get at a FamilySearch Center or affiliate library: `paths.visits` (default `research/visits.jsonl`), managed with `visits.mjs` (`research-method` skill, `visits.md`). It downloads them on the laptop at the Center (`visits.mjs fetch`) and prints a list for looking by hand (`visits.mjs export`).

Applies if the project keeps its own list of FamilySearch images or films to get at a Center or library: a queue or download-list file, a section of the log or coverage file, or a script that downloads them. Look for words like "Center", "library visit", "affiliate" or "queue" in file names and log headings. If there is none, it doesn't apply: run `done 1`.

If it applies, tell the user what you found and offer to move it:
1. Add each line that isn't done yet with `visits.mjs add`, in the same order of priority. A whole film, a range of images, one image or an ARK each make one item. Keep the line's note as `--purpose`, with its ledger id.
2. Use the access level the log or coverage file gives for that film or image; if none is recorded, `--access "not checked"`.
3. Lines that belong to another project: say which, and add them there with `--config <that project's agentree.json>` if the user tells you where it is.
4. When every line is moved, say in the old list (or the log) that it moved to the visit list, and stop using it. Don't delete it; git keeps it either way.
5. Commit.

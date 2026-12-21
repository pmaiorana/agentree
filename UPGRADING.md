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

## 2. Copies of one record: the ledger's copy_of

A ledger line can now say it is another copy of a record already logged (another filming, a transcript, an index entry, a clerk's copy): `copy_of` names the original's line (`research-method` skill, `ledger.md`). A copy never counts as a second, independent record.

Applies if a ledger line already says in words that it is a copy of another line: look in `source`, `skeptic` and notes for "alternate", "copy of", "duplicate", "same record", "transcript of" or another line's id next to such a word. If none do, it doesn't apply: run `done 2`.

If it applies, list the lines and the original each points to, and ask the user. Then set `copy_of` on each (pointing at the original, never at another copy), run `checkledger.mjs`, and commit. Don't change their status or the tree; if a find on the tree rested on a copy counted as a second record, say so to the user instead.

## 3. Usage level

New projects now pick a usage level at setup, which sets `work` in `agentree.json`: how many readers run at once, the most new images a round fetches, and how often to offer a synthesis round (`start-project` skill).

This applies to every project set up before it. Show the user the project's current `work` setting (if there is none: 3 readers, no image limit, no synthesis rounds unless asked), and ask whether to keep it or pick a level:
- **Limited** (use as little as possible; smaller, slower rounds): `"work": { "readers": 1, "imagesPerRound": 20, "synthesisEvery": 3 }`
- **Moderate:** `"work": { "readers": 3, "imagesPerRound": 60, "synthesisEvery": 5 }`
- **Generous** (use what the research needs; faster rounds): `"work": { "readers": 6 }`

These are suggestions; they can ask for any numbers. Change only the `work` part of `agentree.json`, keep any other `work` setting (such as `priority`), and commit.

## 4. Backup manifest for the record archive

agentree can now list every archived image with a SHA-256 fingerprint (`archive.mjs manifest`), kept in git, and check a backup copy against it (`archive.mjs verify --root <copy>`) (`research-method` skill, `archive.md`, "Backups").

Applies if the archive (`paths.archive`) has images. If it is empty, it doesn't apply: run `done 4`.

If it applies, tell the user git doesn't hold the images, and offer to write the manifest now. If they agree, run `archive.mjs manifest` and commit the manifest file. If they keep a backup copy, offer to check it with `archive.mjs verify --root <copy>`.

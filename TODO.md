# To do

## Field test feedback (professional genealogist, 2026-12-19)
Ten rounds on Codex + ChatGPT Plus, one colonial-era marriage question, no GEDCOM. No real names, places or record ids from that test go in the repo; fixtures use made-up names.

Batch 1 (in progress):
- **Synthesis checkpoint skill.** A round that only reviews evidence already collected: restate the question, find contradictions and circular reasoning, rank pathways, drop or defer weak ones. The user approves the new plan before fetching resumes. Starts on demand, every N rounds (config), or when returns drop or work drifts from the question.
- **Research question in the Status block,** checked at the end of each round: how would each next search close the gap? Collateral leads become separate branches.
- **Images-per-round limit** in `work`, a checkpoint before costly fetches, and a note that 1 reader suits small plans.
- **Legal context rule:** when a record's meaning depends on the law of its time and place (dower, inheritance, guardianship, land), look it up and cite it.
- **Senior / Junior are dated labels,** not fixed parts of a name or proof of kinship.
- **SessionEnd hook under Codex:** `bin/window-hook.mjs` only finds a `claude` process, so under Codex it does nothing and agentree's browser windows stay open.
- **Docs:** suggested allow-list for Codex and Claude Code to cut approval prompts; turning off Safari's automation setting after research.
- **Name search:** check reversed given-name order (Karl Ludwig ↔ Ludwig Karl) and accents (ü ↔ u, ue) in `names.mjs` and `tree.mjs find`.

Batch 2:
- **FamilySearch Center visit list:** from coverage and register maps, grouped by DGS (keep leading zeros), each frame as "img X of N", purpose, restriction, status; export as markdown or PDF. Separate confirmed restrictions from sign-in or temporary errors.
- **File images taken at a Center:** match them to DGS and frame, close the list item, resume the branch.
- **Alternate copies:** a ledger `copy_of` field, so a second copy of one record never counts as independent evidence.
- **Backup manifest** of the record archive (files outside git, with checksums), and a one-page shareable report export.

Later (decide after the tester re-runs batch 1):
- Reports, saved queries, a dashboard: ask the tester for real report examples (built by hand in Excel and Access today).
- Provisional same-name identities outside the tree: lifespans, places, associates, reversible split/merge.
- Land tract ids and chains of title.
- Archive registry as data (place, years, record types, access, citation), so genealogists can add entries without code. Requested sites: American Ancestors (NEHGS), NYG&B, Fulton History, Portal to Texas History, state archives of the original colonies.
- Search of the user's own PDF and book library, local only.
- Stress test on a large tree (~14,000 people), on the tester's machine only.

## Archives
- **Next adapters: African American research first,** before more European archives. Probed 2026-11-12 from the command line:
  - Smithsonian: skip for now. Checked 2026-11-12: the Open Access API (works with `DEMO_KEY`, 10 requests an hour) holds museum objects, about 40 Freedmen's Bureau items, not the transcribed records. The Transcription Center, which holds those, answers 403 from the command line.
  - National Archives catalog: built 2026-11-12 as a browser adapter (`browser/nara.js`), using the catalog's own `/proxy/` addresses. The official v2 API needs a key; not asked for. The proxy allows only some page sizes (10, 20, 50, 100) and answers an error page for others or when busy.
  - Enslaved.org: built 2026-11-12 (`bin/enslaved.mjs`). Uses the site's own page addresses; its linked-data service (lod.enslaved.org) was down.
  - SlaveVoyages: built 2026-11-12 as a browser adapter (`browser/slavevoyages.js`). The site's API takes the token its own page loads (`runtime-config.js`), so a command-line version could work in unattended runs too; not built.
  - Already covered: Freedmen's Bureau and Freedman's Bank records are on FamilySearch; Chronicling America includes Black newspapers.
- Checked 2026-11-07, not usable with `bin/iiif.mjs`:
  - Behind bot checks from the command line: Szukajwarchiwach (Poland, Incapsula), Irish NLI parish registers (403), Val-d'Oise (France, Anubis). The other French regional archives that use IIIF (Aisne, Deux-Sèvres/Vienne, Haute-Garonne, Vosges) are untested.
  - No IIIF seen: Arkivalieronline (Denmark). Built its own adapter (`bin/arkivalieronline.mjs`).
- NYC vital records (`browser/nycvital.js`), found 2026-12-03: the site now puts an Akamai bot check in front of `/browse-all`. `record()` fetches it from script, gets the check page, and wrongly says "no certificate". Workaround: `safari.mjs open` the `/browse-all?...` address itself, wait a little, then read `#blob-url` from the page. Fix: detect the check page (`sec-if-cpt-container`) and say so, or navigate the tab instead of fetching.
- Digitalarkivet (Norway): terms for reusing scans not found yet. `skills/research-method/iiif.md`.

## Browser badge
- **Make the 🌳 badge interactive** (asked for 2026-12-18; all five, unless one costs too much in speed, tokens or something else). Today the badge only shows text, and clicks pass through it. Badge code: `lib/tabs.mjs` `mark()`. Commands: `lib/tabscli.mjs`. Batch runner: `browser/page.js` `start()`. Agent instructions: `skills/research-method/browser.md`.
  - **Sign in needed:** today the agent asks in chat and the user types "go". Instead the badge turns amber and says "Sign in needed – Done". A new command (e.g. `safari.mjs need SITE --say "…"`) waits until the user clicks Done, or ends by itself once the tab leaves the sign-in page. Waiting the way `review.mjs wait` does should cost few tokens. Bash commands time out after 10 min, so the wait has to restart itself after a timeout. The Done button needs `pointer-events:auto`, because the rest of the badge lets clicks pass through. Detecting sign-in pages is not settled: watch for multi-step sign-ins (FamilySearch's ident host).
  - **Bot check:** the same flow, "Solve the check, then Done", when an adapter reports a bot-check page (e.g. Find a Grave, NYC vital records above).
  - **Pause / take over:** a Pause button. While paused, `run` leaves that tab alone and waits until Resume. Do the pause check in the same call `run` already makes, so it costs no extra trip. A batch that is already running keeps going unless `page.js start()` also checks the flag between tasks.
  - **Progress:** the badge shows e.g. "saving images 12/40" from `page.js` `A.prog` and the task count, instead of only "in use".
  - **Show blocks:** after a 429, the badge says "Site asked us to slow down", with the time it ends if known. `page.js` stops on a 429 but doesn't know when the block ends; the command-line block files (`lib/polite.mjs`) do. Only archives run in a tab can show this.
  - Tests: the fake document in `test/safari.test.mjs` (badge tests) can cover each of these.

## Unattended runs
- **Browser archives in unattended runs.** Check whether a `claude -p` session can drive a browser tab (try `claude -p --chrome` on a test page; Safari stalls downloads in a background tab). If it can, Antenati and Ancestry could join unattended runs. Design: `docs/superpowers/specs/2026-11-05-unattended-runs-design.md`, "Spike before building".
- A round that crashes counts as $0 (no JSON output), though it may have spent up to its `--max-budget-usd`. Worst case about two rounds over budget. `bin/autorun.mjs`.
- A failed round also counts toward "no progress in two rounds", so the stop reason can mislead. `bin/autorun.mjs`.
- A later commit in the same run can drop `review: "pending"` from a line already on the tree; the commit check only looks at lines newly on the tree. `lib/ledger.mjs`, `unattendedProblems`.
- Claude Code often writes commit messages with `$(cat <<'EOF' …)`; `cat` isn't on the round's allow-list. Real runs committed fine; check a round's transcript if commits start failing. `lib/autorun.mjs`, `allowedTools`.

## Readers
- **Adjusted crops for readers** (after the review page). Test whether adjusted crops (auto-levels, one color channel, contrast) raise reader scores, and whether Haiku on adjusted crops matches Sonnet on originals. Add an option to `readertest.mjs brief` that writes adjusted copies, score both. Catch: today's test set leans to easy entries; readings settled on the review page, with their settings, would add the hard ones.

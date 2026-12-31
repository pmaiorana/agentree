---
name: family-booklet
description: Keep a printable family booklet (PDF) of the genealogy research, with record pictures, how sure each find is, a tree chart and numbered questions relatives can answer, and work their written answers back into the research. Use when the user wants something to print or give to relatives, a booklet, a printable update, to ask family members questions or get their feedback, or when they bring back answers, corrections, notes or marked-up pages from a relative. For a single page on one question, use the report skill.
---

# Family booklet

The rules are in the `research-method` skill. Read it first. `<plugin>` is the agentree plugin folder, two levels above this file. Every command here is `node <plugin>/bin/booklet.mjs`.

The booklet's text is `booklet.typ` in `paths.booklet` (default `research/booklet`). You write the text. Badges, transcriptions, citations, pictures and the tree chart are read from the ledger and the tree on every build. To change one of those, change it there, by the usual rules.

Making a booklet fetches nothing. Read only the project's own files.

## Make or update it

1. **See what there is.** Run `outline`, and read the log's Status block and open questions. If there is no `booklet.typ`, ask the user who will read it, then run `init`. If there is one, run `check`: it lists the records whose wording needs another look, the finds the text doesn't mention, and replies waiting. Work in the replies first (below).
2. **Write for where the research stands:**

   | The research has | Put first | Leave out |
   |---|---|---|
   | No confirmed records yet | Who we are looking for, what the family already believes, and the questions. Say plainly that nothing is proven | Leads that rest only on a matching name |
   | Some confirmed records | A short answer so far, the tree chart, the questions, then the records behind the answer | Records that don't bear on it |
   | A lot, or several lines | The same, with one heading per family line or place. Show the few records that matter most for each | Routine records; the tree viewer (`tree.mjs view`) shows everything |
   | New finds since the last edition | `#whats-new()` lists them; add a sentence on what they mean | — |

3. **Write it** in `booklet.typ`:
   - `#record("ID", title: [...])[note]` shows a ledger record. The note says in plain words what it shows and why it matters. Translate what isn't in the readers' language.
   - `#ask("short-id", "The question?", about: ("Q2", "ID"))[Why we ask.]` inside `#questions[...]` is a numbered question. Ask what a relative could know: names, places, stories, photos, who has the family Bible. One thing per question. Don't hint at the answer you expect. `about` names the open question or ledger lines it bears on. Keep a question's short id while you keep the question.
   - `#pedigree()` draws the longest line of ancestors; `#pedigree("person-id", generations: 3)` draws one person's (at most 5 generations).
   - `split: (0.5,)` cuts a wide picture into rows; `mark: (0.3, 0.45)` puts a yellow band over part of its height.
   - Say no more than the badge does. A lead is "may be" or "probably". The text says when records disagree.
   - Where a sentence rests on a record you don't show, name its id in a `//` comment. Name finds you leave out on purpose the same way. `check` then watches the first and stops listing the second.
4. **Living people.** Name no one the tree treats as living, and no one else who may be. The build stops when it finds a living person from the tree by first name and surname, or in a record that cites them. It can't catch a first name, a nickname it doesn't know, someone not on the tree, or a face or name in a picture: check those yourself. Use `--living-ok` only when the user says the readers may see them.
5. **Build** with `build` and look at every page of the PDF. Fix pictures too small to read and pages left mostly empty.
6. **Accept.** Read the wording again beside each record `check` lists as changed, then run `accept`. Never run it just to clear the list.
7. **Show the user** the draft. When they are happy with it, run `edition`: it makes a dated PDF that is never overwritten, a reply form to paste into an email, and a file that remembers what each question number asked. For news with no questions, use `edition --update`. The user gives it to people; you don't send it.
8. **Commit** `booklet.typ`, `checked.json` and the edition's `.json` and reply form. The PDFs stay out of git.

## Work in the replies

The user may paste an email, type what someone said on the phone, or give you a filled-in form or a photo of a marked-up page.

1. **Save it first, in their words.** One `reply` for each answer:
   `reply --from "Zia Anna, Giuseppe's granddaughter" --edition 2026-03-14 --about 3 --text "..." --how "Her mother told her"`
   - `--edition` is printed at the foot of each page. Question numbers change between editions, so ask if you don't know it.
   - `--about` is the question's number or a record's "Ref."; leave it out for anything else.
   - `--how` is how they know. If they didn't say, ask the user to find out: seeing it, being told and guessing are very different evidence.
   - For handwriting, transcribe it with `[?]` for unclear words and check the transcription with the user.
2. **Work in each one** (`replies` lists them). What a relative says is a lead, never proof, and never goes on the tree by itself:
   - **A memory or a story** → a new ledger line, status `lead`. `source`: "Family knowledge: told by <who> on <date>; <how they know>". `verbatim`: their words. `page_type`: `other`. Then use it to plan the next search. If it came from the same person or paper as something already logged, say so in `skeptic`: it isn't a second source.
   - **A paper, photo or headstone picture they have** → file the image in the record archive (`browser.md`, "Images you download yourself"), then read it and log it like any other find. It can be confirmed only by the standard of proof.
   - **Another reading of a record** → look at the crop again with their reading in mind. If it is still unclear, ask the user in the Document Reviewer. Update that ledger line; don't add one.
   - **Something that contradicts a confirmed find** → don't change the tree. Log it as a lead, then lay it out for the user as a judgement call.
   - **About a living person, or nothing for the research** → no ledger line.
3. **Close it:** `done F001 --ledger L012`, or `done F001 --note "why it needed no ledger line"`.
4. Update the open-questions table and next steps in the log. In `booklet.typ`, take out questions that are answered and correct what was wrong. Don't name the relative in the booklet unless they agree.
5. Commit. Tell the user what each answer changed, so they can thank people.

End with the footer from `research-method` ("End of a task").

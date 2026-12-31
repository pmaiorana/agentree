---
name: report
description: Write a one-page genealogy research report to share - the question, the answer so far, the evidence with citations, what is still open - from the project's own files. Use when the user asks for a report, a summary to share or send, a write-up of what's been found, or something to show a client. For a printed booklet for relatives, or to ask them questions, use family-booklet.
---

# One-page report

The rules are in the `research-method` skill. Read it first. `<plugin>` is the agentree plugin folder, two levels above this file.

A report fetches nothing. Read only the project's own files: research log, ledger, coverage, tree.

1. **Scope.** Ask what the report covers if the user didn't say: the research question in the Status block's "Question" line, one person, or one couple. Ask who will read it (family, a client, another researcher) if it isn't clear; it sets how much to explain.
2. **Write it** to `research/reports/YYYY-MM-DD-<short-name>.md`, one printed page, in these sections:
   - **Question:** one sentence.
   - **Answer so far:** two or three sentences. Say how sure it is in plain words: proven, probable, or not yet known. Never state more than the ledger's statuses support: a lead is "a lead", not a finding.
   - **Evidence:** a table of the records the answer rests on: date, record, what it says, and the citation (archive, film or volume, image or page, and the link). Use only ledger lines; a line with `copy_of` goes with its original as one record. Say which are direct and which indirect.
   - **Conflicts and doubts:** records that disagree, and how they were weighed. Leave the section out if there are none.
   - **Still open:** what hasn't been found, kept apart from what hasn't been searched or couldn't be seen (the coverage file and visit list), and the next searches from the Status block.
3. **Keep living people out.** Name no one the tree treats as living (`tree.md`) unless the user says the readers may see them.
4. **Plain words.** No ledger ids, file paths or research shorthand in the text; the readers don't have the project. Cite records the way the archive names them.
5. **Show the user** the file's path and the answer-so-far lines, and commit it. For a PDF, they can open it in a markdown viewer and print to PDF.

End with the footer from `research-method` ("End of a task").

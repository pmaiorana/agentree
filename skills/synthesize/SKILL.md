---
name: synthesize
description: Review the genealogy evidence already collected, with no new searches or downloads, then re-plan and get the user's approval before fetching resumes. Use when the user asks for a synthesis, to step back, review the evidence or re-plan; when the research-method skill says a synthesis round is due or worth offering; or when rounds stop finding anything, records conflict, or the work drifts from the research question.
---

# Synthesis round

The rules are in the `research-method` skill. Read it first. `<plugin>` is the agentree plugin folder, two levels above this file.

A synthesis round fetches nothing. No archive searches, downloads, web searches or readers on new pages. Read only the project's own files: research log, ledger, coverage, register maps, and crops of finds.

1. **The question.** Read the Status block's "Question" line. If there is none, ask the user for the research question in one sentence and add it.
2. **The evidence.** List every ledger line that bears on the question, in a table: what it says, original or copy, direct or indirect, and whether it is independent. Two transcriptions of one record, or two copies of one image, count as one: a line with `copy_of` counts with its original. Mark any copy you find that has no `copy_of` yet.
3. **Problems.** Look for:
   - records that conflict (ages, places, names, dates);
   - circular reasoning: a conclusion that rests on something earlier work only assumed;
   - leads the log mentions but no round followed;
   - same-name people who may have been merged, or one person split in two (`research-method`, "Senior and Junior");
   - finds that depend on the law of their time and place but cite none (`research-method`, "Law of the time and place");
   - "not found" that was really "not searched" or "couldn't access": check each against the coverage file.
4. **Hypotheses.** List the competing explanations still open (for example: one man or two of the same name; a first marriage). For each, say what record would tell them apart.
5. **Pathways.** Rank the possible next searches: how each could answer the question, rough number of images, and why it ranks where it does. Mark weak ones deferred, each with what would reopen it ("reopen if a deed names her brother").
6. **Write it down.** Add a dated log entry titled `YYYY-MM-DD: synthesis - <short title>` with the tables above. Update the Status block: "Next options" from the ranking, "Rounds since synthesis: 0". Run `node <plugin>/bin/checklog.mjs`, then commit.
7. **Ask the user to approve the plan.** Show the pathways table and wait. Don't fetch anything until they approve or change it. Then write their choice as the exact next step in the Status block and commit.

In an unattended run, don't wait: write the plan, start its first step, and note in the round result that the plan wasn't approved yet.

End with the footer from `research-method` ("End of a task").

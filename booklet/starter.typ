// The family booklet: the text relatives read. Edit this file, then run booklet.mjs build.
//
// - #record("ID")[note] shows a record from the ledger. Its picture, transcription, source and badge come
//   from the ledger; write only the note (and a title:, if the person's name isn't enough).
// - #ask("short-id", "The question?", about: ("Q2",))[Why we ask.] is a numbered question.
// - Say no more than the badge does. A lead is "may be" or "probably", never "was".
// - Where a sentence rests on a record you don't show, name its id in a comment, so `check` can watch it.
// - Name nobody who may be living.
// - Parts with nothing to show print nothing, so leave them in: they fill up as the research goes on.

#import "template.typ": *

#show: booklet.with(
  title: "TITLE",
  subtitle: [What the records show so far],
  // reply-to: [Anna, at anna\@example.com],
)

TODO: In a few sentences, who this is about, what we know for sure, and what we are still looking for.

#whats-new()

#pedigree()

#questions[
  // #ask("grandmother-name", "What was your grandmother's name before she married?", about: ("Q2",))[
  //   No record we have found gives it.
  // ]
]

#how-to-read()

// = The records
//
// #record("ID", title: [Their marriage])[A plain note on what it shows.]

#reply-page()

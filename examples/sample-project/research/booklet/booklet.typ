// The family booklet of the sample project. Everything in it is made up.
// L004 is left out on purpose: another man of the same name.

#import "template.typ": *

#show: booklet.with(
  title: "The Corvino family of Valdoro",
  subtitle: [What the records show so far, and what we'd like to ask you],
)

Giuseppe Corvino was born at Valdoro in April 1871. His parents were Antonio Corvino, a farm worker, and Rosa
Lanza, a spinner, who married there in 1866. Two records made at the time agree on this.

We are now looking for Antonio's own parents. A baptism of 1840 may be his, but we haven't ruled out another
family of the same name.

#whats-new()

#pedigree()

#questions[
  #ask("antonio-mother", "Did anyone ever mention the name of Antonio Corvino's mother?", about: ("Q2", "L003"))[
    A baptism that may be his calls her Maria or Daria; the first letter is hard to read.
  ]

  #ask("rosa-home", "Where did Rosa Lanza's family come from?", about: ("Q3",))[
    She was about 20 when she married in 1866. We haven't found her birth yet.
  ]

  #ask("at-home", "What do you have at home?", lines: 3)[
    Photographs, letters, memorial cards or a family Bible would all help.
  ]
]

#how-to-read()

= The records

#record("L001", title: [Giuseppe's birth, 1871], mark: (0.1, 0.37))[
  His father Antonio, aged 31, reported the birth and named the mother, Rosa Lanza.
]

#record("L002", title: [His parents' marriage, 1866])[
  It names both fathers: Francesco Corvino, and Pietro Lanza, who had already died.
]

#record("L003", title: [Perhaps Antonio's baptism, 1840])[
  The year and the father's name fit. Before we can be sure, we have to check that no other Francesco Corvino
  was having children in the parish at the time.
]

#reply-page()

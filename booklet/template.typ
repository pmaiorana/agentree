// The look of the family booklet. The text is the project's booklet.typ; the facts come from data.json,
// which booklet.mjs writes from the ledger and the tree. To change the look for one project, copy this file
// next to its booklet.typ and edit the copy.

#let data = json("data.json")

#let ink = rgb("#23211e")
#let quiet = rgb("#6b665e")
#let rule = rgb("#cfc9be")
#let accent = rgb("#1f5a46")

#let grades = (
  confirmed: (label: "Confirmed", color: rgb("#1f6b45"), means: [Checked on the image of the record, tested against the other records, and accepted as proof.]),
  lead: (label: "Lead", color: rgb("#24598c"), means: [May be right, but not proven yet.]),
  open: (label: "Open question", color: rgb("#9a5200"), means: [We have a doubt about this one and haven't settled it.]),
  rejected: (label: "Ruled out", color: rgb("#8c2f2f"), means: [Looked at and set aside: not our family, or not the person we thought.]),
)

#let badge(grade) = {
  let g = grades.at(grade)
  box(
    stroke: 0.7pt + g.color, radius: 2pt, inset: (x: 5pt, y: 0pt), outset: (y: 3pt),
    text(size: 8.5pt, weight: "bold", fill: g.color, g.label),
  )
}

// A picture of a record. `split` cuts a very wide one into rows, at fractions of its width, so it can be
// read on paper. `mark` tints a band, from and to fractions of the height, to point at the right line.
#let picture(path, split: (), mark: none, alt: none) = layout(size => {
  let tallest = 6in
  let edges = (0.0, ..split, 1.0)
  let natural = measure(image(path, width: size.width)).height
  // A tall picture is made narrower, to leave room for its note on the page.
  let width = if split == () and natural > tallest { size.width * (tallest / natural) } else { size.width }
  let rows = edges.windows(2).map(((from, to)) => {
    let full = width / (to - from)
    let img = image(path, width: full, alt: alt)
    let height = measure(img).height
    box(width: width, height: height, clip: true, stroke: 0.5pt + rule, {
      place(dx: -from * full, img)
      if mark != none {
        let (top, bottom) = mark
        place(dy: top * height, rect(width: 100%, height: (bottom - top) * height, fill: rgb(255, 205, 40, 60)))
      }
    })
  })
  stack(spacing: 4pt, ..rows)
})

// One record from the ledger: picture, badge, transcription, our note (the body) and the source.
#let record(id, title: none, split: (), mark: none, body) = {
  let r = data.records.at(id)
  block(breakable: false, above: 1.7em, below: 1.7em, width: 100%, {
    grid(
      columns: (1fr, auto), column-gutter: 1em, align: (left, right + top),
      text(weight: "bold", size: 11pt, if title == none { r.person } else { title }),
      badge(r.grade),
    )
    v(0.5em, weak: true)
    if r.crop != none { picture(r.crop, split: split, mark: mark, alt: r.person + ", " + r.source) }
    v(0.7em, weak: true)
    set par(justify: false)
    text(size: 9pt, style: "italic", r.transcript)
    if body != [] { v(0.8em, weak: true); body }
    v(0.7em, weak: true)
    text(size: 8pt, fill: quiet, {
      [Ref. #id. #r.source.]
      if r.url != none [ #link(r.url)[#box(underline[See the original])]]
    })
  })
}

#let blanks(n) = for _ in range(n) { v(1.5em); line(length: 100%, stroke: 0.5pt + rule) }

// The numbered questions. In an update, or while there are none, the whole part is left out.
#let questions(
  title: [Questions for you],
  intro: [A guess, a half-remembered story or a photo of a headstone could all help. Write on the page, or send
    the question's number with your answer. Please also say *how you know*: you saw it, someone told you, or you
    have a paper or photo.],
  body,
) = if not data.update and data.questions.len() > 0 {
  heading(title)
  intro
  body
}

// One question, with room to write. Its number is its place in the text, as booklet.mjs counts it.
#let ask(id, question, about: (), lines: 2, body) = if not data.update {
  let q = data.questions.find(q => q.id == id)
  assert(q != none, message: "Question " + id + " wasn't found by booklet.mjs. Write its id and text in quotes.")
  block(breakable: false, above: 1.5em, below: 1.5em, grid(
    columns: (1.8em, 1fr),
    text(weight: "bold", fill: accent, str(q.n)),
    { strong(question.replace("'", "’")); parbreak(); body; blanks(lines) },
  ))
}

// What changed since the last edition. Prints nothing in the first one, or when nothing did.
#let whats-new(title: [New since the last edition]) = {
  let new = data.new
  if new != none and new.records.len() + new.people.len() > 0 {
    heading(title)
    [The last edition was made on #new.since.]
    let items = new.records.map(r => {
      let shown = data.records.at(r.id)
      if r.was == none [*#shown.person:* #shown.source (Ref. #r.id). #badge(r.now)]
      else [*#shown.person:* #shown.source (Ref. #r.id) was #badge(r.was) and is now #badge(r.now)]
    })
    if items.len() > 0 { list(spacing: 0.9em, ..items) }
    let most = 12
    if new.people.len() > 0 {
      [*Added to the family tree:* #new.people.slice(0, calc.min(most, new.people.len())).join(", ")]
      if new.people.len() > most [ and #(new.people.len() - most) more]
      [.]
    }
  }
}

// One person's ancestors, youngest on the left. With no person, starts from the one with the longest line.
#let pedigree(..person, generations: 4) = {
  let chart = data.pedigrees.at(person.pos().at(0, default: "") + "/" + str(generations))
  if chart != none and chart.nodes.len() > 1 {
    let states = chart.nodes.map(n => n.state)
    layout(size => {
      let gap = 22pt
      let row = calc.min(46pt, 560pt / chart.rows)
      let tall = row - 8pt
      let small = row < 40pt
      let wide = (size.width - gap * (chart.gens - 1)) / chart.gens
      let join = 0.8pt + quiet
      block(width: 100%, height: chart.rows * row, breakable: false, for n in chart.nodes {
        let x = n.gen * (wide + gap)
        let y = n.y * row
        let solid = n.state in ("proven", "living")
        place(dx: x, dy: y, rect(
          width: wide, height: tall, radius: 2pt, inset: (x: 6pt, y: 3pt),
          stroke: if solid { 0.9pt + accent } else { (paint: grades.open.color, thickness: 0.9pt, dash: "dashed") },
          align(horizon, {
            set par(leading: if small { 0.25em } else { 0.35em }, spacing: if small { 0.3em } else { 0.4em }, justify: false)
            text(size: if small { 7pt } else { 9.5pt }, weight: if n.state in ("unknown", "living") { "regular" } else { "bold" }, n.name)
            if n.facts.len() > 0 { parbreak(); text(size: if small { 6.5pt } else { 7.5pt }, fill: quiet, n.facts.join(", ")) }
          }),
        ))
        if "child_y" in n {
          let mid = x - gap / 2
          let (from, to) = (n.child_y * row + tall / 2, y + tall / 2)
          place(line(start: (x - gap, from), end: (mid, from), stroke: join))
          place(line(start: (mid, from), end: (mid, to), stroke: join))
          place(line(start: (mid, to), end: (x, to), stroke: join))
        }
      })
    })
    if "unknown" in states or "uncited" in states {
      text(size: 9pt, fill: quiet)[A dashed box is someone still to be found, or with no record behind them yet.]
    }
  }
}

// How to read a record, and what the badges used in this booklet mean. Left out while it shows no records.
#let how-to-read(title: [How to read the records]) = if data.records.len() > 0 {
  heading(title)
  [Below each record, in italics, is what we read there, spelled as it was written; [?] marks a word we aren't
    sure of. A yellow band on a picture was added by us, to point at the right line. If you read the handwriting
    differently, please tell us, and give the "Ref." number.

    An AI research assistant helped find and read these records. The badge shows how far each can be trusted:]
  let used = data.records.values().map(r => r.grade)
  table(
    columns: (auto, 1fr), stroke: none, inset: (x: 0pt, y: 5pt), column-gutter: 1.2em,
    ..grades.pairs().filter(((k, _)) => k in used).map(((k, g)) => (badge(k), g.means)).flatten(),
  )
}

#let reply-to = state("reply-to", none)

// A page to write on and send back. Left out of an update.
#let reply-page(title: [Your corrections and additions]) = if not data.update {
  pagebreak(weak: true)
  heading(title)
  [Tell us anything that is wrong, missing or worth adding. ]
  context if reply-to.get() != none [Send it to #reply-to.get().] else [Give it back to whoever gave you this booklet.]
  v(0.6em)
  let field(label) = grid(columns: (auto, 1fr), column-gutter: 0.6em, align: bottom, label, line(length: 100%, stroke: 0.5pt + rule))
  grid(columns: (1fr, 1fr), column-gutter: 2em, field[Your name], field[Date])
  for _ in range(3) {
    block(breakable: false, above: 2.2em, {
      field[Question or "Ref." number, if it is about one]
      v(0.4em)
      [What should we know?]
      blanks(4)
      v(0.8em)
      field[How do you know?]
    })
  }
}

#let booklet(title: "", subtitle: none, reply-to: none, paper: "us-letter", lang: "en", body) = {
  let name = if data.edition == none { "draft of " + data.printed } else { "edition " + data.edition }
  set document(title: title)
  set page(
    paper: paper, margin: (x: 1in, y: 0.9in),
    footer: context text(size: 8.5pt, fill: quiet, {
      [#title, #name]
      h(1fr)
      [#counter(page).display() of #counter(page).final().first()]
    }),
  )
  set text(font: "Libertinus Serif", size: 10.5pt, fill: ink, lang: lang)
  set par(leading: 0.68em, spacing: 1em)
  show heading.where(level: 1): it => block(above: 2em, below: 0.9em, sticky: true, text(size: 17pt, fill: accent, it.body))
  show heading.where(level: 2): it => block(above: 1.7em, below: 0.8em, sticky: true, text(size: 13pt, it.body))

  state("reply-to", none).update(reply-to)
  text(size: 27pt, weight: "bold", fill: accent, title)
  if subtitle != none { v(1.4em, weak: true); text(size: 13pt, subtitle) }
  v(1.1em, weak: true)
  text(size: 9.5pt, fill: quiet)[#upper(name.first())#name.slice(1).#if data.researched != none [ Covers research up to #data.researched.]]
  v(1.2em, weak: true)
  line(length: 100%, stroke: 0.8pt + accent)
  v(1.2em, weak: true)
  body
}

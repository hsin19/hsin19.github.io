// Paths are absolute from the repository root, which render.ts sets as the Typst workspace.
#let profile = json("/packages/content/data/profile.json")
#let experience = json("/packages/content/data/experience.json").filter(e => e.at("resume", default: false) and not e.at("draft", default: false))
#let projects = json("/packages/content/data/projects.json").filter(p => p.at("resume", default: false))

#let accent = rgb("#0b7a43")
#let ink = rgb("#14181a")
#let muted = rgb("#5b6662")

#set document(
  title: profile.name + " - Resume",
  author: profile.name,
  description: profile.role,
  // No build date, so the same content always gives the same bytes.
  date: none,
)
#set page(
  paper: "a4",
  margin: (x: 15mm, y: 12mm),
  footer: context {
    set text(7.5pt, fill: muted)
    grid(
      columns: (1fr, auto),
      profile.name, [#counter(page).display() / #counter(page).final().first()],
    )
  },
)
#set text(font: ("Instrument Sans", "Noto Sans TC"), size: 9.3pt, fill: ink, lang: "en", hyphenate: false)
#set par(leading: 0.56em, spacing: 0.75em)
#set list(marker: text(fill: accent, sym.bullet), indent: 0pt, body-indent: 0.55em, spacing: 0.56em, tight: false)

// Keeps compounds such as "3-replica" on one line.
#show regex("\d-[a-z]+"): box

#show heading.where(level: 1): set text(23pt, weight: "bold", tracking: -0.02em)
#show heading.where(level: 2): it => block(width: 100%, above: 1.35em, below: 0.6em, sticky: true, {
  text(9pt, weight: "bold", fill: accent, tracking: 0.08em, upper(it.body))
  v(-0.55em)
  line(length: 100%, stroke: 0.5pt + rgb("#c9d1cd"))
})
#show heading.where(level: 3): set text(10pt, weight: "bold")

#let bare-url(url) = url.replace(regex("^https?://(www\.)?|/$"), "")
#let sep = text(fill: rgb("#a9b3af"), [ #h(0.25em)·#h(0.25em) ])

// Left column is the title, right column the dates or link; sticky keeps it with the text that follows.
#let entry-head(..cells) = block(width: 100%, above: 0pt, below: 0.75em, sticky: true, grid(
  columns: (1fr, auto),
  column-gutter: 1em,
  row-gutter: 0.5em,
  align: (left + bottom, right + bottom),
  ..cells,
))
#let aside(body) = text(8.5pt, fill: muted, body)

// Entries never split across pages. Each records where it ends, so render.ts can report how full a page is.
#let entry(body) = block(width: 100%, above: 1.25em, below: 0pt, breakable: false, {
  body
  context {
    let end = here().position()
    [#metadata((page: end.page, mm: end.y.mm())) <entry-end>]
  }
})

#let highlights(source, limit: none) = {
  let items = source.at("highlights", default: ())
  if limit != none { items = items.slice(0, calc.min(limit, items.len())) }
  if items.len() > 0 { list(..items.map(text)) }
}

#let stack(source) = if "stack" in source { par(text(8pt, fill: muted, source.stack.join(", "))) }

#let job(e) = entry({
  entry-head(
    heading(level: 3, e.org),
    aside[#e.start – #e.at("end", default: "Present")],
    {
      text(weight: "medium", fill: accent, e.role)
      if "group" in e { text(fill: muted, sep + e.group) }
    },
    aside(e.at("location", default: none)),
  )
  if e.kind == "work" { par(e.summary) }
  highlights(e)
  stack(e)
})

// Top highlights only, so projects stay shorter than the jobs.
#let project(p) = entry({
  entry-head(
    {
      box(heading(level: 3, p.name))
      text(fill: muted, sep + p.category)
    },
    if p.links.len() > 0 { aside(link(p.links.first().href, bare-url(p.links.first().href))) },
  )
  par(p.kicker)
  highlights(p, limit: 3)
  stack(p)
})

#heading(level: 1, {
  profile.name
  h(0.4em)
  text(15pt, weight: "medium", tracking: 0.05em, fill: muted, lang: "zh", region: "TW", profile.nativeName)
})
#block(above: 0.8em, text(11pt, weight: "medium", fill: accent, profile.role))
#block(above: 0.8em, text(9pt, (
  profile.location,
  link("mailto:" + profile.email, profile.email),
  ..(profile.website, profile.github, profile.linkedin).map(url => link(url, bare-url(url))),
).join(sep)))

== Summary
#profile.bio

== Skills
#grid(
  columns: (auto, 1fr),
  column-gutter: 1.4em,
  row-gutter: 0.65em,
  ..profile.skills.map(s => (text(weight: "semibold", s.group), s.items.join(", "))).flatten()
)

== Experience
#for e in experience.filter(e => e.kind == "work") { job(e) }

== Projects
#for p in projects { project(p) }

== Education
#for e in experience.filter(e => e.kind == "education") { job(e) }

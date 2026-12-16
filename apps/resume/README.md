# @hsin19/resume

Two-page A4 PDF resume, typeset with [Typst](https://typst.app/) from the same [`packages/content`](../../packages/content/) JSON as the website.

```bash
pnpm resume   # writes apps/resume/dist/eric-yeh-resume.pdf
```

The Typst compiler is an npm package, so `pnpm install` is the only setup.

## What goes in

- `experience.json` and `projects.json` entries with `"resume": true`; `draft` entries stay out.
- Jobs show every highlight. Projects with `featured` show their first three, so put the strongest first; other projects show only their kicker.
- Each project shows only its first link.

## Fonts

Typst cannot read the website's woff2 files, so `fonts/` holds TTFs, all under the SIL Open Font License:

- [Instrument Sans](https://github.com/Instrument/instrument-sans), static weights.
- Noto Sans TC Medium, cut down to the few characters Instrument Sans lacks. To add one, start from [`NotoSansTC[wght].ttf`](https://github.com/google/fonts/tree/main/ofl/notosanstc) and list every character the subset needs, including the current ones:

  ```bash
  uvx --from fonttools fonttools varLib.instancer 'NotoSansTC[wght].ttf' wght=500 --update-name-table -o NotoSansTC-Medium.ttf
  uvx --from fonttools pyftsubset NotoSansTC-Medium.ttf --text="<characters>" --layout-features='' --output-file=NotoSansTC-Medium-subset.ttf
  ```

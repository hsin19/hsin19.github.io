# AGENTS.md

What a coding agent needs here and no check enforces. Layout and commands are in [`README.md`](README.md); CI workflows and secrets are in [`.github/workflows/README.md`](.github/workflows/README.md).

Run `pnpm run check:slim` after every change. `pnpm run check`, for before a pull request, adds the E2E tests, so it runs what `.github/workflows/check.yml` runs. Neither changes a file; `pnpm run fix` repairs what it can. When a check fails, its message says why and what to do instead.

- **Public repo hygiene**: Never include internal company codenames or colleague/vendor names anywhere: files, screenshots, commits, or pull requests.
- **Content**: Site copy belongs in `packages/content/data/*.json` even when it is too short for the lint rule to notice, such as a heading. Keep it friendly to the PDF resume (`apps/resume`) and future API consumers.
- **Looks come first** on the home page. Clearer text is welcome only where nobody notices the change: no panels, halos, heavier shadows, or darker glass to reach a contrast ratio.
- **Icons** on buttons and links: one before the text says what it is (GitHub, a map), one after it what a click does: `↗` leaves the site, `+` opens something right here, `×` closes it.
- **Stage**: Hero ambient visuals go in `apps/web/src/stage/`, CSS-only ones included. Follow the `layered-art` skill in `.agents/skills/layered-art/` when regenerating or extending the 4K World Tree stage plates.
- **Tests**: Name them after a behavior or user scenario, not after a source file. Where a new one goes:
  - `apps/web/src/app-tests/` by default: the whole app in happy-dom over a fake network, in milliseconds.
  - `e2e/` only for a main scenario that also needs a real browser (layout, scrolling, WebGL, the built files). Say in the file why. Details that only look wrong when broken don't belong here.
  - A unit test only for logic with many cases.

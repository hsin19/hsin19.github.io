# AGENTS.md

What a coding agent needs here and no check enforces. Layout and commands are in [`README.md`](README.md); CI workflows and secrets are in [`.github/workflows/README.md`](.github/workflows/README.md).

Run `pnpm run check:slim` after every change. `pnpm run check`, for before a pull request, adds the E2E tests, so it runs what `.github/workflows/check.yml` runs. Neither changes a file; `pnpm run fix` repairs what it can. When a check fails, its message says why and what to do instead.

- **Public repo hygiene**: Never include internal company codenames or colleague/vendor names anywhere: files, screenshots, commits, or pull requests.
- **Content**: Site copy belongs in `packages/content/data/*.json` even when it is too short for the lint rule to notice, such as a heading. Keep it friendly to the PDF resume (`apps/resume`) and future API consumers.
- **Stage**: Hero ambient visuals go in `apps/web/src/stage/`, CSS-only ones included. Follow the `layered-art` skill in `.agents/skills/layered-art/` when regenerating or extending the 4K World Tree stage plates.
- **Tests**: Organize tests by behavior/user scenario rather than 1-to-1 by source file; prefer high-level sociable tests (`e2e/` against the built app, real-data checks in `tests/`).

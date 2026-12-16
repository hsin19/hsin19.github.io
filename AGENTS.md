# AGENTS.md

What a coding agent needs here and no check enforces. Layout and commands are in [`README.md`](README.md); CI workflows and secrets are in [`.github/workflows/README.md`](.github/workflows/README.md).

`pnpm run check` is the gate (mirrors `.github/workflows/check.yml`); it repairs what it can, so a clean run may edit files.

- **Content SSOT**: Keep all site copy and structured data in `packages/content/data/*.json` (and `icons/*.svg`), never hardcoded in components, and friendly to the PDF resume (`apps/resume`) and future API consumers.
- **Public repo hygiene**: Never include internal company codenames, colleague/vendor names, or internal ticket IDs anywhere.
- **Motion & stage**: Use `@gsap/react` `useGSAP()` (not raw GSAP in `useEffect`), respect `prefers-reduced-motion`, and keep hero ambient visuals behind `apps/web/src/stage/`.
- **Tests**: Organize tests by behavior/user scenario rather than 1-to-1 by source file; prefer high-level sociable tests (`e2e/` against the built app, real-data checks in `tests/`) over isolated unit tests with mocks.
- **Docs & commits**: English commit messages; comment only why/constraints/pitfalls; keep parent `README.md` files in sync.

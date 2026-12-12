# AGENTS.md

What a coding agent needs here and no check enforces. Layout and commands are in [`README.md`](README.md); CI workflows and secrets are in [`.github/workflows/README.md`](.github/workflows/README.md).

`pnpm run check` is the gate (mirrors `.github/workflows/check.yml`); it runs `dprint fmt`, so a clean run may edit files.

- **Content SSOT**: Keep all site copy and structured data in `packages/content/data/*.json` (and `icons/*.svg`), never hardcoded in components, and friendly to future PDF resume/API consumers.
- **Public repo hygiene**: Never include internal company codenames, colleague/vendor names, or internal ticket IDs anywhere.
- **Motion & stage**: Use `@gsap/react` `useGSAP()` (not raw GSAP in `useEffect`), respect `prefers-reduced-motion`, and keep hero ambient visuals behind `apps/web/src/stage/`.
- **English & docs**: English everywhere (code, comments, docs, commits). Comment only why/constraints/pitfalls. Mirror any new check in both root `package.json` and `.github/workflows/check.yml`, and keep parent `README.md` files in sync.

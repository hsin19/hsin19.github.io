# @hsin19/content

Language-agnostic single source of truth for Eric Yeh's public profile, projects, career timeline, and service directory.

## Structure

- `data/profile.json` — Identity, summary, contact endpoints, and grouped skills (shared by website & future PDF resume)
- `data/projects.json` — Featured & archive projects (supports `highlights` and `resume` flags for PDF resume generation)
- `data/experience.json` — Career & education timeline (supports `highlights`, `group` for intra-group transfers, `resume`, `draft`, and `todo` metadata)
- `data/services.json` — Live portals & homelab/edge service directory for the Hero quick strip, `⌘K` Command Portal, and `/dashboard`
- `data/service-scopes.json` — Baseline probe state & display labels per service deployment scope (`homelab`, `edge`, `public`)
- `icons/*.svg` — Canonical SVG marks for the seal and projects

## Consuming from Other Toolchains (e.g. Typst PDF Resume)

All content is stored as plain JSON so external tools such as Typst can read `packages/content/data/*.json` directly without any Node runtime dependency.

## Validation

Run `pnpm --filter @hsin19/content validate` (included in root `pnpm run check`) to verify all JSON files against the schema contract.

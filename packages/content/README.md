# @hsin19/content

Language-agnostic single source of truth for Eric Yeh's public profile, projects, career timeline, and service directory.

## Structure

- `data/profile.json` — Identity, summary, contact endpoints, and grouped skills (shared by website & PDF resume)
- `data/site.json` — Headings and intros of the home page sections, and the 404 page
- `data/projects.json` — Featured & archive projects (`resume` puts an entry in the PDF resume; `featured.status` is the line on how a project is doing, with `{numbers}` listed in `src/stats.ts`)
- `data/experience.json` — Career & education timeline (supports `highlights`, `group` for intra-group transfers, `resume`, `draft`, and `todo` metadata)
- `data/services.json` — Live portals & homelab/edge service directory for the Hero services list, `⌘K` Portal, and `/admin`
- `data/service-scopes.json` — Baseline probe state & display labels per service deployment scope (`homelab`, `edge`, `public`)
- `icons/*.svg` — Canonical SVG marks for the seal and projects

## Consuming from Other Toolchains

All content is plain JSON, so other tools can read `data/*.json` directly; the Typst template in [`apps/resume`](../../apps/resume/) does.

## Validation

Run `pnpm --filter @hsin19/content validate` (included in root `pnpm run check`) to verify all JSON files against the schema contract.

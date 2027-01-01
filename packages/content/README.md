# @hsin19/content

Language-agnostic single source of truth for Eric Yeh's public profile, projects, career timeline, and service directory.

## Structure

- `data/profile.json` — Identity, summary, contact endpoints, and grouped skills (shared by website & PDF resume)
- `data/site.json` — What the home page says in search results and link previews, headings and intros of its sections, and the 404 page
- `data/projects.json` — Featured & archive projects (`resume` puts an entry in the PDF resume; `featured.status` is the line on how a project is doing, with `{numbers}` listed in `src/stats.ts`)
- `data/experience.json` — Career & education timeline (supports `highlights`, `group` for intra-group transfers, and `resume`)
- `data/homelab.json` — Copy, network map, and pictures of the `/homelab` tour (`@hsin19/content/homelab`, apart from the rest so that other pages don't download it)
- `data/services.json` — Live portals & homelab/edge service directory for the `⌘K` Portal and `/admin`
- `icons/*.svg` — Canonical SVG marks for the crest and projects, and logos of the third-party services on the homelab map

## Consuming from Other Toolchains

All content is plain JSON, so other tools can read `data/*.json` directly; the Typst template in [`apps/resume`](../../apps/resume/) does.

For readers that don't run scripts, [`pages.ts`](../../apps/web/pages.ts) turns it into the Markdown of each page, and [`vite-plugin-pages.ts`](../../apps/web/vite-plugin-pages.ts) writes that as `/index.md` and `/homelab.md`, and as HTML into the pages themselves. `/llms.txt` is a short version that links to them. The same plugin fills in the title and link preview of each page.

## Validation

Run `pnpm --filter @hsin19/content validate` (included in root `pnpm run check`) to verify all JSON files against the schema contract.

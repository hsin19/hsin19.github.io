# hsin19.github.io

Personal showcase, command portal (`⌘K`), and internal dashboard for Eric Yeh (`hsin19`), deployed to `https://hsin19.com/` on Cloudflare Workers Static Assets, with `https://hsin19.github.io/` redirecting there via GitHub Pages.

## Workspace

| Path                                                | Purpose                                                                                                                            |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| [`packages/content/`](packages/content/)            | `@hsin19/content` — Language-agnostic JSON data (`profile`, `projects`, `experience`, `services`), SVG icons, and schema validator |
| [`apps/web/`](apps/web/)                            | `@hsin19/web` — Vite + React + TypeScript + Tailwind CSS v4 + TanStack Router SPA (`/` public showcase, `/dashboard` control room) |
| [`apps/pages-redirect/`](apps/pages-redirect/)      | Static HTML redirect published to GitHub Pages (`hsin19.github.io` → `hsin19.com`)                                                 |
| [`tests/`](tests/)                                  | Behavior-oriented Vitest checks (content catalog invariants, repository hygiene)                                                   |
| [`e2e/`](e2e/)                                      | Behavior-oriented Playwright tests against the built SPA (`public-showcase`, `command-portal`, `dashboard`)                        |
| [`.github/workflows/`](.github/workflows/README.md) | CI checks, PR review & Dependabot automerge, Cloudflare Workers deploy, and GitHub Pages redirect deploy                           |

## Development

```bash
pnpm install
pnpm dev            # Start local Vite dev server (http://localhost:6476)
pnpm test           # Run Vitest content and repo convention tests
pnpm run test:e2e   # Run Playwright sociable E2E tests against the built app
pnpm run check      # Format, lint, validate content, typecheck, tests, build, wrangler --dry-run, and E2E
```

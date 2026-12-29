# hsin19.github.io

Personal homepage, portal (`⌘K`), and private admin page for Eric Yeh (`hsin19`), deployed to `https://hsin19.com/` on Cloudflare Workers Static Assets, with `https://hsin19.github.io/` redirecting there via GitHub Pages.

## Workspace

| Path                                                 | Purpose                                                                                                                                                                                |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`packages/content/`](packages/content/)             | `@hsin19/content` — Language-agnostic JSON data, SVG icons, and schema validator                                                                                                       |
| [`apps/web/`](apps/web/)                             | `@hsin19/web` — Vite + React + TypeScript + Tailwind CSS v4 + TanStack Router SPA (`/` home, `/admin` private admin page, `/demo` the admin page over sample data)                     |
| [`apps/worker/`](apps/worker/)                       | `@hsin19/worker` — Cloudflare Worker (Hono) API for `/api/*`: Cloudflare Access JWT verification, GitHub dev overview, Grafana telemetry and Loki logs, and optional KV workspace sync |
| [`apps/resume/`](apps/resume/)                       | `@hsin19/resume` — PDF resume typeset with Typst from `packages/content`, published at `/eric-yeh-resume.pdf`                                                                          |
| [`apps/pages-redirect/`](apps/pages-redirect/)       | Static HTML redirect published to GitHub Pages (`hsin19.github.io` → `hsin19.com`)                                                                                                     |
| [`tests/`](tests/)                                   | Vitest checks of what is not the page: content catalog, PDF resume, Worker API and auth, repository hygiene                                                                            |
| [`apps/web/src/app-tests/`](apps/web/src/app-tests/) | Vitest tests of the whole app in happy-dom over a fake network: admin page, portal, home, scrolling rules                                                                              |
| [`e2e/`](e2e/)                                       | Playwright tests of the main scenarios that need a real browser and the built site                                                                                                     |
| [`.github/workflows/`](.github/workflows/README.md)  | CI checks, PR previews, PR review & Dependabot automerge, Cloudflare Workers deploy, and GitHub Pages redirect deploy                                                                  |

## Development

```bash
pnpm install
pnpm dev             # Start Vite + Cloudflare Worker on one origin (http://localhost:6476)
pnpm resume          # Build only the PDF resume, into apps/resume/dist
pnpm test            # Run every Vitest test: the app in happy-dom, content, resume, Worker API, and repo conventions
pnpm run test:e2e    # Run the Playwright tests against the built site
pnpm run fix         # Repair what the checks can repair
pnpm run check:slim  # After every change: format, lint + typecheck, shared checks, content, tests, build, deploy dry-run; changes no file
pnpm run check       # Before a pull request: that and E2E, which is everything CI runs
```

[Vite+](https://viteplus.dev) provides the dev server, build, formatting (Oxfmt), linting and type checking (Oxlint), tests (Vitest), and the Git hooks: format and lint before a commit, repo convention tests before a push, since a pushed commit is already public. The root `vite.config.ts` configures everything except the site build, which is in `apps/web/vite.config.ts`; `lint-rules.ts` holds the lint rules written for this repo, and `vite.shared.ts` the formatting and lint rules that are the same in all my TypeScript repositories. Upgrade Vite+ with `pnpm dlx --package=vite-plus@latest vp migrate --no-interactive`, not by bumping `vite-plus` alone: each release is tied to an exact `vite` version, which the catalog in `pnpm-workspace.yaml` has to match.

The original of `vite.shared.ts` is in [hsin19/repolint](https://github.com/hsin19/repolint), which compares the copy here, and also lints the workflows and documents. `pnpm run lint:repo` runs it, which takes [uv](https://docs.astral.sh/uv/).

`pnpm dev` signs in to `/admin` automatically. `/demo` is the same page over made-up data and needs neither a sign-in nor tokens, so it also works on the real site; the data is in `apps/web/src/services/admin-demo.ts`. For live GitHub and Grafana data, copy `apps/web/.dev.vars.example` to `apps/web/.dev.vars` and fill in the tokens.

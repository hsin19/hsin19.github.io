# Agent Instructions — hsin19.github.io

Personal showcase, portal, and internal dashboard for Eric Yeh (`hsin19`). Read this before writing code.

## Workspace Layout

pnpm 12 monorepo:

| Package           | Path                   | Purpose                                                                                                                                                          |
| ----------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@hsin19/content` | `packages/content/`    | Language-agnostic single source of truth (`data/*.json` + `icons/*.svg` + TS types & validator), shared across the website and future PDF resume / API consumers |
| `@hsin19/web`     | `apps/web/`            | Vite 8 + React 19 SPA (`/` public showcase, `/dashboard` internal control room, global `⌘K` command portal)                                                      |
| `pages-redirect`  | `apps/pages-redirect/` | Static HTML redirect published to GitHub Pages (`hsin19.github.io` → `hsin19.com`, no `package.json`)                                                            |

## Stack

- **Runtime**: Node 26 LTS (`.node-version`), **pnpm 12** (`packageManager` in root `package.json`)
- **Build**: Vite 8 (Rolldown), TypeScript 7 (`tsc`)
- **UI**: React 19 + **React Compiler** (`@vitejs/plugin-react` `reactCompilerPreset` via `@rolldown/plugin-babel`)
  - **NO manual memoization**: Do NOT write `useMemo`, `useCallback`, or `React.memo`; let the React Compiler optimize automatically.
- **Styling**: Tailwind CSS v4 (`@tailwindcss/vite`) with CSS-first `@theme` tokens in `apps/web/src/styles/index.css`
- **Routing**: TanStack Router (`@tanstack/react-router`) with native SPA fallback on Cloudflare Workers Static Assets (`wrangler.jsonc`, `hsin19.com`); GitHub Pages (`hsin19.github.io`) serves a minimal redirect from `apps/pages-redirect/`
- **Motion**: GSAP (`@gsap/react` `useGSAP()` only — never raw GSAP in `useEffect`) + Lenis (active on `/` only, disabled on `/dashboard` and under `prefers-reduced-motion`)
- **Quality**: `dprint` (never Prettier), `oxlint`, `simple-git-hooks` + `lint-staged`

## Commands (from repo root)

- `pnpm dev` — Start Vite dev server
- `pnpm run check` — Run format, lint, content validation, typecheck, and production build. **Always run before committing.**

## Conventions

- **Content lives exclusively in `packages/content/data/*.json`**, never hardcoded in React components. Every field change should stay friendly to both the web showcase and future PDF resume generation (`highlights`, `skills`, `resume` flags).
- **Dashboard data decoupling**: All `/dashboard` reads/writes go through `apps/web/src/contracts/dashboard.ts` and `apps/web/src/services/` (`DashboardStore` & `HealthProbe`). Components never touch `localStorage` directly so a future Hono backend (Cloudflare Workers or Homelab) can plug in cleanly.
- **Stage slot**: `apps/web/src/stage/` defines the ambient hero stage boundary so v1 stays clean and lightweight while supporting future WebGPU / Three.js drop-ins.
- **Motion safety**: All animations and smooth scrolling must respect `prefers-reduced-motion`.

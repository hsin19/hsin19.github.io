# hsin19.github.io

Personal website, service portal, and internal dashboard for Eric Yeh (葉信賢).

## Workspace Structure

- `packages/content` (`@hsin19/content`): Language-agnostic JSON content (`profile`, `projects`, `experience`, `services`) + SVG icons + schema validator. Serves as the single source of truth for the website and future PDF resume / API consumers.
- `apps/web` (`@hsin19/web`): Vite 8 + React 19 + TypeScript 7 + Tailwind CSS v4 + TanStack Router SPA.

## Development

```bash
pnpm install
pnpm dev          # Start local dev server
pnpm run check    # Format, lint, validate content, typecheck, and build
```

# @hsin19/worker

Cloudflare Worker (Hono) serving `/api/*`, `/healthz` and `/stats.json` alongside the Vite client assets (built and wired via `@cloudflare/vite-plugin`) on `hsin19.com`.

## Endpoints

| Path                          | Auth              | Purpose                                                                                                                                                                                   |
| ----------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /healthz`                | Public            | Liveness check for deploy smoke tests (outside `/api/*` so Access gates all `/api/*`)                                                                                                     |
| `GET /stats.json`             | Public            | Numbers about the projects for the home page, from Grafana Cloud Prometheus, cached for 5 minutes. Only numbers: which apps the homelab runs is not public. What is not known is left out |
| `GET /api/session`            | Cloudflare Access | Verified user email, auth mode, and integration flags (`github`, `grafana`, `workspace`)                                                                                                  |
| `GET /api/github/overview`    | Cloudflare Access | Active non-archived repos (pushed in last 180d), open PRs, issues, failed CI runs (7d)                                                                                                    |
| `GET /api/telemetry/overview` | Cloudflare Access | Service probe status from Grafana Cloud Prometheus (falls back to static baseline)                                                                                                        |
| `GET /api/telemetry/metrics`  | Cloudflare Access | Metric cards from Grafana Cloud Prometheus: current values with their recent history                                                                                                      |
| `GET /api/telemetry/logs`     | Cloudflare Access | Newest Loki lines + per-level counts (`null` when unknown); `serviceId` (entry of `services.json`), `service` (exact Loki name), `level` (comma list), `range`, `q`                       |
| `GET /api/workspace`          | Cloudflare Access | Personal Quick Links and Scratchpad via `WorkspaceStore` (Cloudflare KV adapter)                                                                                                          |
| `PUT /api/workspace/links`    | Cloudflare Access | Persist Quick Links via `WorkspaceStore`                                                                                                                                                  |
| `PUT /api/workspace/note`     | Cloudflare Access | Persist Scratchpad via `WorkspaceStore`                                                                                                                                                   |

## Secrets and vars (Cloudflare Workers)

Declared in `apps/web/cloudflare.config.ts`; a deploy fails while a declared one is missing. Set them via `pnpm --filter @hsin19/web exec cf workers secrets update <NAME> --worker hsin19 --type secret_text`:

- `GITHUB_TOKEN` — Read-only fine-grained PAT (`Metadata`, `Pull requests`, `Issues`, `Actions`)
- `GRAFANA_READ_TOKEN` — Grafana Cloud access policy token: `metrics:read` for telemetry probes, `logs:read` for the Logs panel

Non-secret config lives in `env` of `apps/web/cloudflare.config.ts` (applied on every deploy and in `pnpm dev`):

- `GITHUB_OWNER` — GitHub account the dev overview scans
- `CF_ACCESS_TEAM_DOMAIN` — Cloudflare Access team domain (`<team>.cloudflareaccess.com`); JWT issuer and JWKS host
- `CF_ACCESS_AUD` — Application Audience (AUD) tag of the Access application protecting `hsin19.com/admin` and `hsin19.com/api/*`; shown as "Token" in the application's overview
- `GRAFANA_PROM_URL`, `GRAFANA_PROM_USER` — Grafana Cloud Prometheus query endpoint and metrics instance ID; queried with `GRAFANA_READ_TOKEN`
- `GRAFANA_LOKI_URL`, `GRAFANA_LOKI_USER` — Grafana Cloud Loki query endpoint (no `/loki/api/v1` suffix) and logs instance ID; queried with `GRAFANA_READ_TOKEN`. Logs are filtered by the `service_name` label and Loki's `detected_level`, folding aliases such as `fatal` and `WARNING` into the dashboard's levels. Any user Cloudflare Access lets in can read every service's lines; there is no allowlist or redaction

Optional Cloudflare KV binding for remote Workspace sync (`env` of `apps/web/cloudflare.config.ts`):

```ts
ADMIN_KV: bindings.kv({ id: "<namespace-id>" }),
```

## Local Development

Copy `apps/web/.dev.vars.example` to `apps/web/.dev.vars` (gitignored), then run `pnpm dev` — `@cloudflare/vite-plugin` runs both the Vite SPA and the Cloudflare Worker on `http://localhost:6476`.

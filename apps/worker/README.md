# @hsin19/worker

Cloudflare Worker (Hono) serving `/api/*`, `/healthz` and `/stats.json` alongside the Vite client assets (built and wired via `@cloudflare/vite-plugin`) on `hsin19.com`.

## Endpoints

| Path                          | Auth              | Purpose                                                                                                                                                                                  |
| ----------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /healthz`                | Public            | Liveness check for deploy smoke tests (outside `/api/*` so Access gates all `/api/*`)                                                                                                    |
| `GET /stats.json`             | Public            | Numbers about the projects for the home page, from Grafana Cloud Prometheus, cached for 5 minutes. Only numbers: not every app the homelab runs is public. What is not known is left out |
| `GET /api/login`              | Cloudflare Access | Where the sign-in button leads: back to `/admin`, after Access has asked for a sign-in                                                                                                   |
| `GET /api/session`            | Cloudflare Access | Verified user email and auth mode                                                                                                                                                        |
| `GET /api/github/overview`    | Cloudflare Access | Active non-archived repos (pushed in last 180d) with their open PRs and issues                                                                                                           |
| `GET /api/telemetry/overview` | Cloudflare Access | State of each service, from probes in Grafana Cloud Prometheus or a request to its public `healthUrl`                                                                                    |
| `GET /api/telemetry/metrics`  | Cloudflare Access | Metric cards from Grafana Cloud Prometheus: current values with their recent history                                                                                                     |
| `GET /api/telemetry/logs`     | Cloudflare Access | Newest Loki lines + per-level counts (`null` when unknown); `serviceId` (entry of `services.json`), `service` (exact Loki name), `level` (comma list), `range`, `q`                      |

The pages in `PAGE_FILES` (`src/contracts.ts`) go through the Worker too: a request that accepts `text/markdown`, as those of several AI agents do, gets the Markdown of the page, and so does `curl https://hsin19.com`.

Any other path that is not a file gets the page shell, with `X-Robots-Tag: noindex`: as a 200 for the pages in `APP_PAGES`, otherwise as a 404. A page that search engines should list has to be a file in the build, so it belongs in `PAGE_FILES`.

## Secrets and vars (Cloudflare Workers)

Declared in `apps/web/cloudflare.config.ts`; a deploy fails while a declared one is missing. Set them via `pnpm --filter @hsin19/web exec cf workers secrets update <NAME> --worker hsin19 --type secret_text`:

- `GITHUB_TOKEN` — Read-only fine-grained PAT (`Metadata`, `Pull requests`, `Issues`)
- `GRAFANA_READ_TOKEN` — Grafana Cloud access policy token: `metrics:read` for telemetry probes, `logs:read` for the Logs panel

Non-secret config lives in `env` of `apps/web/cloudflare.config.ts` (applied on every deploy and in `pnpm dev`):

- `GITHUB_OWNER` — GitHub account the dev overview scans
- `CF_ACCESS_TEAM_DOMAIN` — Cloudflare Access team domain (`<team>.cloudflareaccess.com`); JWT issuer and JWKS host
- `CF_ACCESS_AUD` — Application Audience (AUD) tag of the Access application protecting `hsin19.com/api/*`; shown as "Token" in the application's overview
- `GRAFANA_PROM_URL`, `GRAFANA_PROM_USER` — Grafana Cloud Prometheus query endpoint and metrics instance ID; queried with `GRAFANA_READ_TOKEN`
- `GRAFANA_LOKI_URL`, `GRAFANA_LOKI_USER` — Grafana Cloud Loki query endpoint (no `/loki/api/v1` suffix) and logs instance ID; queried with `GRAFANA_READ_TOKEN`. Logs are filtered by the `service_name` label and Loki's `detected_level`, folding aliases such as `fatal` and `WARNING` into the dashboard's levels. Any user Cloudflare Access lets in can read every service's lines; there is no allowlist or redaction

## Local Development

Copy `apps/web/.dev.vars.example` to `apps/web/.dev.vars` (gitignored), then run `pnpm dev` — `@cloudflare/vite-plugin` runs both the Vite SPA and the Cloudflare Worker on `http://localhost:6476`.

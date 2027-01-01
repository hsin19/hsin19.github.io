import { bindings, defineConfig } from "cf/config";

// Single Worker serves the SPA static assets, /api/*, /healthz and /stats.json on one origin.
export default defineConfig(({ mode, isPreview }) => ({
    worker: {
        name: "hsin19",
        entrypoint: "../worker/src/index.ts",
        compatibilityDate: "2026-12-01",
        workersDev: false,
        // For pull requests, at pr-<number>-hsin19.<subdomain>.workers.dev. What it opens up besides those is in
        // .github/workflows/README.md.
        previewUrls: true,
        domains: ["hsin19.com"],
        assets: {
            // Requests that match no file go to the Worker, which tells missing build files from app routes.
            notFoundHandling: "none",
            // The pages because AI agents and curl get another file there than browsers. Not read from PAGE_FILES, because
            // `pnpm dev` refuses to load any file this one imports, also for the Worker.
            runWorkerFirst: ["/", "/homelab", "/api/*", "/healthz", "/stats.json"],
        },
        env: {
            ASSETS: bindings.assets(),

            // Identifiers, not credentials: the AUD tag is inside every Access JWT anyway, and reading data still needs
            // an Access-signed JWT plus the GITHUB_TOKEN / GRAFANA_READ_TOKEN secrets below.
            GITHUB_OWNER: bindings.text("hsin19"),
            CF_ACCESS_TEAM_DOMAIN: bindings.text("rough-river-510a.cloudflareaccess.com"),
            CF_ACCESS_AUD: bindings.text(
                "1b9291491921a957a1142dd5d6fad2d04138e720caf3a2e9e8c7ed2d0434fb26",
            ),
            GRAFANA_PROM_URL: bindings.text(
                "https://prometheus-prod-49-prod-ap-northeast-0.grafana.net/api/prom",
            ),
            GRAFANA_PROM_USER: bindings.text("3699491"),
            GRAFANA_LOKI_URL: bindings.text("https://logs-prod-030.grafana.net"),
            GRAFANA_LOKI_USER: bindings.text("1845410"),

            // Set via apps/web/.dev.vars locally and `cf workers secrets update` in prod, never committed. A deploy fails
            // while one declared here is missing from the Worker.
            // Never in a preview: it is public and runs code nobody has reviewed yet.
            ...(isPreview
                ? {}
                : {
                      GITHUB_TOKEN: bindings.secret(),
                      GRAFANA_READ_TOKEN: bindings.secret(),
                  }),

            // Sign in automatically under `pnpm dev`, so the admin page opens without a .dev.vars file. Production
            // builds never get these, deploys refuse any other build (--mode production), and the Worker honors them only
            // for localhost requests. Read from the shell because .dev.vars only supplies declared secrets.
            ...(mode === "development"
                ? {
                      DEV_AUTH_BYPASS: bindings.text(process.env.DEV_AUTH_BYPASS ?? "true"),
                      DEV_AUTH_EMAIL: bindings.text(process.env.DEV_AUTH_EMAIL ?? ""),
                  }
                : {}),
        },
        observability: {
            enabled: true,
            // Mirrors hop's account-level Grafana Cloud OTLP destinations. Previews keep theirs in Cloudflare.
            logs: {
                enabled: true,
                destinations: isPreview ? [] : ["grafana-logs"],
                persist: true,
            },
            traces: {
                enabled: true,
                destinations: isPreview ? [] : ["grafana-traces"],
                persist: true,
            },
        },
    },
}));

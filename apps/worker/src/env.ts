import type { CloudflareKvBinding } from "./adapters/cloudflare-kv.ts";

export interface AssetsBinding {
    fetch(request: Request | string): Promise<Response>;
}

export interface WorkerEnv {
    ASSETS?: AssetsBinding;
    DASHBOARD_KV?: CloudflareKvBinding;

    // Non-secret config (wrangler.jsonc vars)
    GITHUB_OWNER?: string;

    // Secrets (wrangler secret put)
    CF_ACCESS_TEAM_DOMAIN?: string;
    CF_ACCESS_AUD?: string;
    GITHUB_TOKEN?: string;
    GRAFANA_PROM_URL?: string;
    GRAFANA_PROM_USER?: string;
    GRAFANA_READ_TOKEN?: string;
    GRAFANA_LOKI_URL?: string;
    GRAFANA_LOKI_USER?: string;

    // Local development only (.dev.vars, never set in wrangler.jsonc)
    DEV_AUTH_BYPASS?: string;
    DEV_AUTH_EMAIL?: string;
}

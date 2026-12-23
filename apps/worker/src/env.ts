import type { CloudflareKvBinding } from "./adapters/cloudflare-kv.ts";

export interface AssetsBinding {
    fetch(request: Request | string): Promise<Response>;
}

export interface WorkerEnv {
    ASSETS?: AssetsBinding;
    ADMIN_KV?: CloudflareKvBinding;

    // Non-secret config (apps/web/cloudflare.config.ts)
    GITHUB_OWNER?: string;
    CF_ACCESS_TEAM_DOMAIN?: string;
    CF_ACCESS_AUD?: string;
    GRAFANA_PROM_URL?: string;
    GRAFANA_PROM_USER?: string;
    GRAFANA_LOKI_URL?: string;
    GRAFANA_LOKI_USER?: string;

    // Secrets (cf workers secrets update)
    GITHUB_TOKEN?: string;
    GRAFANA_READ_TOKEN?: string;

    // Local development only (cloudflare.config.ts sets them in development mode only)
    DEV_AUTH_BYPASS?: string;
    DEV_AUTH_EMAIL?: string;
}

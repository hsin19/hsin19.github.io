import type { WorkerEnv } from "./env.ts";

const PROM_FETCH_TIMEOUT_MS = 8_000;

export const PROM_UNCONFIGURED_MESSAGE =
    "Set GRAFANA_PROM_URL, GRAFANA_PROM_USER, and GRAFANA_READ_TOKEN to stream live metrics.";

export interface PromSeries {
    metric?: Record<string, string>;
    /** Set by instant queries. */
    value?: [number, string];
    /** Set by range queries. */
    values?: Array<[number, string]>;
}

interface PromResponse {
    status?: string;
    error?: string;
    data?: { result?: PromSeries[] };
}

class PromError extends Error {}

type GrafanaEnv = WorkerEnv &
    Record<"GRAFANA_PROM_URL" | "GRAFANA_PROM_USER" | "GRAFANA_READ_TOKEN", string>;

export function isGrafanaConfigured(env: WorkerEnv): env is GrafanaEnv {
    return Boolean(
        env.GRAFANA_PROM_URL?.trim() &&
        env.GRAFANA_PROM_USER?.trim() &&
        env.GRAFANA_READ_TOKEN?.trim(),
    );
}

/** Runs one PromQL query. Throws on any failure; turn it into text with {@link describePromFailure}. */
export async function queryPrometheus(
    env: GrafanaEnv,
    fetchImpl: typeof fetch,
    path: "query" | "query_range",
    params: Record<string, string>,
): Promise<PromSeries[]> {
    const base = env.GRAFANA_PROM_URL.trim().replace(/\/+$/, "");
    const credentials = btoa(`${env.GRAFANA_PROM_USER.trim()}:${env.GRAFANA_READ_TOKEN.trim()}`);
    const res = await fetchImpl(
        `${base}/api/v1/${path}?${new URLSearchParams(params).toString()}`,
        {
            headers: {
                Authorization: `Basic ${credentials}`,
                Accept: "application/json",
            },
            signal: AbortSignal.timeout(PROM_FETCH_TIMEOUT_MS),
        },
    );
    if (!res.ok) throw new PromError(`Grafana Prometheus returned HTTP ${res.status}`);
    const body: PromResponse = await res.json();
    if (body.status !== "success") {
        throw new PromError(
            body.error
                ? `Grafana Prometheus error: ${body.error}`
                : "Grafana Prometheus query did not succeed",
        );
    }
    return body.data?.result ?? [];
}

export function describePromFailure(error: unknown): string {
    return error instanceof PromError ? error.message : `Grafana request failed: ${String(error)}`;
}

export function toNumber(raw: string | undefined): number | null {
    if (raw === undefined) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
}

export function instantValue(series: PromSeries | undefined): number | null {
    return toNumber(series?.value?.[1]);
}

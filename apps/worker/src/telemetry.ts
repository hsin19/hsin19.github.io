import {
    describeServiceScope,
    services,
} from "@hsin19/content";
import type {
    TelemetryOverviewResponse,
    TelemetryServiceSummary,
} from "./contracts.ts";
import type { WorkerEnv } from "./env.ts";

const PROM_FETCH_TIMEOUT_MS = 8_000;

function baselineServices(): TelemetryServiceSummary[] {
    return services.map(service => {
        const baseline = describeServiceScope(service.scope);
        return {
            id: service.id,
            name: service.name,
            note: service.note,
            href: service.href,
            scope: service.scope,
            state: baseline.state,
            label: baseline.label,
        };
    });
}

export function isGrafanaConfigured(env: WorkerEnv): boolean {
    return Boolean(
        env.GRAFANA_PROM_URL?.trim()
            && env.GRAFANA_PROM_USER?.trim()
            && env.GRAFANA_READ_TOKEN?.trim(),
    );
}

interface PromQueryResponse {
    status?: string;
    error?: string;
    data?: {
        result?: Array<{
            metric?: Record<string, string>;
            value?: [number, string];
        }>;
    };
}

export async function fetchTelemetryOverview(
    env: WorkerEnv,
    options?: { fetchImpl?: typeof fetch; nowMs?: number; },
): Promise<TelemetryOverviewResponse> {
    const fetchedAt = new Date(options?.nowMs ?? Date.now()).toISOString();
    const base = baselineServices();

    if (!isGrafanaConfigured(env)) {
        return {
            status: "unconfigured",
            fetchedAt,
            message: "Set GRAFANA_PROM_URL, GRAFANA_PROM_USER, and GRAFANA_READ_TOKEN to stream live metrics.",
            services: base,
        };
    }

    const jobToServiceId = new Map<string, string>();
    for (const service of services) {
        if (service.probeJob) {
            jobToServiceId.set(service.probeJob, service.id);
        }
    }

    if (jobToServiceId.size === 0) {
        return {
            status: "unconfigured",
            fetchedAt,
            message: "No services define a probeJob in services.json.",
            services: base,
        };
    }

    const fetchImpl = options?.fetchImpl ?? fetch;

    try {
        const promBase = env.GRAFANA_PROM_URL!.trim().replace(/\/+$/, "");
        const credentials = btoa(`${env.GRAFANA_PROM_USER!.trim()}:${env.GRAFANA_READ_TOKEN!.trim()}`);
        const jobRegex = [...jobToServiceId.keys()].join("|");
        const query = encodeURIComponent(`probe_success{job=~"${jobRegex}"}`);
        const res = await fetchImpl(`${promBase}/api/v1/query?query=${query}`, {
            headers: {
                Authorization: `Basic ${credentials}`,
                Accept: "application/json",
            },
            signal: AbortSignal.timeout(PROM_FETCH_TIMEOUT_MS),
        });
        if (!res.ok) {
            return {
                status: "error",
                fetchedAt,
                message: `Grafana Prometheus returned HTTP ${res.status}`,
                services: base,
            };
        }
        const body = (await res.json()) as PromQueryResponse;
        if (body.status !== "success") {
            return {
                status: "error",
                fetchedAt,
                message: body.error ? `Grafana Prometheus error: ${body.error}` : "Grafana Prometheus query did not succeed",
                services: base,
            };
        }

        const samplesByService = new Map<string, number[]>();
        for (const series of body.data?.result ?? []) {
            const job = series.metric?.job;
            const serviceId = job ? jobToServiceId.get(job) : undefined;
            const rawValue = series.value?.[1];
            if (serviceId && rawValue !== undefined) {
                const parsed = Number(rawValue);
                if (Number.isFinite(parsed)) {
                    const list = samplesByService.get(serviceId) ?? [];
                    list.push(parsed);
                    samplesByService.set(serviceId, list);
                }
            }
        }

        const updated = base.map<TelemetryServiceSummary>(service => {
            const samples = samplesByService.get(service.id);
            if (!samples || samples.length === 0) return service;
            const passing = samples.filter(v => v >= 1).length;
            if (passing === samples.length) return { ...service, state: "online", label: "ONLINE" };
            if (passing === 0) return { ...service, state: "down", label: "DOWN" };
            return { ...service, state: "degraded", label: "DEGRADED" };
        });

        return {
            status: "ok",
            fetchedAt,
            services: updated,
        };
    } catch (error) {
        return {
            status: "error",
            fetchedAt,
            message: `Grafana request failed: ${String(error)}`,
            services: base,
        };
    }
}

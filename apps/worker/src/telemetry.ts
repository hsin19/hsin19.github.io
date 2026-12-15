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
const HEALTH_FETCH_TIMEOUT_MS = 5_000;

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

async function isHealthy(url: string, fetchImpl: typeof fetch): Promise<boolean> {
    try {
        const res = await fetchImpl(url, {
            cache: "no-store",
            redirect: "manual",
            signal: AbortSignal.timeout(HEALTH_FETCH_TIMEOUT_MS),
        });
        await res.body?.cancel();
        return res.ok;
    } catch {
        return false;
    }
}

/** Services off the homelab have no blackbox probe, so the Worker requests their public `healthUrl` itself. */
async function checkPublicServices(fetchImpl: typeof fetch): Promise<TelemetryServiceSummary[]> {
    const healthUrlById = new Map(services.flatMap(service => service.healthUrl && !service.probeJob ? [[service.id, service.healthUrl] as const] : []));
    return Promise.all(
        baselineServices().map<Promise<TelemetryServiceSummary>>(async service => {
            const url = healthUrlById.get(service.id);
            if (!url) return service;
            return await isHealthy(url, fetchImpl)
                ? { ...service, state: "online", label: "ONLINE" }
                : { ...service, state: "down", label: "DOWN" };
        }),
    );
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
    const fetchImpl = options?.fetchImpl ?? fetch;
    const [publicServices, grafana] = await Promise.all([
        checkPublicServices(fetchImpl),
        fetchGrafanaProbes(env, fetchImpl),
    ]);
    const { probes, ...status } = grafana;
    return {
        ...status,
        fetchedAt: new Date(options?.nowMs ?? Date.now()).toISOString(),
        services: publicServices.map(service => ({ ...service, ...probes.get(service.id) })),
    };
}

type ProbeResult = Pick<TelemetryServiceSummary, "state" | "label">;

interface GrafanaProbes extends Pick<TelemetryOverviewResponse, "status" | "message"> {
    probes: Map<string, ProbeResult>;
}

async function fetchGrafanaProbes(env: WorkerEnv, fetchImpl: typeof fetch): Promise<GrafanaProbes> {
    const probes = new Map<string, ProbeResult>();

    if (!isGrafanaConfigured(env)) {
        return {
            status: "unconfigured",
            message: "Set GRAFANA_PROM_URL, GRAFANA_PROM_USER, and GRAFANA_READ_TOKEN to stream live metrics.",
            probes,
        };
    }

    const jobToServiceId = new Map<string, string>();
    const jobsByMetric = new Map<string, string[]>();
    for (const { id, probeJob, probeMetric = "probe_success" } of services) {
        if (!probeJob) continue;
        jobToServiceId.set(probeJob, id);
        jobsByMetric.set(probeMetric, [...(jobsByMetric.get(probeMetric) ?? []), probeJob]);
    }

    if (jobToServiceId.size === 0) {
        return {
            status: "unconfigured",
            message: "No services define a probeJob in services.json.",
            probes,
        };
    }

    try {
        const promBase = env.GRAFANA_PROM_URL!.trim().replace(/\/+$/, "");
        const credentials = btoa(`${env.GRAFANA_PROM_USER!.trim()}:${env.GRAFANA_READ_TOKEN!.trim()}`);
        // Pair each job with its own metric: `up` is also 1 for a blackbox job whose probe is failing.
        const query = encodeURIComponent([...jobsByMetric].map(([metric, jobs]) => `${metric}{job=~"${jobs.join("|")}"}`).join(" or "));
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
                message: `Grafana Prometheus returned HTTP ${res.status}`,
                probes,
            };
        }
        const body = (await res.json()) as PromQueryResponse;
        if (body.status !== "success") {
            return {
                status: "error",
                message: body.error ? `Grafana Prometheus error: ${body.error}` : "Grafana Prometheus query did not succeed",
                probes,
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

        for (const serviceId of jobToServiceId.values()) {
            const samples = samplesByService.get(serviceId);
            if (!samples) {
                // The prober runs on the homelab host, so a dead host shows up as missing samples rather than a failing probe.
                probes.set(serviceId, { state: "no-data", label: "NO DATA" });
                continue;
            }
            const passing = samples.filter(v => v >= 1).length;
            if (passing === samples.length) probes.set(serviceId, { state: "online", label: "ONLINE" });
            else if (passing === 0) probes.set(serviceId, { state: "down", label: "DOWN" });
            else probes.set(serviceId, { state: "degraded", label: "DEGRADED" });
        }

        return { status: "ok", probes };
    } catch (error) {
        return {
            status: "error",
            message: `Grafana request failed: ${String(error)}`,
            probes,
        };
    }
}

import { services } from "@hsin19/content";
import type { ServiceState, TelemetryOverviewResponse } from "./contracts.ts";
import type { WorkerEnv } from "./env.ts";
import {
    describePromFailure,
    instantValue,
    isGrafanaConfigured,
    PROM_UNCONFIGURED_MESSAGE,
    queryPrometheus,
} from "./prometheus.ts";

const HEALTH_FETCH_TIMEOUT_MS = 5_000;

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
async function checkPublicServices(
    fetchImpl: typeof fetch,
): Promise<TelemetryOverviewResponse["states"]> {
    const checks = services.map(async ({ id, healthUrl, probeJob }) => {
        if (!healthUrl || probeJob) return [];
        const state: ServiceState = (await isHealthy(healthUrl, fetchImpl)) ? "online" : "down";
        return [[id, state] as const];
    });
    return Object.fromEntries((await Promise.all(checks)).flat());
}

function toState(samples: number[]): ServiceState {
    // The prober runs on the homelab host, so a dead host shows up as missing samples rather than a failing probe.
    if (samples.length === 0) return "no-data";
    const passing = samples.filter((value) => value >= 1).length;
    if (passing === samples.length) return "online";
    return passing === 0 ? "down" : "degraded";
}

async function fetchGrafanaProbes(
    env: WorkerEnv,
    fetchImpl: typeof fetch,
): Promise<TelemetryOverviewResponse> {
    if (!isGrafanaConfigured(env)) {
        return { status: "unconfigured", message: PROM_UNCONFIGURED_MESSAGE, states: {} };
    }
    const probed = services.flatMap(({ id, probeJob, probeMetric = "probe_success" }) =>
        probeJob ? [{ id, job: probeJob, metric: probeMetric }] : [],
    );
    // Pair each job with its own metric: `up` is also 1 for a blackbox job whose probe is failing.
    const query = [...Map.groupBy(probed, ({ metric }) => metric)]
        .map(([metric, group]) => `${metric}{job=~"${group.map(({ job }) => job).join("|")}"}`)
        .join(" or ");
    try {
        const result = await queryPrometheus(env, fetchImpl, "query", { query });
        const samplesOf = (job: string) =>
            result
                .filter((series) => series.metric?.job === job)
                .flatMap((series) => instantValue(series) ?? []);
        return {
            status: "ok",
            states: Object.fromEntries(probed.map(({ id, job }) => [id, toState(samplesOf(job))])),
        };
    } catch (error) {
        return { status: "error", message: describePromFailure(error), states: {} };
    }
}

export async function fetchTelemetryOverview(
    env: WorkerEnv,
    options?: { fetchImpl?: typeof fetch },
): Promise<TelemetryOverviewResponse> {
    const fetchImpl = options?.fetchImpl ?? fetch;
    const [checked, probed] = await Promise.all([
        checkPublicServices(fetchImpl),
        fetchGrafanaProbes(env, fetchImpl),
    ]);
    return { ...probed, states: { ...checked, ...probed.states } };
}

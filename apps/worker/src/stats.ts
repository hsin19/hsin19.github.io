import { type Stats, services } from "@hsin19/content";
import type { WorkerEnv } from "./env.ts";
import { countDependencyUpdates } from "./github.ts";
import { HOST } from "./metrics.ts";
import {
    instantValue,
    isGrafanaConfigured,
    type PromSeries,
    queryPrometheus,
} from "./prometheus.ts";

const FINCHIE_JOBS = 'river_work_count_total{job="finchie/finchie-backend"';

const QUERIES = {
    // Every app the homelab checks, found by how its checks are named. Not a list, because this repo is public and what
    // runs there is not.
    checks: 'min by (job) (probe_success{job=~".+-health"})',
    oldestBackup: `min(homelab_backup_last_success_seconds{${HOST}})`,
    uptime: `max(system_uptime_seconds{${HOST}})`,
    teamsPush:
        "histogram_quantile(0.5, sum by (le) (increase(teams_gateway_push_latency_seconds_bucket[7d])))",
    teamsMessages: 'sum(increase(teams_gateway_messages_delivered_total{change="new"}[7d]))',
    finchieJobs: `sum(increase(${FINCHIE_JOBS}}[7d]))`,
    finchieFailures: `sum(increase(${FINCHIE_JOBS}, status!="ok"}[7d]))`,
};

type QueryName = keyof typeof QUERIES;

export interface StatsResult {
    stats: Stats;
    /** Whether everything got an answer, so that asking again soon is no use. */
    complete: boolean;
}

/** Reads the numbers the home page shows about the projects. Anyone can see them, so nothing here may name an app. */
export async function fetchStats(
    env: WorkerEnv,
    options?: { fetchImpl?: typeof fetch; nowMs?: number },
): Promise<StatsResult> {
    const fetchImpl = options?.fetchImpl ?? fetch;
    const nowMs = options?.nowMs ?? Date.now();
    const [homelab, dependencyUpdates] = await Promise.all([
        fetchHomelabStats(env, fetchImpl, Math.floor(nowMs / 1000)),
        countDependencyUpdates(env, { fetchImpl, nowMs }),
    ]);
    if (dependencyUpdates === null) return { ...homelab, complete: false };
    // A project that has updated nothing lately has nothing to show for it.
    if (dependencyUpdates === 0) return homelab;
    return { ...homelab, stats: { ...homelab.stats, dependencyUpdates } };
}

async function fetchHomelabStats(
    env: WorkerEnv,
    fetchImpl: typeof fetch,
    now: number,
): Promise<StatsResult> {
    if (!isGrafanaConfigured(env)) return { stats: {}, complete: false };

    const names = Object.keys(QUERIES) as QueryName[];
    const settled = await Promise.allSettled(
        names.map((name) =>
            queryPrometheus(env, fetchImpl, "query", { query: QUERIES[name], time: String(now) }),
        ),
    );
    const results = new Map<QueryName, PromSeries[]>();
    for (const [index, name] of names.entries()) {
        const result = settled[index];
        if (result?.status === "fulfilled") results.set(name, result.value);
    }

    const checks = results.get("checks") ?? [];
    const passes = (check: PromSeries) => (instantValue(check) ?? 0) >= 1;
    /** Totals of the last week outlive an app that went down, and would still be shown as live. */
    const isUp = (serviceId: string) => {
        const job = services.find((service) => service.id === serviceId)?.probeJob;
        return checks.some((check) => check.metric?.job === job && passes(check));
    };

    const stats: Stats = {};
    const set = (name: keyof Stats, value: number | null) => {
        if (value !== null) stats[name] = value;
    };
    const read = (name: QueryName) => instantValue(results.get(name)?.[0]);
    const rounded = (value: number | null) => (value === null ? null : Math.round(value));

    if (checks.length > 0) {
        set("appsOnline", checks.filter(passes).length);
        set("appsTotal", checks.length);
    }
    const oldestBackup = read("oldestBackup");
    // 0 stands for a backup that never succeeded.
    if (oldestBackup) set("backupHours", Math.max(0, Math.round((now - oldestBackup) / 3_600)));
    const uptime = read("uptime");
    if (uptime !== null) set("uptimeDays", Math.floor(uptime / 86_400));
    if (isUp("teams-gateway")) {
        const seconds = read("teamsPush");
        if (seconds !== null) set("teamsPushSeconds", Math.round(seconds * 10) / 10);
        set("teamsMessages", rounded(read("teamsMessages")));
    }
    if (isUp("finchie")) {
        set("finchieJobs", rounded(read("finchieJobs")));
        // The counter has no series until something fails, so no match means 0, but a failed query does not.
        if (results.has("finchieFailures"))
            set("finchieFailures", rounded(read("finchieFailures")) ?? 0);
    }

    return { stats, complete: results.size === names.length };
}

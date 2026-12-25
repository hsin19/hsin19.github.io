import { services } from "@hsin19/content";
import type { MetricCard, MetricPoint, MetricsResponse, MetricTone } from "./contracts.ts";
import type { WorkerEnv } from "./env.ts";
import {
    describePromFailure,
    isGrafanaConfigured,
    PROM_UNCONFIGURED_MESSAGE,
    type PromSeries,
    queryPrometheus,
} from "./prometheus.ts";

const HOUR = 3_600;
const DAY = 24 * HOUR;
/** How often alloy scrapes and otelcol and the services push OTLP metrics. */
const SAMPLE_INTERVAL = 60;

// Critical limits mirror the Grafana alert rules in homelab (memory-high, disk-low, backup-stale), so a red card means
// an alert is firing or about to. Warn limits are only an early hint.
// Under load, otelcol's "used" memory reads about 5 points below what node_exporter's did: it counts all inactive memory as unused.
const MEMORY_PERCENT = { warn: 85, critical: 90 };
const DISK_PERCENT = { warn: 85, critical: 90 };
const BACKUP_HOURS = { warn: 26, critical: 26 };

// The Mac mini itself, pushed by the OpenTelemetry Collector (homelab's otelcol/).
const HOST = 'job="macos"';
const DATA_VOLUME = `${HOST}, mountpoint="/System/Volumes/Data"`;
const SCOUT_COST = "scout_agent_cost_usd_total";

const QUERIES = {
    memory: range(
        `100 * max(system_memory_utilization_ratio{${HOST}, state="used"})`,
        DAY,
        HOUR / 2,
    ),
    // Not system_filesystem_utilization_ratio: it ignores the "reserved" space other APFS volumes take and reads too low.
    disk: range(
        `100 * (1 - sum(system_filesystem_usage_bytes{${DATA_VOLUME}, state="free"}) / sum(system_filesystem_usage_bytes{${DATA_VOLUME}}))`,
        7 * DAY,
        6 * HOUR,
    ),
    cpu: range(
        `100 * (1 - sum(rate(system_cpu_time_seconds_total{${HOST}, state="idle"}[30m])) / sum(rate(system_cpu_time_seconds_total{${HOST}}[30m])))`,
        DAY,
        HOUR / 2,
    ),
    uptimeDays: instant(`max(system_uptime_seconds{${HOST}}) / 86400`),
    backupHours: instant(
        `(time() - max by (backup) (homelab_backup_last_success_seconds{${HOST}})) / 3600`,
    ),
    tunnelRequests: counterBuckets(
        'cloudflared_tunnel_total_requests{job="cloudflared"}',
        24,
        HOUR,
    ),
    tunnelErrors: counterBuckets('cloudflared_tunnel_request_errors{job="cloudflared"}', 24, HOUR),
    // Not increase(): every scout restart starts a new series (new `instance`) whose first sample already holds a cost,
    // and increase() only counts growth after the first sample. Take each instance's peak minus what it had a day before.
    scoutCost: buckets(
        `sum by (scout_kind) (max_over_time(${SCOUT_COST}[1d]) - (${SCOUT_COST} offset 1d or max_over_time(${SCOUT_COST}[1d]) * 0))`,
        7,
        DAY,
    ),
    teamsMessages: counterBuckets('teams_gateway_messages_delivered_total{change="new"}', 7, DAY),
    teamsPushP95: instant(
        "histogram_quantile(0.95, sum by (le) (increase(teams_gateway_push_latency_seconds_bucket[7d])))",
    ),
    finchieJobs: counterBuckets('river_work_count_total{job="finchie/finchie-backend"}', 7, DAY),
    finchieFailures: counterBuckets(
        'river_work_count_total{job="finchie/finchie-backend", status!="ok"}',
        7,
        DAY,
    ),
} satisfies Record<string, QuerySpec>;

type QueryName = keyof typeof QUERIES;
type RangeQueryName = {
    [Name in QueryName]: (typeof QUERIES)[Name] extends RangeQuerySpec ? Name : never;
}[QueryName];
/** `null` marks a failed query, as opposed to one that matched nothing. */
type QueryResults = Record<QueryName, PromSeries[] | null>;

interface QuerySpec {
    query: string;
    /** Absent for instant queries. */
    range?: { seconds: number; step: number };
}

type RangeQuerySpec = Required<QuerySpec>;

function instant(query: string): QuerySpec {
    return { query };
}

function range(query: string, seconds: number, step: number): RangeQuerySpec {
    return { query, range: { seconds, step } };
}

/** Back-to-back totals: `query` must look back exactly `size`, so the buckets tile the window and add up to its total. */
function buckets(query: string, count: number, size: number): RangeQuerySpec {
    return range(query, (count - 1) * size, size);
}

/**
 * Growth of a counter per bucket. increase() only sees growth between samples inside its window, so windows of exactly
 * `size` lose whatever happens between the last sample of one bucket and the first of the next; a burst there once cut
 * a day's total by a third. Reaching back one more sample closes the gap, and the ratio undoes the longer window.
 */
function counterBuckets(selector: string, count: number, size: number): RangeQuerySpec {
    const window = size + SAMPLE_INTERVAL;
    return buckets(`sum(increase(${selector}[${window}s])) * ${size} / ${window}`, count, size);
}

function toNumber(raw: string | undefined): number | null {
    if (raw === undefined) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
}

function instantValue(series: PromSeries | undefined): number | null {
    return toNumber(series?.value?.[1]);
}

function toPoints(series: PromSeries | undefined): MetricPoint[] {
    return (series?.values ?? []).flatMap(([seconds, raw]) => {
        const value = toNumber(raw);
        return value === null ? [] : [{ at: new Date(seconds * 1000).toISOString(), value }];
    });
}

/** Sums bucketed series into one, e.g. costs of every kind per day. Buckets without samples become 0 to keep bars aligned. */
function mergePoints(
    name: RangeQueryName,
    allSeries: PromSeries[] | null,
    nowSeconds: number,
): MetricPoint[] {
    const { seconds, step } = QUERIES[name].range;
    const totals = new Map<string, number>();
    if (allSeries && allSeries.length > 0) {
        for (let at = nowSeconds - seconds; at <= nowSeconds; at += step)
            totals.set(new Date(at * 1000).toISOString(), 0);
    }
    for (const point of (allSeries ?? []).flatMap(toPoints)) {
        totals.set(point.at, (totals.get(point.at) ?? 0) + point.value);
    }
    return [...totals]
        .map(([at, value]) => ({ at, value }))
        .sort((a, b) => a.at.localeCompare(b.at));
}

function total(points: MetricPoint[]): number | null {
    return points.length === 0 ? null : points.reduce((sum, point) => sum + point.value, 0);
}

function toneAbove(value: number | null, limits: { warn: number; critical: number }): MetricTone {
    if (value === null) return "normal";
    if (value > limits.critical) return "critical";
    return value > limits.warn ? "warn" : "normal";
}

/** A failure counter has no series until something fails, so no match means 0, but a failed query must not read as 0. */
function countDetail(series: PromSeries[] | null, noun: string): { count: number; text: string } {
    if (series === null) return { count: 0, text: `${noun} unknown` };
    const count = Math.round(total(series.flatMap(toPoints)) ?? 0);
    return { count, text: `${count} ${noun}` };
}

function serviceName(id: string): string {
    return services.find((service) => service.id === id)?.name ?? id;
}

function buildCards(results: QueryResults, nowSeconds: number): MetricCard[] {
    const nowIso = new Date(nowSeconds * 1000).toISOString();
    const bars = (name: RangeQueryName) => mergePoints(name, results[name], nowSeconds);
    /** A gauge is only current if it has a sample at the end of the range; older points alone mean the host went silent. */
    const gauge = (name: QueryName) => {
        const points = toPoints(results[name]?.[0]);
        const last = points.at(-1);
        return { points, value: last?.at === nowIso ? last.value : null };
    };

    const memory = gauge("memory");
    const disk = gauge("disk");
    const cpu = gauge("cpu");
    const uptimeDays = instantValue(results.uptimeDays?.[0]);

    const backups = (results.backupHours ?? [])
        .flatMap((series) => {
            const hours = instantValue(series);
            return hours === null
                ? []
                : [{ name: serviceName(series.metric?.backup ?? "unknown"), hours }];
        })
        .sort((a, b) => b.hours - a.hours);
    const oldestBackup = backups[0]?.hours ?? null;

    const tunnelRequests = bars("tunnelRequests");
    const tunnelErrors = countDetail(results.tunnelErrors, "errors");
    const scoutCost = bars("scoutCost");
    const scoutByKind = (results.scoutCost ?? [])
        .map((series) => ({
            kind: series.metric?.scout_kind ?? "other",
            usd: total(toPoints(series)) ?? 0,
        }))
        .filter((item) => item.usd >= 0.005)
        .sort((a, b) => b.usd - a.usd);
    const teamsMessages = bars("teamsMessages");
    const teamsPushP95 = instantValue(results.teamsPushP95?.[0]);
    const finchieJobs = bars("finchieJobs");
    const finchieFailures = countDetail(results.finchieFailures, "failed attempts");

    return [
        {
            id: "memory",
            serviceId: "homelab",
            label: "Memory",
            unit: "percent",
            value: memory.value,
            detail: `Alerts above ${MEMORY_PERCENT.critical}%`,
            tone: toneAbove(memory.value, MEMORY_PERCENT),
            trend: { kind: "line", window: "24h", points: memory.points },
        },
        {
            id: "disk",
            serviceId: "homelab",
            label: "Disk",
            unit: "percent",
            value: disk.value,
            detail: `Alerts above ${DISK_PERCENT.critical}%`,
            tone: toneAbove(disk.value, DISK_PERCENT),
            trend: { kind: "line", window: "7d", points: disk.points },
        },
        {
            id: "cpu",
            serviceId: "homelab",
            label: "CPU",
            unit: "percent",
            value: cpu.value,
            detail: uptimeDays === null ? "30-minute average" : `Up ${Math.floor(uptimeDays)} days`,
            tone: "normal",
            trend: { kind: "line", window: "24h", points: cpu.points },
        },
        {
            id: "backup",
            serviceId: "homelab",
            label: "Last backup",
            unit: "hours-ago",
            value: oldestBackup,
            detail: backups
                .map((backup) => `${backup.name} ${Math.round(backup.hours)}h`)
                .join(" · "),
            tone: toneAbove(oldestBackup, BACKUP_HOURS),
        },
        {
            id: "tunnel",
            serviceId: "homelab",
            label: "Requests",
            unit: "count",
            value: total(tunnelRequests),
            detail: `via tunnel · ${tunnelErrors.text}`,
            tone: "normal",
            trend: { kind: "bars", window: "24h", points: tunnelRequests },
        },
        {
            id: "scout-cost",
            serviceId: "scout",
            label: "Agent cost",
            unit: "usd",
            value: total(scoutCost),
            detail: scoutByKind.map((item) => `${item.kind} $${item.usd.toFixed(2)}`).join(" · "),
            tone: "normal",
            trend: { kind: "bars", window: "7d", points: scoutCost },
        },
        {
            id: "teams-messages",
            serviceId: "teams-gateway",
            label: "Messages",
            unit: "count",
            value: total(teamsMessages),
            detail: teamsPushP95 === null ? "" : `p95 push ${teamsPushP95.toFixed(1)}s`,
            tone: "normal",
            trend: { kind: "bars", window: "7d", points: teamsMessages },
        },
        {
            id: "finchie-jobs",
            serviceId: "finchie",
            label: "Jobs",
            unit: "count",
            value: total(finchieJobs),
            detail: finchieFailures.text,
            tone: finchieFailures.count > 0 ? "warn" : "normal",
            trend: { kind: "bars", window: "7d", points: finchieJobs },
        },
    ];
}

export async function fetchMetrics(
    env: WorkerEnv,
    options?: { fetchImpl?: typeof fetch; nowMs?: number },
): Promise<MetricsResponse> {
    const fetchImpl = options?.fetchImpl ?? fetch;
    // Whole seconds, so the last range step lands exactly on `now` and comes back with the same timestamp.
    const nowSeconds = Math.floor((options?.nowMs ?? Date.now()) / 1000);
    const fetchedAt = new Date(nowSeconds * 1000).toISOString();

    if (!isGrafanaConfigured(env)) {
        return { status: "unconfigured", fetchedAt, message: PROM_UNCONFIGURED_MESSAGE, cards: [] };
    }

    const names = Object.keys(QUERIES) as QueryName[];
    const settled = await Promise.allSettled(
        names.map((name) => {
            const spec: QuerySpec = QUERIES[name];
            return spec.range
                ? queryPrometheus(env, fetchImpl, "query_range", {
                      query: spec.query,
                      start: String(nowSeconds - spec.range.seconds),
                      end: String(nowSeconds),
                      step: String(spec.range.step),
                  })
                : queryPrometheus(env, fetchImpl, "query", {
                      query: spec.query,
                      time: String(nowSeconds),
                  });
        }),
    );

    const failures = settled.flatMap((result) =>
        result.status === "rejected" ? [describePromFailure(result.reason)] : [],
    );
    if (failures.length === settled.length) {
        return { status: "error", fetchedAt, message: failures[0], cards: [] };
    }

    const results = Object.fromEntries(
        names.map((name, index) => {
            const result = settled[index];
            return [name, result?.status === "fulfilled" ? result.value : null];
        }),
    ) as QueryResults;

    return {
        status: "ok",
        fetchedAt,
        ...(failures.length > 0
            ? { message: `${failures.length} of ${settled.length} queries failed: ${failures[0]}` }
            : {}),
        cards: buildCards(results, nowSeconds),
    };
}

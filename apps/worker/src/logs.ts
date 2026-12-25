import { listedLogServices, services as catalog } from "@hsin19/content";
import {
    LOG_ENTRY_LIMIT,
    LOG_LEVELS,
    LOG_RANGES,
    LOG_SEARCH_MAX_LENGTH,
    type LogEntry,
    type LogLevel,
    type LogLevelCount,
    type LogRange,
    type LogsQuery,
    type LogsResponse,
} from "./contracts.ts";
import type { WorkerEnv } from "./env.ts";

// Cloudflare Access is the trust boundary here: any verified user may read every service's lines,
// so there is deliberately no service allowlist or redaction.

const LOKI_FETCH_TIMEOUT_MS = 8_000;

const RANGE_MS: Record<LogRange, number> = {
    "15m": 15 * 60_000,
    "1h": 60 * 60_000,
    "6h": 6 * 60 * 60_000,
    "24h": 24 * 60 * 60_000,
};

// Loki label values from Alloy / OTLP: container names, worker names, `scout`, ...
// Anything outside this set never reaches LogQL, so the selector cannot be broken out of.
const SERVICE_NAME_PATTERN = /^[\w.\-:/@]{1,128}$/;

// Postgres query statistics from Grafana's database integration: 99% of all lines, so the newest
// LOG_ENTRY_LIMIT would show nothing else.
const NOISY_SERVICES: readonly string[] = ["integrations/db-o11y"];

type KnownLogLevel = Exclude<LogLevel, "unknown">;

// Loki keeps `detected_level` verbatim when it comes from a `level` label or structured metadata
// (`WARNING`, `err`, ...), and its own detection reports `fatal` beside `critical`. Filters and
// counts both go through this table so a chip's count always matches what clicking it returns.
const LEVEL_ALIASES: Record<KnownLogLevel, readonly string[]> = {
    critical: ["critical", "crit", "fatal", "panic"],
    error: ["error", "err"],
    warn: ["warn", "warning"],
    info: ["info"],
    debug: ["debug"],
    trace: ["trace"],
};
const KNOWN_LEVEL_VALUES = Object.values(LEVEL_ALIASES).flat();
const LEVEL_BY_ALIAS = new Map<string, LogLevel>(
    Object.entries(LEVEL_ALIASES).flatMap(([level, aliases]) =>
        aliases.map((alias) => [alias, level as LogLevel] as const),
    ),
);

export type ParseLogsQueryResult = { ok: true; query: LogsQuery } | { ok: false; error: string };

type LokiEnv = WorkerEnv &
    Record<"GRAFANA_LOKI_URL" | "GRAFANA_LOKI_USER" | "GRAFANA_READ_TOKEN", string>;

export function isLokiConfigured(env: WorkerEnv): env is LokiEnv {
    return Boolean(
        env.GRAFANA_LOKI_URL?.trim() &&
        env.GRAFANA_LOKI_USER?.trim() &&
        env.GRAFANA_READ_TOKEN?.trim(),
    );
}

function isLogLevel(value: string): value is LogLevel {
    return (LOG_LEVELS as readonly string[]).includes(value);
}

function isLogRange(value: string): value is LogRange {
    return (LOG_RANGES as readonly string[]).includes(value);
}

export function parseLogsQuery(params: {
    serviceId?: string;
    service?: string;
    level?: string;
    range?: string;
    q?: string;
}): ParseLogsQueryResult {
    const serviceId = params.serviceId?.trim() || null;
    if (serviceId !== null && !catalog.some((item) => item.id === serviceId && item.logServices)) {
        return { ok: false, error: "Unknown service, or one that sends no logs" };
    }

    const rawService = params.service?.trim() ?? "";
    let service: string | null = null;
    if (rawService !== "" && rawService !== "all") {
        if (!SERVICE_NAME_PATTERN.test(rawService)) {
            return { ok: false, error: "Invalid service name" };
        }
        service = rawService;
    }

    const levels: LogLevel[] = [];
    for (const part of (params.level ?? "").split(",")) {
        const value = part.trim().toLowerCase();
        if (value === "") continue;
        if (!isLogLevel(value)) {
            return { ok: false, error: `Unknown log level: ${value}` };
        }
        if (!levels.includes(value)) levels.push(value);
    }

    const rawRange = params.range?.trim() || "1h";
    if (!isLogRange(rawRange)) {
        return { ok: false, error: `Unsupported range: ${rawRange}` };
    }

    // A line filter is a single line; blank out control characters instead of escaping them.
    const search = Array.from(params.q ?? "", (ch) => {
        const code = ch.charCodeAt(0);
        return code < 0x20 || code === 0x7f ? " " : ch;
    })
        .join("")
        .trim();
    if (search.length > LOG_SEARCH_MAX_LENGTH) {
        return { ok: false, error: `Search must be at most ${LOG_SEARCH_MAX_LENGTH} characters` };
    }

    return { ok: true, query: { serviceId, service, levels, range: rawRange, search } };
}

function logqlString(value: string): string {
    return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function caseInsensitiveAlternation(values: readonly string[]): string {
    return logqlString(`(?i)(${values.join("|")})`);
}

/** Names to read, or to leave out, when the query does not name one itself. */
function selectServices(query: LogsQuery): { names: readonly string[]; exclude: boolean } {
    const owned = catalog.find((item) => item.id === query.serviceId)?.logServices;
    if (Array.isArray(owned)) return { names: owned, exclude: false };
    return {
        names: owned === "rest" ? [...NOISY_SERVICES, ...listedLogServices] : NOISY_SERVICES,
        exclude: true,
    };
}

function serviceMatcher(query: LogsQuery): string {
    if (query.service) return `service_name=${logqlString(query.service)}`;
    const { names, exclude } = selectServices(query);
    // Catalog names may end in `*`; besides that, only the dot means something in a regex.
    const alternation = logqlString(
        names.map((name) => name.replaceAll(".", "\\.").replace(/\*$/, ".*")).join("|"),
    );
    // Loki rejects a selector whose matchers could all match an empty value, hence the `.+`.
    return exclude
        ? `service_name=~".+", service_name!~${alternation}`
        : `service_name=~${alternation}`;
}

export function buildStreamSelector(query: LogsQuery): string {
    const selector = `{${serviceMatcher(query)}}`;
    return query.search ? `${selector} |= ${logqlString(query.search)}` : selector;
}

/** Log lines query: level filter applies here only. */
export function buildLogsLogQL(query: LogsQuery): string {
    const base = buildStreamSelector(query);
    // Every level selected means no filter; skip the always-true regex pair Loki would still evaluate per line.
    if (LOG_LEVELS.every((level) => query.levels.includes(level))) return base;
    const clauses: string[] = [];
    const aliases = query.levels
        .filter((level): level is KnownLogLevel => level !== "unknown")
        .flatMap((level) => LEVEL_ALIASES[level]);
    if (aliases.length > 0) {
        clauses.push(`detected_level=~${caseInsensitiveAlternation(aliases)}`);
    }
    // `unknown` is whatever normalizeLevel cannot place; a missing label matches as "", so it lands here too.
    if (query.levels.includes("unknown")) {
        clauses.push(`detected_level!~${caseInsensitiveAlternation(KNOWN_LEVEL_VALUES)}`);
    }
    return clauses.length > 0 ? `${base} | ${clauses.join(" or ")}` : base;
}

/** Counts per level, deliberately without the level filter. */
export function buildLevelCountLogQL(query: LogsQuery): string {
    // Loki adds structured metadata (e.g. trace_id from Workers OTLP logs) to metric-query labels, which can hit its
    // series limit over long ranges; keep only the label the sum groups by.
    return `sum by (detected_level) (count_over_time(${buildStreamSelector(query)} | keep detected_level [${query.range}]))`;
}

interface LokiStreamsResponse {
    status?: string;
    error?: string;
    data?: {
        resultType?: string;
        result?: Array<{
            stream?: Record<string, string>;
            values?: Array<[string, string, ...unknown[]]>;
        }>;
    };
}

interface LokiVectorResponse {
    status?: string;
    error?: string;
    data?: {
        result?: Array<{
            metric?: Record<string, string>;
            value?: [number, string];
        }>;
    };
}

interface LokiLabelValuesResponse {
    status?: string;
    error?: string;
    data?: string[];
}

class LokiError extends Error {}

function describeLokiFailure(error: unknown): string {
    return error instanceof LokiError
        ? error.message
        : `Grafana Loki request failed: ${String(error)}`;
}

function normalizeLevel(raw: string | undefined): LogLevel {
    return LEVEL_BY_ALIAS.get(raw?.toLowerCase() ?? "") ?? "unknown";
}

function nsToIso(ns: string): string {
    try {
        return new Date(Number(BigInt(ns) / 1_000_000n)).toISOString();
    } catch {
        return "";
    }
}

// FNV-1a: a cheap, stable fingerprint so a row's id does not depend on its position in the response.
function fingerprint(value: string): string {
    let hash = 0x811c9dc5;
    for (let index = 0; index < value.length; index++) {
        hash ^= value.charCodeAt(index);
        hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(36);
}

function toLevelCounts(body: LokiVectorResponse): LogLevelCount[] {
    const countByLevel = new Map<LogLevel, number>();
    for (const series of body.data?.result ?? []) {
        const level = normalizeLevel(series.metric?.detected_level);
        const value = Number(series.value?.[1]);
        if (Number.isFinite(value) && value > 0) {
            countByLevel.set(level, (countByLevel.get(level) ?? 0) + value);
        }
    }
    return LOG_LEVELS.flatMap((level) => {
        const count = countByLevel.get(level);
        return count === undefined ? [] : [{ level, count }];
    });
}

function toEntries(body: LokiStreamsResponse): LogEntry[] {
    const rows: Array<Omit<LogEntry, "id"> & { ns: bigint }> = [];
    for (const stream of body.data?.result ?? []) {
        const labels = stream.stream ?? {};
        const service = labels.service_name ?? "unknown";
        // Only `detected_level`: the filter and the counts key on it, so a `level` fallback would label rows
        // with a level that neither the chip count nor the chip filter agrees with.
        const level = normalizeLevel(labels.detected_level);
        for (const [ns, line] of stream.values ?? []) {
            let nsValue: bigint;
            try {
                nsValue = BigInt(ns);
            } catch {
                continue;
            }
            rows.push({ ns: nsValue, timestamp: nsToIso(ns), service, level, line });
        }
    }
    // Loki returns one block per stream; interleave them newest-first.
    rows.sort((a, b) => (a.ns === b.ns ? 0 : a.ns > b.ns ? -1 : 1));

    // Content-derived ids keep a row's identity (and its expanded state) when newer lines push it down.
    const seen = new Map<string, number>();
    return rows.slice(0, LOG_ENTRY_LIMIT).map(({ ns, ...entry }) => {
        const base = `${ns}-${fingerprint(`${entry.service}\n${entry.line}`)}`;
        const repeat = seen.get(base) ?? 0;
        seen.set(base, repeat + 1);
        return { ...entry, id: repeat === 0 ? base : `${base}-${repeat}` };
    });
}

export async function fetchLogs(
    env: WorkerEnv,
    query: LogsQuery,
    options?: { fetchImpl?: typeof fetch; nowMs?: number },
): Promise<LogsResponse> {
    const nowMs = options?.nowMs ?? Date.now();
    const empty: LogsResponse = {
        status: "unconfigured",
        fetchedAt: new Date(nowMs).toISOString(),
        range: query.range,
        limit: LOG_ENTRY_LIMIT,
        services: [],
        hidden: [],
        levelCounts: null,
        entries: [],
    };

    if (!isLokiConfigured(env)) {
        return {
            ...empty,
            message:
                "Set GRAFANA_LOKI_URL, GRAFANA_LOKI_USER, and GRAFANA_READ_TOKEN (logs:read) to stream logs.",
        };
    }

    const fetchImpl = options?.fetchImpl ?? fetch;

    try {
        // Inside the try: btoa throws on non-Latin-1 credentials, which must surface as an error status, not a 500.
        const lokiBase = env.GRAFANA_LOKI_URL.trim().replace(/\/+$/, "");
        const credentials = btoa(
            `${env.GRAFANA_LOKI_USER.trim()}:${env.GRAFANA_READ_TOKEN.trim()}`,
        );
        const endNs = `${BigInt(nowMs) * 1_000_000n}`;
        const startNs = `${BigInt(nowMs - RANGE_MS[query.range]) * 1_000_000n}`;

        const lokiGet = async <T extends { status?: string; error?: string }>(
            path: string,
            params: Record<string, string>,
        ): Promise<T> => {
            const url = `${lokiBase}${path}?${new URLSearchParams(params).toString()}`;
            const res = await fetchImpl(url, {
                headers: {
                    Authorization: `Basic ${credentials}`,
                    Accept: "application/json",
                },
                signal: AbortSignal.timeout(LOKI_FETCH_TIMEOUT_MS),
            });
            if (!res.ok) {
                // Loki puts the parse error in a plain-text body; surface it so a bad query is debuggable.
                const detail = (await res.text().catch(() => "")).trim().slice(0, 200);
                throw new LokiError(
                    `Grafana Loki returned HTTP ${res.status}${detail ? `: ${detail}` : ""}`,
                );
            }
            const body: T = await res.json();
            if (body.status !== "success") {
                throw new LokiError(
                    body.error
                        ? `Grafana Loki error: ${body.error}`
                        : "Grafana Loki query did not succeed",
                );
            }
            return body;
        };

        const [labelResult, streamResult, countResult] = await Promise.allSettled([
            lokiGet<LokiLabelValuesResponse>("/loki/api/v1/label/service_name/values", {
                start: startNs,
                end: endNs,
            }),
            lokiGet<LokiStreamsResponse>("/loki/api/v1/query_range", {
                query: buildLogsLogQL(query),
                start: startNs,
                end: endNs,
                limit: String(LOG_ENTRY_LIMIT),
                direction: "backward",
            }),
            // The heaviest query (it scans the whole range); a timeout here must not hide the lines.
            lokiGet<LokiVectorResponse>("/loki/api/v1/query", {
                query: buildLevelCountLogQL(query),
                time: endNs,
            }),
        ]);

        // Lines are the point of the panel; the service list and level counts only decorate them.
        if (streamResult.status === "rejected") {
            throw streamResult.reason;
        }

        const missing: string[] = [];
        let services: string[] = [];
        if (labelResult.status === "fulfilled") {
            // Offer only names this endpoint accepts back as `service`.
            services = [...new Set(labelResult.value.data ?? [])]
                .filter((name) => SERVICE_NAME_PATTERN.test(name))
                .sort((a, b) => a.localeCompare(b));
        } else {
            missing.push(`Service list unavailable: ${describeLokiFailure(labelResult.reason)}`);
        }

        let levelCounts: LogLevelCount[] | null = null;
        if (countResult.status === "fulfilled") {
            levelCounts = toLevelCounts(countResult.value);
        } else {
            missing.push(`Level counts unavailable: ${describeLokiFailure(countResult.reason)}`);
        }

        return {
            ...empty,
            status: "ok",
            ...(missing.length > 0 ? { message: missing.join(" · ") } : {}),
            services,
            hidden:
                !query.service && selectServices(query).exclude
                    ? services.filter((name) => NOISY_SERVICES.includes(name))
                    : [],
            levelCounts,
            entries: toEntries(streamResult.value),
        };
    } catch (error) {
        return {
            ...empty,
            status: "error",
            message: describeLokiFailure(error),
        };
    }
}

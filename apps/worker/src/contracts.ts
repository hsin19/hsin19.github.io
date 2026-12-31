import type { ServiceScope } from "@hsin19/content";

export type AuthMode = "cloudflare-access" | "dev-bypass";

export interface IntegrationStatus {
    github: boolean;
    grafana: boolean;
    workspace: boolean;
}

export interface SessionResponse {
    email: string;
    authMode: AuthMode;
    integrations: IntegrationStatus;
    checkedAt: string;
}

export type CheckState = "success" | "failure" | "pending" | "neutral";

export interface GitHubActiveRepo {
    name: string;
    url: string;
    isPrivate: boolean;
    pushedAt: string;
    openPrCount: number;
    openIssueCount: number;
}

export interface GitHubPullRequest {
    id: string;
    number: number;
    repo: string;
    title: string;
    url: string;
    author: string;
    isDraft: boolean;
    isDependabot: boolean;
    checkState: CheckState;
    updatedAt: string;
}

export interface GitHubIssue {
    id: string;
    number: number;
    repo: string;
    title: string;
    url: string;
    labels: string[];
    comments: number;
    updatedAt: string;
}

export interface GitHubFailedRun {
    id: number;
    repo: string;
    workflowName: string;
    branch: string;
    event: string;
    title: string;
    url: string;
    updatedAt: string;
}

export interface GitHubOverviewResponse {
    status: "ok" | "unconfigured" | "error";
    owner: string;
    windowDays: number;
    fetchedAt: string;
    message?: string;
    ciScanWarning?: string;
    activeRepos: GitHubActiveRepo[];
    totalOpenPrs: number;
    totalOpenIssues: number;
    pullRequests: GitHubPullRequest[];
    issues: GitHubIssue[];
    failedRuns: GitHubFailedRun[];
}

export type TelemetryServiceState =
    | "online"
    | "degraded"
    | "down"
    | "no-data"
    | "standby"
    | "ready";

export interface TelemetryServiceSummary {
    id: string;
    name: string;
    note: string;
    href?: string;
    scope: ServiceScope;
    state: TelemetryServiceState;
    label: string;
    uptime24h?: number;
}

export interface TelemetryOverviewResponse {
    status: "ok" | "unconfigured" | "error";
    fetchedAt: string;
    message?: string;
    services: TelemetryServiceSummary[];
}

export type MetricUnit = "percent" | "hours-ago" | "usd" | "count";
export type MetricTone = "normal" | "warn" | "critical";

export interface MetricPoint {
    /** End of the period the value covers. */
    at: string;
    value: number;
}

export interface MetricCard {
    id: string;
    /** Service in services.json the metric belongs to. */
    serviceId: string;
    label: string;
    unit: MetricUnit;
    /** `null` when Grafana has no current samples, e.g. the host is down or the query failed. */
    value: number | null;
    detail: string;
    tone: MetricTone;
    /** `line` samples a level over time; `bars` are per-period totals that add up to `value`. */
    trend?: { kind: "line" | "bars"; window: "24h" | "7d"; points: MetricPoint[] };
}

export interface MetricsResponse {
    status: "ok" | "unconfigured" | "error";
    fetchedAt: string;
    message?: string;
    cards: MetricCard[];
}

export interface QuickLink {
    id: string;
    label: string;
    href: string;
    group?: string;
    createdAt: string;
}

export interface ScratchpadNote {
    content: string;
    updatedAt: string;
}

function isSafeHttpUrl(raw: string): boolean {
    try {
        const parsed = new URL(raw);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
        return false;
    }
}

export function isQuickLink(value: unknown): value is QuickLink {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const item = value as Record<string, unknown>;
    return (
        typeof item.id === "string" &&
        item.id.length > 0 &&
        typeof item.label === "string" &&
        item.label.length > 0 &&
        typeof item.href === "string" &&
        isSafeHttpUrl(item.href) &&
        typeof item.createdAt === "string" &&
        (item.group === undefined || typeof item.group === "string")
    );
}

export function isScratchpadNote(value: unknown): value is ScratchpadNote {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const item = value as Record<string, unknown>;
    return typeof item.content === "string" && typeof item.updatedAt === "string";
}

export interface WorkspaceResponse {
    storage: "remote" | "unconfigured";
    quickLinks: QuickLink[];
    note: ScratchpadNote;
}

export const LOG_LEVELS = [
    "critical",
    "error",
    "warn",
    "info",
    "debug",
    "trace",
    "unknown",
] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export const LOG_RANGES = ["15m", "1h", "6h", "24h"] as const;
export type LogRange = (typeof LOG_RANGES)[number];

/** Most lines one logs response carries (newest first). */
export const LOG_ENTRY_LIMIT = 200;
/** Longest `q` the logs API accepts; the admin search box enforces the same cap. */
export const LOG_SEARCH_MAX_LENGTH = 200;

/** Filters of `GET /api/telemetry/logs`, shared by the Worker parser and the admin page's filter state. */
export interface LogsQuery {
    /** Entry of services.json whose logs to read; `null` means all. */
    serviceId: string | null;
    /** One exact Loki `service_name`; narrows further than `serviceId` and wins over it. */
    service: string | null;
    levels: LogLevel[];
    range: LogRange;
    search: string;
}

export interface LogEntry {
    /** Derived from the line itself, so it stays the same across refreshes. */
    id: string;
    timestamp: string;
    service: string;
    level: LogLevel;
    line: string;
}

export interface LogLevelCount {
    level: LogLevel;
    count: number;
}

export interface LogsResponse {
    status: "ok" | "unconfigured" | "error";
    fetchedAt: string;
    /** Why the status is not `ok`; on `ok`, which optional part (service list, level counts) could not be fetched. */
    message?: string;
    range: LogRange;
    limit: number;
    /** `service_name` values seen in Loki within the range that this API accepts back as `service`, sorted. */
    services: string[];
    /** Those of `services` this query left out for being too noisy; they only show when asked for by name. */
    hidden: string[];
    /**
     * Per-level counts for the selected service + search, ignoring the level filter so chips show what is hidden.
     * `null` whenever counts are unknown (Loki unconfigured, the lines query failed, or only the count query failed),
     * so the admin page shows no number instead of a false 0.
     */
    levelCounts: LogLevelCount[] | null;
    entries: LogEntry[];
}

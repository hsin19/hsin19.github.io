import type { ServiceScope } from "@hsin19/content";

export type {
    AuthMode,
    CheckState,
    GitHubActiveRepo,
    GitHubFailedRun,
    GitHubIssue,
    GitHubOverviewResponse,
    GitHubPullRequest,
    IntegrationStatus,
    LogEntry,
    LogLevel,
    LogLevelCount,
    LogRange,
    LogsQuery,
    LogsResponse,
    MetricCard,
    MetricPoint,
    MetricsResponse,
    MetricTone,
    MetricUnit,
    SessionResponse,
    TelemetryOverviewResponse,
    TelemetryServiceState,
    TelemetryServiceSummary,
} from "@hsin19/worker/contracts";
export {
    LOG_ENTRY_LIMIT,
    LOG_LEVELS,
    LOG_RANGES,
    LOG_SEARCH_MAX_LENGTH,
} from "@hsin19/worker/contracts";

export type ServiceHealthState = "ready" | "standby" | "online" | "unreachable";

export interface ServiceHealth {
    serviceId: string;
    scope: ServiceScope;
    state: ServiceHealthState;
    label: string;
    latencyMs?: number;
    checkedAt: string;
}

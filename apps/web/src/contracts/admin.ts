import type { ServiceScope } from "@hsin19/content";
import type { QuickLink, ScratchpadNote } from "@hsin19/worker/contracts";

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
    QuickLink,
    ScratchpadNote,
    SessionResponse,
    TelemetryOverviewResponse,
    TelemetryServiceState,
    TelemetryServiceSummary,
    WorkspaceResponse,
} from "@hsin19/worker/contracts";
export {
    isQuickLink,
    isScratchpadNote,
    LOG_ENTRY_LIMIT,
    LOG_LEVELS,
    LOG_RANGES,
    LOG_SEARCH_MAX_LENGTH,
} from "@hsin19/worker/contracts";

export type BackendMode = "local" | "cloud" | "homelab";

export type ServiceHealthState = "ready" | "standby" | "online" | "unreachable";

export interface ServiceHealth {
    serviceId: string;
    scope: ServiceScope;
    state: ServiceHealthState;
    label: string;
    latencyMs?: number;
    checkedAt: string;
}

export interface AdminSnapshot {
    mode: BackendMode;
    quickLinks: QuickLink[];
    note: ScratchpadNote;
}

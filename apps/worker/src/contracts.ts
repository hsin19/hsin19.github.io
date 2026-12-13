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

export type TelemetryServiceState = "online" | "degraded" | "down" | "standby" | "ready";

export interface TelemetryServiceSummary {
    id: string;
    name: string;
    note: string;
    href: string;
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

export interface WorkspaceResponse {
    storage: "remote" | "unconfigured";
    quickLinks: QuickLink[];
    note: ScratchpadNote;
}

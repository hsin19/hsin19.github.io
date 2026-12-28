import type {
    GitHubOverviewResponse,
    LogsResponse,
    MetricsResponse,
    SessionResponse,
    TelemetryOverviewResponse,
} from "../contracts/admin.ts";
import { type App, createApp, json } from "./harness.tsx";

// Typed against the Worker contract, so a contract change breaks these at typecheck instead of drifting.

export const FETCHED_AT = "2026-12-13T12:00:00.000Z";

export function githubOverview(
    overrides: Partial<GitHubOverviewResponse> = {},
): GitHubOverviewResponse {
    return {
        status: "unconfigured",
        owner: "hsin19",
        windowDays: 180,
        fetchedAt: FETCHED_AT,
        activeRepos: [],
        totalOpenPrs: 0,
        totalOpenIssues: 0,
        pullRequests: [],
        issues: [],
        failedRuns: [],
        ...overrides,
    };
}

export function serviceStatus(
    overrides: Partial<TelemetryOverviewResponse> = {},
): TelemetryOverviewResponse {
    return { status: "unconfigured", fetchedAt: FETCHED_AT, services: [], ...overrides };
}

export function metrics(overrides: Partial<MetricsResponse> = {}): MetricsResponse {
    return { status: "ok", fetchedAt: FETCHED_AT, cards: [], ...overrides };
}

export function logs(overrides: Partial<LogsResponse> = {}): LogsResponse {
    return {
        status: "ok",
        fetchedAt: FETCHED_AT,
        range: "1h",
        limit: 200,
        services: [],
        hidden: [],
        levelCounts: [],
        entries: [],
        ...overrides,
    };
}

export const FINCHIE_ONLINE: TelemetryOverviewResponse["services"][number] = {
    id: "finchie",
    name: "Finchie",
    note: "",
    scope: "homelab",
    state: "online",
    label: "ONLINE",
};

/** The app for a signed-in owner whose integrations answer, but have nothing configured behind them. */
export function createAdminApp(integrations: Partial<SessionResponse["integrations"]> = {}): App {
    const app = createApp();
    app.api("/api/session", () =>
        json({
            email: "owner@example.com",
            authMode: "cloudflare-access",
            integrations: { github: false, grafana: false, workspace: false, ...integrations },
            checkedAt: FETCHED_AT,
        } satisfies SessionResponse),
    );
    app.api("/api/github/overview", () => json(githubOverview()));
    app.api("/api/telemetry/overview", () => json(serviceStatus()));
    app.api("/api/telemetry/metrics", () => json(metrics({ status: "unconfigured" })));
    app.api("/api/telemetry/logs", () => json(logs({ status: "unconfigured", levelCounts: null })));
    return app;
}

/** A reply that is held back until `release` is called. */
export function gate() {
    let release = () => {};
    const opened = new Promise<void>((resolve) => {
        release = resolve;
    });
    return { opened, release };
}
